import shutil
from decimal import Decimal

import pytest
from django.conf import settings
from rest_framework.test import APIClient

from apps.accounts.models import Role, User, UserProfile
from apps.animals.models import Animal


@pytest.fixture(autouse=True, scope="session")
def _clean_media():
    yield
    shutil.rmtree(settings.MEDIA_ROOT, ignore_errors=True)


def make_user(email, role=Role.SPONSOR, verified=False, **extra):
    u = User.objects.create_user(email=email, password="Una-Clave-Segura-123", display_name=email.split("@")[0],
                                 role=role, feeder_verified=verified, **extra)
    UserProfile.objects.create(user=u)
    return u


@pytest.fixture
def sponsor(db):
    return make_user("sponsor@test.mx")


@pytest.fixture
def other_sponsor(db):
    return make_user("otro@test.mx")


@pytest.fixture
def feeder(db):
    return make_user("feeder@test.mx", Role.FEEDER, verified=True)


@pytest.fixture
def other_feeder(db):
    return make_user("feeder2@test.mx", Role.FEEDER, verified=True)


@pytest.fixture
def admin_user(db):
    return make_user("admin@test.mx", Role.ADMIN, is_staff=True)


@pytest.fixture
def animal(feeder):
    return Animal.objects.create(name="Canela", species="DOG", approx_age="2 años", short_story="Vive en el parque",
                                 story="Historia", city="Monterrey", area="Centro", feeder=feeder,
                                 monthly_goal=Decimal("600"))


@pytest.fixture
def api():
    return APIClient(HTTP_X_REQUESTED_WITH="XMLHttpRequest")


@pytest.fixture
def as_user(api):
    def _login(user):
        api.force_authenticate(user)
        return api

    return _login
