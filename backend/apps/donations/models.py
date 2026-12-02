from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.core.models import TimeStamped

AMOUNT_VALIDATORS = [MinValueValidator(Decimal("10.00")), MaxValueValidator(Decimal("10000.00"))]


class Subscription(TimeStamped):
    """Patrocinio recurrente semanal o mensual."""

    class Interval(models.TextChoices):
        WEEKLY = "WEEKLY", "Semanal"
        MONTHLY = "MONTHLY", "Mensual"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pendiente del primer pago"
        ACTIVE = "ACTIVE", "Activa"
        PAST_DUE = "PAST_DUE", "Pago pendiente"
        CANCELLED = "CANCELLED", "Cancelada"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="subscriptions")
    animal = models.ForeignKey("animals.Animal", null=True, blank=True, on_delete=models.PROTECT,
                               related_name="subscriptions")
    amount = models.DecimalField(max_digits=10, decimal_places=2, validators=AMOUNT_VALIDATORS)
    interval = models.CharField(max_length=7, choices=Interval.choices)
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.PENDING, db_index=True)
    provider = models.CharField(max_length=20)
    provider_subscription_id = models.CharField(max_length=120, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]


class Donation(TimeStamped):
    class Kind(models.TextChoices):
        ONE_TIME = "ONE_TIME", "Donación única"
        CUSTOM = "CUSTOM", "Donación personalizada"
        RECURRING = "RECURRING", "Patrocinio recurrente"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pendiente"
        PAID = "PAID", "Pagada"
        FAILED = "FAILED", "Fallida"
        CANCELLED = "CANCELLED", "Cancelada"
        REFUNDED = "REFUNDED", "Reembolsada"

    donor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="donations")
    animal = models.ForeignKey("animals.Animal", null=True, blank=True, on_delete=models.PROTECT,
                               related_name="donations", help_text="Vacío = fondo general de alimentación.")
    amount = models.DecimalField(max_digits=10, decimal_places=2, validators=AMOUNT_VALIDATORS)
    currency = models.CharField(max_length=3, default="MXN")
    kind = models.CharField(max_length=9, choices=Kind.choices, default=Kind.ONE_TIME)
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.PENDING, db_index=True)
    subscription = models.ForeignKey(Subscription, null=True, blank=True, on_delete=models.PROTECT,
                                     related_name="donations")
    message = models.CharField(max_length=200, blank=True)
    anonymous = models.BooleanField(default=False)
    paid_at = models.DateTimeField(null=True, blank=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]

    @property
    def target_label(self):
        return self.animal.name if self.animal_id else "Fondo general de alimentación"
