import io
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.donations.models import Donation
from apps.food_logs.models import Expense
from apps.transparency import ledger
from apps.transparency.models import FinancialLedgerEntry

pytestmark = pytest.mark.django_db


def paid(donor, animal, amount):
    d = Donation.objects.create(donor=donor, animal=animal, amount=Decimal(amount), status="PAID")
    ledger.record_donation(d)
    return d


def receipt():
    buf = io.BytesIO()
    Image.new("RGB", (30, 30), "white").save(buf, "JPEG")
    return SimpleUploadedFile("ticket.jpg", buf.getvalue(), content_type="image/jpeg")


def test_entries_are_immutable(sponsor, animal):
    paid(sponsor, animal, "50")
    e = FinancialLedgerEntry.objects.first()
    e.amount = Decimal("1")
    with pytest.raises(ValueError):
        e.save()
    with pytest.raises(ValueError):
        e.delete()
    with pytest.raises(ValueError):
        FinancialLedgerEntry.objects.update(amount=1)
    with pytest.raises(ValueError):
        FinancialLedgerEntry.objects.all().delete()


def test_double_entry_always_balances(sponsor, animal, admin_user):
    paid(sponsor, animal, "300")
    paid(sponsor, None, "200")
    ledger.allocate(animal=animal, amount=Decimal("150"), actor=admin_user)
    ledger.disburse(animal=animal, amount=Decimal("400"), actor=admin_user)
    credits = sum(e.amount for e in FinancialLedgerEntry.objects.filter(direction="CREDIT"))
    debits = sum(e.amount for e in FinancialLedgerEntry.objects.filter(direction="DEBIT"))
    assert credits == debits
    s = ledger.summary()
    assert s["raised"] == Decimal("500")
    assert s["disbursed"] == Decimal("400")
    assert s["documented_expenses"] == Decimal("0")
    assert s["pending_receipts"] == Decimal("400")
    assert s["platform_balance"] == Decimal("100")  # 50 fondo general + 50 animal


def test_cannot_allocate_or_disburse_more_than_available(sponsor, animal, admin_user):
    from rest_framework.exceptions import ValidationError

    paid(sponsor, None, "100")
    with pytest.raises(ValidationError):
        ledger.allocate(animal=animal, amount=Decimal("100.01"), actor=admin_user)
    with pytest.raises(ValidationError):
        ledger.disburse(animal=animal, amount=Decimal("1"), actor=admin_user)


def test_donation_cannot_be_credited_twice(sponsor, animal):
    from django.db import IntegrityError

    d = paid(sponsor, animal, "100")
    with pytest.raises(IntegrityError):
        ledger.record_donation(d)


def test_admin_finance_endpoints(as_user, admin_user, sponsor, animal):
    paid(sponsor, None, "200")
    api = as_user(admin_user)
    r = api.post("/api/v1/admin/allocations/", {"animal": animal.slug, "amount": "120"}, format="json")
    assert r.status_code == 201
    assert api.post("/api/v1/admin/allocations/", {"animal": animal.slug, "amount": "100"},
                    format="json").status_code == 400
    r = api.post("/api/v1/admin/disbursements/", {"animal": animal.slug, "amount": "100"}, format="json")
    assert r.status_code == 201 and r.data["feeder_name"] == "feeder"
    audit = api.get("/api/v1/admin/ledger-audit/").data
    assert audit["balanced"] is True and audit["unbalanced_transactions"] == 0


def test_non_admin_cannot_move_funds(as_user, feeder, sponsor, animal):
    paid(sponsor, animal, "200")
    for u in (feeder, sponsor):
        api = as_user(u)
        assert api.post("/api/v1/admin/allocations/", {"animal": animal.slug, "amount": "1"},
                        format="json").status_code == 403
        assert api.post("/api/v1/admin/disbursements/", {"animal": animal.slug, "amount": "1"},
                        format="json").status_code == 403


def test_food_log_with_receipt_and_expense_approval(as_user, feeder, other_feeder, admin_user, sponsor, animal):
    paid(sponsor, animal, "300")
    ledger.disburse(animal=animal, amount=Decimal("200"), actor=admin_user)

    data = {"animal": animal.slug, "fed_at": "2026-11-20T08:00:00-06:00", "food_type": "KIBBLE",
            "quantity": "250", "unit": "g", "cost": "80.00", "notes": "Comió bien", "receipt": receipt()}
    assert as_user(other_feeder).post("/api/v1/food-logs/", data, format="multipart").status_code == 403
    data["receipt"] = receipt()
    r = as_user(feeder).post("/api/v1/food-logs/", data, format="multipart")
    assert r.status_code == 201, r.data
    assert r.data["expense_status"] == "SUBMITTED"
    exp = Expense.objects.get()

    # El alimentador no aprueba sus propios gastos.
    assert as_user(feeder).post(f"/api/v1/expenses/{exp.pk}/approve/").status_code == 403
    api = as_user(admin_user)
    assert api.post(f"/api/v1/expenses/{exp.pk}/approve/").status_code == 200
    assert api.post(f"/api/v1/expenses/{exp.pk}/approve/").status_code == 400
    s = ledger.summary(animal)
    assert s["documented_expenses"] == Decimal("80.00")
    assert s["pending_receipts"] == Decimal("120.00")


def test_expense_above_disbursed_cannot_be_approved(as_user, feeder, admin_user, sponsor, animal):
    paid(sponsor, animal, "100")
    ledger.disburse(animal=animal, amount=Decimal("50"), actor=admin_user)
    r = as_user(feeder).post("/api/v1/expenses/", {"animal": animal.slug, "amount": "60", "receipts": receipt()},
                             format="multipart")
    assert r.status_code == 201
    assert as_user(admin_user).post(f"/api/v1/expenses/{r.data['id']}/approve/").status_code == 400
    assert Expense.objects.get().status == "SUBMITTED"


def test_expense_requires_receipt(as_user, feeder, animal):
    r = as_user(feeder).post("/api/v1/expenses/", {"animal": animal.slug, "amount": "60"}, format="multipart")
    assert r.status_code == 400


def test_public_transparency(api, sponsor, animal, admin_user):
    paid(sponsor, animal, "100")
    r = api.get("/api/v1/transparency/")
    assert r.status_code == 200 and r.data["raised"] == "100.00" and r.data["documented_expenses"] == "0.00"
    assert len(r.data["series"]) == 6
    a = api.get(f"/api/v1/transparency/animals/{animal.slug}/").data
    assert a["raised"] == "100.00"
    movements = api.get("/api/v1/transparency/movements/").data["results"]
    assert len(movements) == 1 and "donor" not in movements[0]


def test_monthly_series_ends_in_current_month():
    from django.utils import timezone

    from apps.transparency.views import monthly_series

    series = monthly_series()
    assert len(series) == 6
    assert series[-1]["month"] == timezone.localtime().strftime("%Y-%m")
    assert len({row["month"] for row in series}) == 6
