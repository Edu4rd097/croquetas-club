from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import APIException, ValidationError

from apps.animals.models import Animal
from apps.audit.services import audit
from apps.notifications.services import notify
from apps.payments.models import Payment
from apps.payments.providers import ProviderError, get_provider

from .models import Donation, Subscription


class PaymentUnavailable(APIException):
    status_code = 502
    default_detail = "La pasarela de pago no está disponible. No se realizó ningún cargo."


class IdempotencyConflict(APIException):
    status_code = 409
    default_detail = "Esta clave de idempotencia ya se usó con otros datos."


def _validate_amount(amount: Decimal):
    if amount < settings.DONATION_MIN or amount > settings.DONATION_MAX:
        raise ValidationError({"amount": f"El monto debe estar entre ${settings.DONATION_MIN} y ${settings.DONATION_MAX}."})
    if amount != amount.quantize(Decimal("0.01")):
        raise ValidationError({"amount": "Máximo dos decimales."})


def start_donation(*, user, amount: Decimal, animal: Animal | None, interval: str | None, idempotency_key: str,
                   message: str = "", anonymous: bool = False, request=None) -> Payment:
    if not idempotency_key or len(idempotency_key) > 80:
        raise ValidationError({"detail": "Falta la cabecera Idempotency-Key (máx. 80 caracteres)."})
    _validate_amount(amount)
    if animal is not None and animal.status != Animal.Status.ACTIVE:
        raise ValidationError({"animal": "Este animal no está recibiendo donaciones ahora."})

    existing = Payment.objects.filter(user=user, idempotency_key=idempotency_key).select_related("donation").first()
    if existing:
        d = existing.donation
        if d.amount != amount or d.animal_id != (animal.pk if animal else None):
            raise IdempotencyConflict()
        return existing

    try:
        provider = get_provider()
    except ProviderError as exc:
        raise PaymentUnavailable() from exc
    kind = Donation.Kind.RECURRING if interval else (
        Donation.Kind.ONE_TIME if amount in settings.SUGGESTED_AMOUNTS else Donation.Kind.CUSTOM)
    try:
        with transaction.atomic():
            sub = None
            if interval:
                sub = Subscription.objects.create(user=user, animal=animal, amount=amount, interval=interval,
                                                  provider=provider.code)
            donation = Donation.objects.create(donor=user, animal=animal, amount=amount, kind=kind,
                                               subscription=sub, message=message[:200], anonymous=anonymous)
            payment = Payment.objects.create(donation=donation, user=user, provider=provider.code,
                                             idempotency_key=idempotency_key, amount=amount)
    except IntegrityError:
        # Dos solicitudes simultáneas con la misma clave: devolvemos la que ganó.
        return Payment.objects.get(user=user, idempotency_key=idempotency_key)

    return _open_checkout(payment, provider, request=request)


def _open_checkout(payment: Payment, provider, request=None) -> Payment:
    try:
        reference, url = provider.create_checkout(payment)
    except ProviderError as exc:
        payment.status = Payment.Status.CANCELLED
        payment.status_detail = str(exc)[:120]
        payment.save(update_fields=["status", "status_detail", "updated_at"])
        Donation.objects.filter(pk=payment.donation_id).update(status=Donation.Status.CANCELLED)
        raise PaymentUnavailable() from exc
    payment.provider_reference = reference
    payment.checkout_url = url
    payment.save(update_fields=["provider_reference", "checkout_url", "updated_at"])
    audit("donation.checkout_started", actor=payment.user, obj=payment, request=request, amount=payment.amount,
          provider=payment.provider)
    return payment


@transaction.atomic
def cancel_subscription(sub: Subscription, *, user, request=None) -> Subscription:
    sub = Subscription.objects.select_for_update().get(pk=sub.pk)
    if sub.status == Subscription.Status.CANCELLED:
        return sub
    sub.status = Subscription.Status.CANCELLED
    sub.cancelled_at = timezone.now()
    sub.save(update_fields=["status", "cancelled_at", "updated_at"])
    # Los cobros pendientes de renovación se cancelan.
    for p in Payment.objects.filter(donation__subscription=sub, status=Payment.Status.PENDING):
        p.status = Payment.Status.CANCELLED
        p.status_detail = "Suscripción cancelada"
        p.save(update_fields=["status", "status_detail", "updated_at"])
        Donation.objects.filter(pk=p.donation_id).update(status=Donation.Status.CANCELLED)
    audit("subscription.cancelled", actor=user, obj=sub, request=request)
    return sub


def renew_due(now=None) -> int:
    """Genera el cobro del siguiente periodo de las suscripciones vencidas.

    Con Mercado Pago y el sandbox el cobro se confirma por el mismo flujo de checkout + webhook; con una
    pasarela de débito automático (preapproval / Stripe Billing) este paso lo hará la propia pasarela."""
    now = now or timezone.now()
    created = 0
    due = Subscription.objects.filter(status=Subscription.Status.ACTIVE, current_period_end__lte=now)
    for sub in due.select_related("user", "animal"):
        key = f"renewal-{sub.pk}-{sub.current_period_end:%Y%m%d}"
        if Payment.objects.filter(user=sub.user, idempotency_key=key).exists():
            continue
        provider = get_provider(sub.provider)
        with transaction.atomic():
            donation = Donation.objects.create(donor=sub.user, animal=sub.animal, amount=sub.amount,
                                               kind=Donation.Kind.RECURRING, subscription=sub, is_demo=sub.is_demo)
            payment = Payment.objects.create(donation=donation, user=sub.user, provider=provider.code,
                                             idempotency_key=key, amount=sub.amount, is_demo=sub.is_demo)
            Subscription.objects.filter(pk=sub.pk).update(status=Subscription.Status.PAST_DUE)
        try:
            payment = _open_checkout(payment, provider)
        except PaymentUnavailable:
            continue
        notify(sub.user, "RENEWAL", "Es momento de renovar tu patrocinio",
               f"Confirma tu aportación de ${sub.amount} para {donation.target_label}.",
               f"/checkout/pago/{payment.pk}")
        created += 1
    return created
