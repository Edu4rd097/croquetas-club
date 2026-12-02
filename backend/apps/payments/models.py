from django.conf import settings
from django.db import models

from apps.core.models import TimeStamped


class Provider(models.TextChoices):
    SIMULATED = "simulated", "Sandbox interno (sin dinero real)"
    MERCADOPAGO = "mercadopago", "Mercado Pago"
    STRIPE = "stripe", "Stripe"


class Payment(TimeStamped):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pendiente"
        APPROVED = "APPROVED", "Aprobado"
        REJECTED = "REJECTED", "Rechazado"
        CANCELLED = "CANCELLED", "Cancelado"
        REFUNDED = "REFUNDED", "Reembolsado"

    FINAL = {Status.APPROVED, Status.REJECTED, Status.CANCELLED, Status.REFUNDED}

    donation = models.OneToOneField("donations.Donation", on_delete=models.PROTECT, related_name="payment")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="payments")
    provider = models.CharField(max_length=20, choices=Provider.choices)
    provider_reference = models.CharField(max_length=120, blank=True, help_text="Preferencia / sesión de checkout")
    provider_payment_id = models.CharField(max_length=120, blank=True, db_index=True)
    idempotency_key = models.CharField(max_length=80)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3, default="MXN")
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.PENDING, db_index=True)
    status_detail = models.CharField(max_length=120, blank=True)
    checkout_url = models.URLField(max_length=500, blank=True)
    last_checked_at = models.DateTimeField(null=True, blank=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "idempotency_key"], name="unique_payment_idempotency"),
            models.UniqueConstraint(
                fields=["provider", "provider_payment_id"], condition=~models.Q(provider_payment_id=""),
                name="unique_provider_payment",
            ),
        ]


class PaymentWebhookEvent(models.Model):
    provider = models.CharField(max_length=20, choices=Provider.choices)
    event_id = models.CharField(max_length=160)
    event_type = models.CharField(max_length=60, blank=True)
    payload = models.JSONField(default=dict)
    signature_valid = models.BooleanField(default=False)
    processed = models.BooleanField(default=False)
    result = models.CharField(max_length=200, blank=True)
    payment = models.ForeignKey(Payment, null=True, blank=True, on_delete=models.SET_NULL, related_name="events")
    received_at = models.DateTimeField(auto_now_add=True)
    processed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-received_at"]
        constraints = [models.UniqueConstraint(fields=["provider", "event_id"], name="unique_webhook_event")]
