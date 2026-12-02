import hashlib
import hmac
import json
from decimal import Decimal
from urllib.parse import parse_qs, urlparse

import pytest
import responses
from django.test import override_settings

from apps.donations.models import Donation, Subscription
from apps.gamification.models import UserBadge
from apps.payments.models import Payment, PaymentWebhookEvent
from apps.payments.providers import SimulatedProvider
from apps.transparency import ledger
from apps.transparency.models import FinancialLedgerEntry

pytestmark = pytest.mark.django_db
DONATE = "/api/v1/donations/"


def donate(api, key="k1", **data):
    body = {"amount": "100.00", **data}
    return api.post(DONATE, body, format="json", HTTP_IDEMPOTENCY_KEY=key)


def sandbox_token(checkout_url):
    return parse_qs(urlparse(checkout_url).query)["t"][0]


def approve(api, checkout, outcome="approve"):
    return api.post(f"/api/v1/payments/sandbox/{checkout['payment_id']}/complete/",
                    {"outcome": outcome, "t": sandbox_token(checkout["checkout_url"])}, format="json")


def test_anonymous_cannot_donate(api, animal):
    assert donate(api, animal=animal.slug).status_code == 401


def test_idempotency_key_required(as_user, sponsor, animal):
    r = as_user(sponsor).post(DONATE, {"amount": "100", "animal": animal.slug}, format="json")
    assert r.status_code == 400


def test_same_key_returns_same_payment_and_conflict_on_changes(as_user, sponsor, animal):
    api = as_user(sponsor)
    a = donate(api, animal=animal.slug)
    b = donate(api, animal=animal.slug)
    assert a.status_code == b.status_code == 201
    assert a.data["payment_id"] == b.data["payment_id"]
    assert Payment.objects.count() == 1
    assert donate(api, animal=animal.slug, amount="50").status_code == 409


@pytest.mark.parametrize("amount", ["5", "10000.01", "12.345", "-20"])
def test_amount_limits(as_user, sponsor, animal, amount):
    assert donate(as_user(sponsor), animal=animal.slug, amount=amount).status_code == 400


def test_checkout_creates_pending_without_crediting(as_user, sponsor, animal):
    r = donate(as_user(sponsor), animal=animal.slug)
    assert r.data["status"] == "PENDING" and "/checkout/sandbox/" in r.data["checkout_url"]
    assert FinancialLedgerEntry.objects.count() == 0
    assert Donation.objects.get().status == "PENDING"


def test_sandbox_approval_credits_ledger_once(as_user, sponsor, animal):
    api = as_user(sponsor)
    checkout = donate(api, animal=animal.slug).data
    r = approve(api, checkout)
    assert r.status_code == 200 and r.data["status"] == "APPROVED"
    d = Donation.objects.get()
    assert d.status == "PAID" and d.paid_at
    assert ledger.balance("ANIMAL", animal=animal) == Decimal("100.00")
    # Reintento: el webhook ya procesado no vuelve a acreditar.
    approve(api, checkout)
    assert FinancialLedgerEntry.objects.filter(entry_type="DONATION").count() == 2  # débito + crédito
    assert ledger.balance("ANIMAL", animal=animal) == Decimal("100.00")
    assert UserBadge.objects.filter(user=sponsor, badge__code="primera-huellita").exists()
    assert sponsor.notifications.filter(kind="PAYMENT").exists()
    assert animal.feeder.notifications.filter(kind="DONATION").exists()


def test_rejected_payment_does_not_credit(as_user, sponsor, animal):
    api = as_user(sponsor)
    checkout = donate(api, animal=animal.slug).data
    assert approve(api, checkout, "reject").data["status"] == "REJECTED"
    assert Donation.objects.get().status == "FAILED"
    assert FinancialLedgerEntry.objects.count() == 0


def test_general_fund_donation(as_user, sponsor):
    api = as_user(sponsor)
    approve(api, donate(api).data)
    assert ledger.balance("GENERAL_FUND") == Decimal("100.00")


def test_cannot_complete_someone_elses_payment_or_read_it(as_user, sponsor, other_sponsor, animal):
    checkout = donate(as_user(sponsor), animal=animal.slug).data
    other = as_user(other_sponsor)
    assert approve(other, checkout).status_code == 404
    assert other.get(f"/api/v1/payments/{checkout['payment_id']}/").status_code == 404


def test_sandbox_requires_signed_token(as_user, sponsor, animal):
    api = as_user(sponsor)
    checkout = donate(api, animal=animal.slug).data
    r = api.post(f"/api/v1/payments/sandbox/{checkout['payment_id']}/complete/", {"outcome": "approve", "t": "x"},
                 format="json")
    assert r.status_code == 403
    assert Payment.objects.get().status == "PENDING"


def test_forged_webhook_rejected(api, as_user, sponsor, animal):
    checkout = donate(as_user(sponsor), animal=animal.slug).data
    body = json.dumps({"id": "evt-1", "payment_pk": checkout["payment_id"], "provider_payment_id": "x",
                       "status": "APPROVED", "amount": "100.00", "currency": "MXN"})
    r = api.post("/api/v1/payments/webhooks/simulated/", body, content_type="application/json",
                 HTTP_X_SANDBOX_SIGNATURE="deadbeef")
    assert r.status_code == 401
    assert Payment.objects.get().status == "PENDING"


def test_signed_webhook_with_wrong_amount_is_ignored(api, as_user, sponsor, animal):
    checkout = donate(as_user(sponsor), animal=animal.slug).data
    body = json.dumps({"id": "evt-2", "payment_pk": checkout["payment_id"], "provider_payment_id": "x",
                       "status": "APPROVED", "amount": "1.00", "currency": "MXN"}).encode()
    r = api.post("/api/v1/payments/webhooks/simulated/", body, content_type="application/json",
                 HTTP_X_SANDBOX_SIGNATURE=SimulatedProvider.sign(body))
    assert r.data["result"] == "mismatch-ignored"
    assert Payment.objects.get().status == "PENDING"


def test_sandbox_disabled_blocks_everything(as_user, sponsor, animal):
    with override_settings(SIMULATED_PAYMENTS_ENABLED=False):
        assert donate(as_user(sponsor), animal=animal.slug).status_code == 502
    assert FinancialLedgerEntry.objects.count() == 0


def test_monthly_subscription_activates_and_renews(as_user, sponsor, animal):
    from django.utils import timezone

    from apps.donations.services import renew_due

    api = as_user(sponsor)
    checkout = donate(api, animal=animal.slug, interval="MONTHLY").data
    approve(api, checkout)
    sub = Subscription.objects.get()
    assert sub.status == "ACTIVE" and sub.current_period_end > timezone.now()
    assert UserBadge.objects.filter(user=sponsor, badge__code="protector").exists()

    Subscription.objects.filter(pk=sub.pk).update(current_period_end=timezone.now())
    assert renew_due() == 1
    assert renew_due() == 0  # idempotente
    renewal = Payment.objects.exclude(pk=checkout["payment_id"]).get()
    assert renewal.status == "PENDING" and Subscription.objects.get().status == "PAST_DUE"

    r = api.post(f"/api/v1/subscriptions/{sub.pk}/cancel/")
    assert r.data["status"] == "CANCELLED"
    renewal.refresh_from_db()
    assert renewal.status == "CANCELLED"


def test_cannot_cancel_others_subscription(as_user, sponsor, other_sponsor, animal):
    api = as_user(sponsor)
    approve(api, donate(api, animal=animal.slug, interval="WEEKLY").data)
    sub = Subscription.objects.get()
    assert as_user(other_sponsor).post(f"/api/v1/subscriptions/{sub.pk}/cancel/").status_code == 404


# --------------------------------------------------------------------------- Mercado Pago

def mp_signed_headers(data_id, request_id="req-1", ts="1700000000", secret="mp-test-secret"):
    manifest = f"id:{data_id};request-id:{request_id};ts:{ts};"
    v1 = hmac.new(secret.encode(), manifest.encode(), hashlib.sha256).hexdigest()
    return {"HTTP_X_SIGNATURE": f"ts={ts},v1={v1}", "HTTP_X_REQUEST_ID": request_id}


@responses.activate
@override_settings(PAYMENTS_PROVIDER="mercadopago")
def test_mercadopago_flow_verifies_signature_and_queries_api(api, as_user, sponsor, animal):
    responses.post("https://mp.test/checkout/preferences",
                   json={"id": "pref-1", "init_point": "https://mp/init", "sandbox_init_point": "https://mp/sandbox"})
    checkout = donate(as_user(sponsor), animal=animal.slug).data
    assert checkout["checkout_url"] == "https://mp/sandbox"  # token TEST- → sandbox
    pid = checkout["payment_id"]

    responses.get("https://mp.test/v1/payments/999",
                  json={"id": 999, "status": "approved", "status_detail": "accredited", "transaction_amount": 100.0,
                        "currency_id": "MXN", "external_reference": str(pid)})
    body = json.dumps({"id": 555, "type": "payment", "data": {"id": "999"}})
    url = "/api/v1/payments/webhooks/mercadopago/?data.id=999&type=payment"

    bad = api.post(url, body, content_type="application/json", **mp_signed_headers("999", secret="otra"))
    assert bad.status_code == 401

    ok = api.post(url, body, content_type="application/json", **mp_signed_headers("999"))
    assert ok.status_code == 200 and ok.data["result"] == "approved"
    dup = api.post(url, body, content_type="application/json", **mp_signed_headers("999"))
    assert dup.data["result"] == "duplicate"
    assert PaymentWebhookEvent.objects.filter(provider="mercadopago").count() == 1
    assert ledger.balance("ANIMAL", animal=animal) == Decimal("100.00")


@responses.activate
@override_settings(PAYMENTS_PROVIDER="mercadopago")
def test_mercadopago_refund_reverses_ledger(api, as_user, sponsor, animal):
    responses.post("https://mp.test/checkout/preferences", json={"id": "p", "init_point": "https://mp/i"})
    pid = donate(as_user(sponsor), animal=animal.slug).data["payment_id"]
    payload = {"id": 1, "status": "approved", "transaction_amount": 100, "currency_id": "MXN",
               "external_reference": str(pid)}
    responses.get("https://mp.test/v1/payments/1", json=payload)
    url = "/api/v1/payments/webhooks/mercadopago/?data.id=1&type=payment"
    api.post(url, json.dumps({"id": "e1", "type": "payment"}), content_type="application/json",
             **mp_signed_headers("1"))
    responses.replace(responses.GET, "https://mp.test/v1/payments/1", json={**payload, "status": "refunded"})
    api.post(url, json.dumps({"id": "e2", "type": "payment"}), content_type="application/json",
             **mp_signed_headers("1", request_id="req-2"))
    assert Donation.objects.get().status == "REFUNDED"
    assert ledger.balance("ANIMAL", animal=animal) == Decimal("0.00")


@responses.activate
@override_settings(PAYMENTS_PROVIDER="mercadopago")
def test_reconcile_applies_provider_state(as_user, sponsor, animal):
    from datetime import timedelta

    from django.utils import timezone

    from apps.payments.services import reconcile

    responses.post("https://mp.test/checkout/preferences", json={"id": "p", "init_point": "https://mp/i"})
    pid = donate(as_user(sponsor), animal=animal.slug).data["payment_id"]
    Payment.objects.filter(pk=pid).update(created_at=timezone.now() - timedelta(hours=1))
    responses.get("https://mp.test/v1/payments/search",
                  json={"results": [{"id": 77}]})
    responses.get("https://mp.test/v1/payments/77",
                  json={"id": 77, "status": "approved", "transaction_amount": 100, "currency_id": "MXN",
                        "external_reference": str(pid)})
    report = reconcile()
    assert report["updated"] == 1
    assert Payment.objects.get().status == "APPROVED"
