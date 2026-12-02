"""Servicios y consultas del libro financiero.

Saldo de una cuenta = créditos - débitos. Toda escritura ocurre dentro de transaction.atomic y
con bloqueo de la fila del animal para evitar carreras al validar saldos."""

import uuid
from decimal import Decimal

from django.db import transaction
from django.db.models import Case, DecimalField, F, Q, Sum, Value, When
from rest_framework.exceptions import ValidationError

from .models import Account, AnimalAllocation, Disbursement, EntryType, FinancialLedgerEntry

ZERO = Decimal("0.00")
_signed = Case(
    When(direction="CREDIT", then=F("amount")),
    default=-F("amount"),
    output_field=DecimalField(max_digits=14, decimal_places=2),
)


def _post(entry_type, debit: dict, credit: dict, amount: Decimal, **common):
    """Crea el par débito/crédito de una transacción."""
    if amount is None or Decimal(amount) <= 0:
        raise ValidationError({"amount": "El monto debe ser mayor que cero."})
    tx = uuid.uuid4()
    entries = []
    for direction, side in (("DEBIT", debit), ("CREDIT", credit)):
        entries.append(
            FinancialLedgerEntry.objects.create(
                transaction_id=tx, entry_type=entry_type, direction=direction, amount=amount, **side, **common
            )
        )
    return entries


def balance(account: str, *, animal=None, feeder=None) -> Decimal:
    qs = FinancialLedgerEntry.objects.filter(account=account)
    if animal is not None:
        qs = qs.filter(animal=animal)
    if feeder is not None:
        qs = qs.filter(feeder=feeder)
    return qs.aggregate(total=Sum(_signed))["total"] or ZERO


# ---------------------------------------------------------------- escrituras

def record_donation(donation):
    """Llamado únicamente desde el procesamiento verificado de pagos."""
    target = {"account": Account.ANIMAL, "animal": donation.animal} if donation.animal_id else {
        "account": Account.GENERAL_FUND, "animal": None}
    return _post(
        EntryType.DONATION,
        debit={"account": Account.EXTERNAL, "animal": donation.animal},
        credit=target,
        amount=donation.amount,
        donation=donation,
        memo=f"Donación #{donation.pk}",
        is_demo=donation.is_demo,
    )


def record_refund(donation, memo=""):
    source = {"account": Account.ANIMAL, "animal": donation.animal} if donation.animal_id else {
        "account": Account.GENERAL_FUND, "animal": None}
    return _post(
        EntryType.REFUND,
        debit=source,
        credit={"account": Account.EXTERNAL, "animal": donation.animal},
        amount=donation.amount,
        memo=memo or f"Reembolso de donación #{donation.pk}",
        is_demo=donation.is_demo,
    )


@transaction.atomic
def allocate(*, animal, amount: Decimal, actor, memo="", is_demo=False) -> AnimalAllocation:
    from apps.animals.models import Animal

    Animal.objects.select_for_update().get(pk=animal.pk)
    available = balance(Account.GENERAL_FUND)
    if amount > available:
        raise ValidationError({"amount": f"El fondo general solo tiene ${available} disponibles."})
    allocation = AnimalAllocation.objects.create(animal=animal, amount=amount, memo=memo, created_by=actor,
                                                 is_demo=is_demo)
    _post(
        EntryType.ALLOCATION,
        debit={"account": Account.GENERAL_FUND, "animal": None},
        credit={"account": Account.ANIMAL, "animal": animal},
        amount=amount, allocation=allocation, created_by=actor, memo=memo or "Asignación del fondo general",
        is_demo=is_demo,
    )
    return allocation


@transaction.atomic
def disburse(*, animal, amount: Decimal, actor, method="Transferencia", reference="", memo="",
             is_demo=False) -> Disbursement:
    from apps.animals.models import Animal

    animal = Animal.objects.select_for_update().get(pk=animal.pk)
    available = balance(Account.ANIMAL, animal=animal)
    if amount > available:
        raise ValidationError({"amount": f"{animal.name} solo tiene ${available} disponibles."})
    if not animal.feeder.is_verified_feeder:
        raise ValidationError({"detail": "El alimentador responsable no está verificado."})
    d = Disbursement.objects.create(animal=animal, feeder=animal.feeder, amount=amount, method=method,
                                    reference=reference, memo=memo, created_by=actor, is_demo=is_demo)
    _post(
        EntryType.DISBURSEMENT,
        debit={"account": Account.ANIMAL, "animal": animal},
        credit={"account": Account.FEEDER, "animal": animal, "feeder": animal.feeder},
        amount=amount, disbursement=d, created_by=actor, memo=memo or f"Desembolso a {animal.feeder}",
        is_demo=is_demo,
    )
    return d


def record_expense(expense, *, actor):
    """Gasto aprobado: sale del saldo por comprobar del alimentador."""
    available = balance(Account.FEEDER, animal=expense.animal, feeder=expense.feeder)
    if expense.amount > available:
        raise ValidationError(
            {"amount": f"El gasto supera lo desembolsado pendiente de comprobar (${available})."}
        )
    return _post(
        EntryType.EXPENSE,
        debit={"account": Account.FEEDER, "animal": expense.animal, "feeder": expense.feeder},
        credit={"account": Account.EXPENSES, "animal": expense.animal},
        amount=expense.amount, expense=expense, created_by=actor, memo=expense.description[:200],
        is_demo=expense.is_demo,
    )


# ---------------------------------------------------------------- lecturas

def _credits(qs, **filters):
    return qs.filter(direction="CREDIT", **filters).aggregate(t=Sum("amount"))["t"] or ZERO


def _debits(qs, **filters):
    return qs.filter(direction="DEBIT", **filters).aggregate(t=Sum("amount"))["t"] or ZERO


def summary(animal=None) -> dict:
    """Métricas de transparencia. No confunde recaudado con gastado."""
    qs = FinancialLedgerEntry.objects.all()
    if animal is not None:
        qs = qs.filter(animal=animal)
    raised = _credits(qs, entry_type=EntryType.DONATION)
    refunded = _credits(qs, entry_type=EntryType.REFUND)
    disbursed = _credits(qs, entry_type=EntryType.DISBURSEMENT)
    spent = _credits(qs, entry_type=EntryType.EXPENSE)
    if animal is None:
        allocated = _credits(qs, account=Account.ANIMAL)
        general_fund = balance(Account.GENERAL_FUND)
        animal_funds = balance(Account.ANIMAL)
        platform_balance = general_fund + animal_funds
    else:
        allocated = _credits(qs, account=Account.ANIMAL)
        general_fund = None
        platform_balance = balance(Account.ANIMAL, animal=animal)
        animal_funds = platform_balance
    return {
        "raised": raised,
        "refunded": refunded,
        "allocated": allocated,
        "disbursed": disbursed,
        "documented_expenses": spent,
        "pending_receipts": disbursed - spent,
        "general_fund_balance": general_fund,
        "animal_funds_balance": animal_funds,
        "platform_balance": platform_balance,
    }


def raised_this_month(animal) -> Decimal:
    from django.utils import timezone

    start = timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return FinancialLedgerEntry.objects.filter(
        animal=animal, account=Account.ANIMAL, direction="CREDIT", created_at__gte=start,
    ).filter(Q(entry_type=EntryType.DONATION) | Q(entry_type=EntryType.ALLOCATION)).aggregate(
        t=Sum("amount"))["t"] or ZERO


def annotate_animal_totals(qs):
    """Añade al queryset de animales lo recaudado en total (donaciones directas + asignaciones)."""
    from django.db.models import OuterRef, Subquery
    from django.db.models.functions import Coalesce

    sub = (
        FinancialLedgerEntry.objects.filter(animal=OuterRef("pk"), account=Account.ANIMAL, direction="CREDIT")
        .values("animal")
        .annotate(t=Sum("amount"))
        .values("t")
    )
    return qs.annotate(
        total_raised=Coalesce(Subquery(sub, output_field=DecimalField(max_digits=14, decimal_places=2)),
                              Value(ZERO), output_field=DecimalField(max_digits=14, decimal_places=2))
    )
