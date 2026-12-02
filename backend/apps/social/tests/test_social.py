import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.animals.models import AnimalFollower
from apps.moderation.models import Report
from apps.notifications.models import Notification
from apps.social.models import Comment, Post

pytestmark = pytest.mark.django_db


def jpg():
    buf = io.BytesIO()
    Image.new("RGB", (30, 30), "orange").save(buf, "JPEG")
    return SimpleUploadedFile("f.jpg", buf.getvalue(), content_type="image/jpeg")


def mp4():
    return SimpleUploadedFile("v.mp4", b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 100, content_type="video/mp4")


def test_only_responsible_feeder_posts(as_user, feeder, other_feeder, sponsor, animal):
    data = {"animal": animal.slug, "body": "Hola"}
    assert as_user(sponsor).post("/api/v1/posts/", data, format="multipart").status_code == 403
    assert as_user(other_feeder).post("/api/v1/posts/", data, format="multipart").status_code == 403
    AnimalFollower.objects.create(animal=animal, user=sponsor)
    r = as_user(feeder).post("/api/v1/posts/", {**data, "files": [jpg(), mp4()]}, format="multipart")
    assert r.status_code == 201, r.data
    assert [m["kind"] for m in r.data["media"]] == ["IMAGE", "VIDEO"]
    assert Notification.objects.filter(user=sponsor, kind="POST").exists()


def test_rejects_non_media_upload(as_user, feeder, animal):
    bad = SimpleUploadedFile("x.jpg", b"MZ\x90\x00 not an image", content_type="image/jpeg")
    r = as_user(feeder).post("/api/v1/posts/", {"animal": animal.slug, "body": "x", "files": [bad]},
                             format="multipart")
    assert r.status_code == 400
    assert Post.objects.count() == 0


def test_feed_like_comment_and_counts(api, as_user, feeder, sponsor, animal):
    post = Post.objects.create(animal=animal, author=feeder, body="Desayuno")
    user = as_user(sponsor)
    assert user.post(f"/api/v1/posts/{post.pk}/like/").data == {"liked": True, "likes_count": 1}
    assert user.post(f"/api/v1/posts/{post.pk}/like/").data["likes_count"] == 1
    assert user.post(f"/api/v1/posts/{post.pk}/comments/", {"body": "¡Qué lindo!"}, format="json").status_code == 201
    assert Notification.objects.filter(user=feeder, kind="COMMENT").exists()
    api.force_authenticate(None)
    feed = api.get("/api/v1/feed/").data
    item = feed["results"][0]
    assert item["likes_count"] == 1 and item["comments_count"] == 1 and item["liked"] is False


def test_anonymous_cannot_like_or_comment(api, feeder, animal):
    post = Post.objects.create(animal=animal, author=feeder, body="x")
    assert api.post(f"/api/v1/posts/{post.pk}/like/").status_code == 401
    assert api.post(f"/api/v1/posts/{post.pk}/comments/", {"body": "x"}, format="json").status_code == 401


def test_comment_delete_permissions(as_user, feeder, sponsor, other_sponsor, animal):
    post = Post.objects.create(animal=animal, author=feeder, body="x")
    c = Comment.objects.create(post=post, author=sponsor, body="hola")
    assert as_user(other_sponsor).delete(f"/api/v1/comments/{c.pk}/").status_code == 403
    assert as_user(feeder).delete(f"/api/v1/comments/{c.pk}/").status_code == 204


def test_post_delete_only_by_manager(as_user, feeder, other_feeder, animal):
    post = Post.objects.create(animal=animal, author=feeder, body="x")
    assert as_user(other_feeder).delete(f"/api/v1/posts/{post.pk}/").status_code == 403
    assert as_user(feeder).delete(f"/api/v1/posts/{post.pk}/").status_code == 204


def test_report_and_moderation_hides_post(api, as_user, feeder, sponsor, admin_user, animal):
    post = Post.objects.create(animal=animal, author=feeder, body="x")
    api_s = as_user(sponsor)
    r = api_s.post("/api/v1/reports/", {"target_type": "POST", "target_id": post.pk, "reason": "SPAM"}, format="json")
    assert r.status_code == 201
    assert api_s.post("/api/v1/reports/", {"target_type": "POST", "target_id": post.pk, "reason": "SPAM"},
                      format="json").status_code == 400
    assert api_s.get("/api/v1/admin/reports/").status_code == 403
    report = Report.objects.get()
    assert as_user(admin_user).post(f"/api/v1/admin/reports/{report.pk}/hide/").status_code == 200
    api.force_authenticate(None)
    assert api.get("/api/v1/feed/").data["results"] == []


def test_following_feed_filter(as_user, feeder, sponsor, animal):
    Post.objects.create(animal=animal, author=feeder, body="x")
    api = as_user(sponsor)
    assert api.get("/api/v1/feed/?following=1").data["results"] == []
    AnimalFollower.objects.create(animal=animal, user=sponsor)
    assert len(api.get("/api/v1/feed/?following=1").data["results"]) == 1


def test_out_of_scope_post_is_flagged(as_user, feeder, animal):
    as_user(feeder).post("/api/v1/posts/", {"animal": animal.slug, "body": "Está en adopción, escríbanme"},
                         format="multipart")
    assert Report.objects.filter(reason="OUT_OF_SCOPE", target_type="POST").exists()
