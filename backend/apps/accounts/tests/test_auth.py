import pytest
from django.conf import settings

from apps.accounts.models import Role, User, Verification

pytestmark = pytest.mark.django_db

REGISTER = "/api/v1/auth/register/"
LOGIN = "/api/v1/auth/login/"
REFRESH = "/api/v1/auth/refresh/"
LOGOUT = "/api/v1/auth/logout/"


def register(api, **extra):
    data = {"email": "Nueva@Test.mx", "password": "Croquetas-Segura-99", "display_name": "Nueva",
            "accept_terms": True, **extra}
    return api.post(REGISTER, data, format="json")


def test_register_creates_sponsor_and_sets_httponly_refresh_cookie(api):
    r = register(api)
    assert r.status_code == 201, r.data
    assert r.data["user"]["role"] == "SPONSOR"
    assert r.data["user"]["email"] == "nueva@test.mx"
    assert "access" in r.data and "refresh" not in r.data
    cookie = r.cookies[settings.REFRESH_COOKIE_NAME]
    assert cookie["httponly"] and cookie["path"] == "/api/v1/auth/" and cookie["samesite"] == "Strict"


def test_cannot_escalate_role_at_registration(api):
    r = register(api, role="ADMIN", feeder_verified=True, is_staff=True)
    assert r.status_code == 201
    u = User.objects.get(email="nueva@test.mx")
    assert u.role == Role.SPONSOR and not u.feeder_verified and not u.is_staff


def test_register_requires_terms_and_strong_password(api):
    assert register(api, accept_terms=False).status_code == 400
    assert register(api, password="12345678901").status_code == 400


def test_auth_endpoints_require_guard_header():
    from rest_framework.test import APIClient

    r = APIClient().post(LOGIN, {"email": "a@b.mx", "password": "x"}, format="json")
    assert r.status_code == 403


def test_login_refresh_rotation_and_logout(api, sponsor):
    r = api.post(LOGIN, {"email": "SPONSOR@test.mx", "password": "Una-Clave-Segura-123"}, format="json")
    assert r.status_code == 200
    old_refresh = r.cookies[settings.REFRESH_COOKIE_NAME].value

    r2 = api.post(REFRESH)
    assert r2.status_code == 200 and r2.data["access"]
    new_refresh = r2.cookies[settings.REFRESH_COOKIE_NAME].value
    assert new_refresh != old_refresh

    # El refresh anterior quedó en lista negra (rotación).
    api.cookies[settings.REFRESH_COOKIE_NAME] = old_refresh
    assert api.post(REFRESH).status_code == 401

    api.cookies[settings.REFRESH_COOKIE_NAME] = new_refresh
    assert api.post(LOGOUT).status_code == 204
    api.cookies[settings.REFRESH_COOKIE_NAME] = new_refresh
    assert api.post(REFRESH).status_code == 401


def test_wrong_password_is_generic(api, sponsor):
    r = api.post(LOGIN, {"email": "sponsor@test.mx", "password": "mala"}, format="json")
    assert r.status_code == 401
    assert "incorrectos" in r.data["detail"]


def test_access_token_authenticates(api, sponsor):
    access = api.post(LOGIN, {"email": "sponsor@test.mx", "password": "Una-Clave-Segura-123"},
                      format="json").data["access"]
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    assert api.get("/api/v1/users/me/").data["email"] == "sponsor@test.mx"


def test_me_cannot_change_role(as_user, sponsor):
    api = as_user(sponsor)
    r = api.patch("/api/v1/users/me/", {"role": "ADMIN", "feeder_verified": True, "display_name": "Otro"},
                  format="json")
    assert r.status_code == 200
    sponsor.refresh_from_db()
    assert sponsor.role == Role.SPONSOR and not sponsor.feeder_verified and sponsor.display_name == "Otro"


def test_password_change_revokes_sessions(api, sponsor):
    api.post(LOGIN, {"email": "sponsor@test.mx", "password": "Una-Clave-Segura-123"}, format="json")
    api.force_authenticate(sponsor)
    r = api.post("/api/v1/users/me/password/", {"current_password": "Una-Clave-Segura-123",
                                                 "new_password": "Otra-Clave-Mejor-456"}, format="json")
    assert r.status_code == 204
    api.force_authenticate(None)
    assert api.post(REFRESH).status_code == 401


def test_feeder_application_flow(as_user, sponsor, admin_user):
    api = as_user(sponsor)
    data = {"full_name": "Ana", "phone": "81 1234 5678", "city": "Monterrey", "area_description": "Parque",
            "motivation": "Alimento perritos", "animals_estimate": 3}
    assert api.post("/api/v1/users/me/feeder-application/", data, format="json").status_code == 201
    assert api.post("/api/v1/users/me/feeder-application/", data, format="json").status_code == 400  # duplicada
    # Un patrocinador no puede aprobarse a sí mismo
    v = Verification.objects.get(user=sponsor)
    assert api.post(f"/api/v1/admin/verifications/{v.pk}/approve/").status_code == 403

    admin = as_user(admin_user)
    assert admin.post(f"/api/v1/admin/verifications/{v.pk}/approve/").status_code == 200
    sponsor.refresh_from_db()
    assert sponsor.role == Role.FEEDER and sponsor.feeder_verified
    assert sponsor.notifications.filter(title__icontains="verificado").exists()


def test_admin_cannot_demote_self(as_user, admin_user):
    r = as_user(admin_user).patch(f"/api/v1/admin/users/{admin_user.pk}/", {"role": "SPONSOR"}, format="json")
    assert r.status_code == 400


def test_admin_endpoints_reject_non_admin(as_user, sponsor, feeder):
    for u in (sponsor, feeder):
        api = as_user(u)
        for url in ("/api/v1/admin/users/", "/api/v1/admin/verifications/", "/api/v1/dashboard/admin/",
                    "/api/v1/admin/audit-logs/", "/api/v1/admin/ledger-audit/"):
            assert api.get(url).status_code == 403, url
