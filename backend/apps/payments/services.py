import logging
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit.services import audit
from apps.donations.models import Donation, Subscription
from apps.notifications.services import notify
from apps.transparency import ledger

from .models import Payment, PaymentWebhookEvent
from .providers import InvalidSignature, ProviderError, ProviderStatus, get_provider

logger = logging.getLogger(__name__)

PERIOD = {Subscription.Interval.WEEKLY: timedelta(days=7), Subscription.Interval.MONTHLY: timedelta(days=30)}


def _money_matches(payment: Payment, status: ProviderStatus) -> bool:
    if status.amount is not None and status.amount != payment.amount:
        return False
    if status.currency and status.currency != payment.currency:
        return False
    if status.external_reference and status.external_reference != str(payment.pk):
        return False
    return True


@transaction.atomic
def apply_status(payment_pk: int, status: ProviderStatus, *, source: str) -> str:
    """Única vía para cambiar el estado de un pago. Idempotente."""
    payment = Payment.objects.select_for_update().select_related("donation").get(pk=payment_pk)
    donation = Donation.objects.select_for_update().get(pk=payment.donation_id)

    if not _money_matches(payment, status):
        audit("payment.mismatch", obj=payment, source=source, reported_amount=status.amount,
              reported_currency=status.currency)
        return "mismatch-ignored"

    if status.provider_payment_id and not payment.provider_payment_id:
        payment.provider_payment_id = status.provider_payment_id
    payment.status_detail = status.detail[:120]
    payment.last_checked_at = timezone.now()
    previous = payment.status

    if previous == status.status:
        payment.save()
        return "no-change"

    if previous == Payment.Status.PENDING and status.status == Payment.Status.APPROVED:
        payment.status = Payment.Status.APPROVED
        payment.save()
        donation.status = Donation.Status.PAID
        donation.paid_at = timezone.now()
        donation.save(update_fields=["status", "paid_at", "updated_at"])
        ledger.record_donation(donation)
        _activate_subscription(donation)
        _after_paid(donation)
        audit("payment.approved", obj=payment, source=source, amount=payment.amount)
        return "approved"

    if previous == Payment.Status.PENDING and status.status in (Payment.Status.REJECTED, Payment.Status.CANCELLED):
        payment.status = status.status
        payment.save()
        donation.status = Donation.Status.FAILED if status.status == Payment.Status.REJECTED else \
            Donation.Status.CANCELLED
        donation.save(update_fields=["status", "updated_at"])
        notify(donation.donor, "PAYMENT", "Tu pago no se completó",
               "No se realizó ningún cargo. Puedes intentarlo de nuevo.", f"/checkout/resultado/{payment.pk}")
        audit("payment.failed", obj=payment, source=source, status=status.status)
        return "failed"

    if previous == Payment.Status.APPROVED and status.status == Payment.Status.REFUNDED:
        payment.status = Payment.Status.REFUNDED
        payment.save()
        donation.status = Donation.Status.REFUNDED
        donation.save(update_fields=["status", "updated_at"])
        ledger.record_refund(donation)
        audit("payment.refunded", obj=payment, source=source, amount=payment.amount)
        return "refunded"

    payment.save()
    audit("payment.transition_ignored", obj=payment, source=source, previous=previous, reported=status.status)
    return "transition-ignored"


def _activate_subscription(donation: Donation):
    if not donation.subscription_id:
        return
    sub = Subscription.objects.select_for_update().get(pk=donation.subscription_id)
    if sub.status == Subscription.Status.CANCELLED:
        return
    start = max(timezone.now(), sub.current_period_end or timezone.now())
    sub.current_period_end = start + PERIOD[sub.interval]
    first = sub.status == Subscription.Status.PENDING
    sub.status = Subscription.Status.ACTIVE
    sub.save(update_fields=["current_period_end", "status", "updated_at"])
    if not first:
        notify(sub.user, "RENEWAL", "Patrocinio renovado",
               f"Tu patrocinio de ${sub.amount} se renovó. ¡Gracias!", "/panel/patrocinador")


def _after_paid(donation: Donation):
    from apps.gamification.services import evaluate_badges

    target = donation.target_label
    notify(donation.donor, "PAYMENT", "¡Donación confirmada!",
           f"Recibimos ${donation.amount} MXN para {target}.", "/panel/patrocinador")
    if donation.animal_id:
        notify(donation.animal.feeder, "DONATION", f"Nueva donación para {donation.animal.name}",
               f"${donation.amount} MXN", f"/animales/{donation.animal.slug}")
    evaluate_badges(donation.donor_id)


# --------------------------------------------------------------------------- webhooks

def handle_webhook(provider_code: str, request) -> tuple[int, str]:
    provider = get_provider(provider_code)
    try:
        notice = provider.parse_webhook(request)
    except InvalidSignature:
        audit("webhook.invalid_signature", request=request, provider=provider_code)
        return 401, "invalid-signature"

    try:
        with transaction.atomic():
            event = PaymentWebhookEvent.objects.create(
                provider=provider_code, event_id=notice.event_id[:160], event_type=notice.event_type[:60],
                payload=_safe_payload(request), signature_valid=True,
            )
    except IntegrityError:
        return 200, "duplicate"

    result = process_notice(provider, notice)
    event.processed = True
    event.processed_at = timezone.now()
    event.result = result[:200]
    if notice.payment_pk:
        event.payment_id = notice.payment_pk
    event.save(update_fields=["processed", "processed_at", "result", "payment"])
    return 200, result


def _safe_payload(request):
    import json

    try:
        return json.loads(request.body or b"{}")
    except ValueError:
        return {}


def process_notice(provider, notice) -> str:
    if notice.trusted_status is not None:  # sandbox firmado
        if not Payment.objects.filter(pk=notice.payment_pk, provider=provider.code).exists():
            return "unknown-payment"
        return apply_status(notice.payment_pk, notice.trusted_status, source="webhook")

    if not notice.provider_payment_id or notice.event_type not in ("payment", ""):
        return "ignored-event"
    try:
        status = provider.fetch_status(notice.provider_payment_id)  # nunca confiamos en el cuerpo del webhook
    except ProviderError as exc:
        logger.warning("fetch_status failed: %s", exc)
        return "provider-error"
    payment = Payment.objects.filter(pk=status.external_reference, provider=provider.code).first() \
        if (status.external_reference or "").isdigit() else None
    if payment is None:
        return "unknown-payment"
    return apply_status(payment.pk, status, source="webhook")


# --------------------------------------------------------------------------- conciliación

def reconcile(older_than_minutes: int = 10, limit: int = 200) -> dict:
    """Consulta a la pasarela los pagos pendientes antiguos y aplica su estado real."""
    cutoff = timezone.now() - timedelta(minutes=older_than_minutes)
    report = {"checked": 0, "updated": 0, "errors": 0, "expired": 0}
    pending = Payment.objects.filter(status=Payment.Status.PENDING, created_at__lt=cutoff).order_by("created_at")
    for payment in pending[:limit]:
        report["checked"] += 1
        try:
            provider = get_provider(payment.provider)
            if payment.provider_payment_id:
                status = provider.fetch_status(payment.provider_payment_id)
            elif hasattr(provider, "search_by_reference"):
                status = provider.search_by_reference(str(payment.pk))
            else:
                status = None
        except ProviderError:
            status = None
            if payment.provider != "simulated":
                report["errors"] += 1
        if status is not None:
            if apply_status(payment.pk, status, source="reconcile") in ("approved", "failed", "refunded"):
                report["updated"] += 1
        elif payment.created_at < timezone.now() - timedelta(days=2):
            apply_status(payment.pk, ProviderStatus(Payment.Status.CANCELLED, "", "expired"), source="reconcile")
            report["expired"] += 1
    return report
