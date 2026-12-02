import io
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.animals.models import Animal
from apps.moderation.models import Report

pytestmark = pytest.mark.django_db

BASE = "/api/v1/animals/"


def png(name="a.png"):
    buf = io.BytesIO()
    Image.new("RGB", (40, 40), "orange").save(buf, "PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


NEW = {"name": "Nube", "species": "CAT", "approx_age": "1 año", "short_story": "Gatita del mercado",
       "story": "Vive cerca del mercado.", "city": "Puebla", "area": "Analco", "monthly_goal": "500.00",
       "lat": "19.043512", "lng": "-98.198765"}


def test_public_list_and_detail(api, animal):
    r = api.get(BASE)
    assert r.status_code == 200 and r.data["count"] == 1
    card = r.data["results"][0]
    assert card["total_raised"] == "0.00" and card["progress"] == 0
    d = api.get(f"{BASE}{animal.slug}/")
    assert d.status_code == 200 and d.data["feeder"]["display_name"] == "feeder"
    assert "email" not in d.data["feeder"]


def test_filters(api, animal, feeder):
    Animal.objects.create(name="Michi", species="CAT", approx_age="1", short_story="x", story="x", city="Puebla",
                          area="a", feeder=feeder)
    assert api.get(BASE, {"species": "CAT"}).data["count"] == 1
    assert api.get(BASE, {"city": "monterrey"}).data["count"] == 1
    assert api.get(BASE, {"ordering": "least_sponsored"}).status_code == 200
    assert api.get(f"{BASE}cities/").data == ["Monterrey", "Puebla"]


def test_sponsor_cannot_create_animal(as_user, sponsor):
    assert as_user(sponsor).post(BASE, NEW, format="json").status_code == 403


def test_unverified_feeder_cannot_create(as_user, db):
    from conftest import make_user

    u = make_user("pending@test.mx", role="FEEDER", verified=False)
    assert as_user(u).post(BASE, NEW, format="json").status_code == 403


def test_feeder_creates_with_approximate_location_only(as_user, feeder):
    r = as_user(feeder).post(BASE, NEW, format="json")
    assert r.status_code == 201, r.data
    a = Animal.objects.get(slug=r.data["slug"])
    assert a.feeder == feeder
    assert a.approx_lat != Decimal("19.043512")
    assert abs(a.approx_lat - Decimal("19.04")) <= Decimal("0.004")
    assert a.approx_lat.as_tuple().exponent == -3  # nunca más de 3 decimales (~100 m) y desplazada


def test_feeder_cannot_edit_or_archive_others_animal(as_user, other_feeder, animal):
    api = as_user(other_feeder)
    assert api.patch(f"{BASE}{animal.slug}/", {"name": "Hackeado"}, format="json").status_code in (403, 404)
    assert api.delete(f"{BASE}{animal.slug}/").status_code in (403, 404)
    assert api.post(f"{BASE}{animal.slug}/photos/", {"image": png()}, format="multipart").status_code == 403
    animal.refresh_from_db()
    assert animal.name == "Canela" and animal.status == "ACTIVE"


def test_owner_edits_and_archive_keeps_history(as_user, feeder, animal):
    api = as_user(feeder)
    assert api.patch(f"{BASE}{animal.slug}/", {"name": "Canelita"}, format="json").status_code == 200
    assert api.delete(f"{BASE}{animal.slug}/").status_code == 204
    animal.refresh_from_db()
    assert animal.status == "ARCHIVED"
    assert api.get(BASE).data["count"] == 0


def test_feeder_cannot_hide_or_unhide(as_user, feeder, animal):
    api = as_user(feeder)
    assert api.patch(f"{BASE}{animal.slug}/", {"status": "HIDDEN"}, format="json").status_code == 400


def test_admin_can_edit_any(as_user, admin_user, animal):
    assert as_user(admin_user).patch(f"{BASE}{animal.slug}/", {"monthly_goal": "700"},
                                     format="json").status_code == 200


def test_gallery_upload_validates_content(as_user, feeder, animal):
    api = as_user(feeder)
    ok = api.post(f"{BASE}{animal.slug}/photos/", {"image": png()}, format="multipart")
    assert ok.status_code == 201
    fake = SimpleUploadedFile("x.png", b"<?php echo 'no'; ?>", content_type="image/png")
    assert api.post(f"{BASE}{animal.slug}/photos/", {"image": fake}, format="multipart").status_code == 400


def test_follow_unfollow(as_user, sponsor, animal):
    api = as_user(sponsor)
    assert api.post(f"{BASE}{animal.slug}/follow/").data == {"following": True, "followers_count": 1}
    assert api.post(f"{BASE}{animal.slug}/follow/").data["followers_count"] == 1  # idempotente
    assert api.get(f"{BASE}{animal.slug}/").data["is_following"] is True
    assert api.delete(f"{BASE}{animal.slug}/follow/").data["followers_count"] == 0


def test_out_of_scope_story_is_flagged(as_user, feeder):
    r = as_user(feeder).post(BASE, {**NEW, "story": "Necesitamos juntar para su cirugía de cadera."}, format="json")
    assert r.status_code == 201
    assert Report.objects.filter(target_type="ANIMAL", reason="OUT_OF_SCOPE", reporter=None).exists()


def test_paused_animal_hidden_from_public_but_visible_to_owner(api, as_user, feeder, animal):
    animal.status = "PAUSED"
    animal.save()
    assert api.get(f"{BASE}{animal.slug}/").status_code == 404
    assert as_user(feeder).get(f"{BASE}{animal.slug}/").status_code == 200


def test_map_exposes_only_approximate_fields(api, animal):
    animal.approx_lat, animal.approx_lng = Decimal("25.671"), Decimal("-100.309")
    animal.save()
    row = api.get(f"{BASE}map/").data[0]
    assert set(row) == {"slug", "name", "species", "city", "area", "lat", "lng", "cover", "progress"}
