"""Libro financiero de partida doble. Los asientos son inmutables: las correcciones se hacen con
asientos nuevos (por ejemplo, un reembolso), nunca editando o borrando los existentes."""

import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class Account(models.TextChoices):
    EXTERNAL = "EXTERNAL", "Donantes / pasarela"
    GENERAL_FUND = "GENERAL_FUND", "Fondo general de alimentación"
    ANIMAL = "ANIMAL", "Fondo del animal"
    FEEDER = "FEEDER", "En manos del alimentador (por comprobar)"
    EXPENSES = "EXPENSES", "Gasto documentado"


class EntryType(models.TextChoices):
    DONATION = "DONATION", "Donación recibida"
    ALLOCATION = "ALLOCATION", "Asignación del fondo general"
    DISBURSEMENT = "DISBURSEMENT", "Desembolso al alimentador"
    EXPENSE = "EXPENSE", "Gasto comprobado"
    REFUND = "REFUND", "Reembolso"


class ImmutableQuerySet(models.QuerySet):
    def update(self, **kwargs):
        raise ValueError("El libro financiero no admite actualizaciones.")

    def delete(self):
        raise ValueError("El libro financiero no admite borrados.")


class FinancialLedgerEntry(models.Model):
    transaction_id = models.UUIDField(default=uuid.uuid4, db_index=True)
    entry_type = models.CharField(max_length=12, choices=EntryType.choices, db_index=True)
    account = models.CharField(max_length=12, choices=Account.choices, db_index=True)
    direction = models.CharField(max_length=6, choices=[("DEBIT", "Débito"), ("CREDIT", "Crédito")])
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    animal = models.ForeignKey("animals.Animal", null=True, blank=True, on_delete=models.PROTECT,
                               related_name="ledger_entries")
    feeder = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT,
                               related_name="+")
    donation = models.ForeignKey("donations.Donation", null=True, blank=True, on_delete=models.PROTECT,
                                 related_name="ledger_entries")
    allocation = models.ForeignKey("AnimalAllocation", null=True, blank=True, on_delete=models.PROTECT,
                                   related_name="ledger_entries")
    disbursement = models.ForeignKey("Disbursement", null=True, blank=True, on_delete=models.PROTECT,
                                     related_name="ledger_entries")
    expense = models.ForeignKey("food_logs.Expense", null=True, blank=True, on_delete=models.PROTECT,
                                related_name="ledger_entries")
    memo = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT,
                                   related_name="+")
    is_demo = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    objects = ImmutableQuerySet.as_manager()

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            # Una donación solo puede acreditarse una vez (protección extra contra webhooks duplicados).
            models.UniqueConstraint(
                fields=["donation", "direction"], condition=models.Q(entry_type="DONATION"),
                name="donation_credited_once",
            ),
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="ledger_amount_positive"),
        ]

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValueError("Los asientos del libro son inmutables.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("Los asientos del libro son inmutables.")


class AnimalAllocation(models.Model):
    """Traspaso del fondo general al fondo de un animal (decisión de administración)."""

    animal = models.ForeignKey("animals.Animal", on_delete=models.PROTECT, related_name="allocations")
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal("1"))])
    memo = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    is_demo = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class Disbursement(models.Model):
    """Entrega de fondos del animal a su alimentador para comprar alimento."""

    animal = models.ForeignKey("animals.Animal", on_delete=models.PROTECT, related_name="disbursements")
    feeder = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="disbursements")
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal("1"))])
    method = models.CharField(max_length=40, default="Transferencia")
    reference = models.CharField(max_length=80, blank=True)
    memo = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    is_demo = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
