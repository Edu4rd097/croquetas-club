from decimal import Decimal

import pytest

from apps.core.geo import approximate
from apps.core.scope import out_of_scope_terms
from apps.notifications.models import Notification

pytestmark = pytest.mark.django_db


def test_health_and_stats(api, animal):
    assert api.get("/api/v1/health/").data["status"] == "ok"
    s = api.get("/api/v1/stats/").data
    assert s["animals"] == 1 and s["dogs"] == 1 and s["raised"] == "0.00"


def test_schema_is_served(api):
    assert api.get("/api/schema/").status_code == 200


def test_security_headers(api):
    r = api.get("/api/v1/health/")
    assert r["X-Content-Type-Options"] == "nosniff"
    assert r["X-Frame-Options"] == "DENY"
    assert "default-src 'none'" in r["Content-Security-Policy"]


def test_authenticated_responses_not_cacheable(as_user, sponsor):
    r = as_user(sponsor).get("/api/v1/users/me/")
    assert r["Cache-Control"] == "no-store"


def test_approximate_is_deterministic_and_coarse():
    a = approximate(25.671412, -100.309011, "x")
    assert a == approximate(25.671412, -100.309011, "x")
    assert abs(a[0] - Decimal("25.67")) <= Decimal("0.003")


def test_scope_detector_normalizes_accents():
    assert out_of_scope_terms("Necesita CIRUGÍA urgente") == ["cirugia"]
    assert out_of_scope_terms("Le gustan las croquetas") == []


def test_dashboards_by_role(as_user, sponsor, feeder, admin_user, animal):
    assert as_user(sponsor).get("/api/v1/dashboard/sponsor/").status_code == 200
    assert as_user(sponsor).get("/api/v1/dashboard/feeder/").status_code == 403
    d = as_user(feeder).get("/api/v1/dashboard/feeder/").data
    assert d["animals"][0]["slug"] == animal.slug
    assert as_user(feeder).get("/api/v1/dashboard/admin/").status_code == 403
    assert as_user(admin_user).get("/api/v1/dashboard/admin/").status_code == 200


def test_sponsor_dashboard_has_five_badges(as_user, sponsor):
    badges = as_user(sponsor).get("/api/v1/dashboard/sponsor/").data["badges"]
    assert [b["name"] for b in badges] == ["Primera Huellita", "Amigo Peludo", "Protector", "Corazón Animal",
                                           "Ángel de las Croquetas"]
    assert not any(b["earned"] for b in badges)


def test_notifications_are_private(as_user, sponsor, other_sponsor):
    n = Notification.objects.create(user=sponsor, kind="ALERT", title="Hola")
    other = as_user(other_sponsor)
    assert other.get("/api/v1/notifications/").data["count"] == 0
    assert other.post(f"/api/v1/notifications/{n.pk}/read/").status_code == 404
    mine = as_user(sponsor)
    assert mine.get("/api/v1/notifications/unread_count/").data["count"] == 1
    assert mine.post("/api/v1/notifications/read_all/").status_code == 204
    assert mine.get("/api/v1/notifications/unread_count/").data["count"] == 0


def test_audit_log_written_for_sensitive_actions(as_user, admin_user, sponsor, animal):
    from apps.audit.models import AuditLog

    as_user(admin_user).patch(f"/api/v1/admin/users/{sponsor.pk}/", {"is_active": False}, format="json")
    log = AuditLog.objects.get(action="user.admin_update")
    assert log.actor == admin_user
    with pytest.raises(ValueError):
        log.delete()


def test_seed_demo_command(db, settings):
    from django.core.management import call_command

    from apps.animals.models import Animal
    from apps.donations.models import Donation
    from apps.food_logs.models import FoodLog
    from apps.social.models import Post
    from apps.transparency.views import LedgerAuditView  # noqa: F401

    settings.DEBUG = True
    call_command("seed_demo")
    assert Animal.objects.filter(species="DOG", is_demo=True).count() == 10
    assert Animal.objects.filter(species="CAT", is_demo=True).count() == 10
    assert Post.objects.filter(is_demo=True).count() == 30
    assert FoodLog.objects.filter(is_demo=True).count() == 20
    assert Donation.objects.filter(is_demo=True).count() == 30
    from apps.transparency.models import FinancialLedgerEntry

    credits = sum(e.amount for e in FinancialLedgerEntry.objects.filter(direction="CREDIT"))
    debits = sum(e.amount for e in FinancialLedgerEntry.objects.filter(direction="DEBIT"))
    assert credits == debits
