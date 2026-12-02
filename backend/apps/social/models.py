from django.conf import settings
from django.db import models

from apps.core.models import TimeStamped, upload_to


class Post(TimeStamped):
    class Status(models.TextChoices):
        PUBLISHED = "PUBLISHED", "Publicada"
        HIDDEN = "HIDDEN", "Oculta por moderación"

    animal = models.ForeignKey("animals.Animal", on_delete=models.CASCADE, related_name="posts")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="posts")
    body = models.TextField(max_length=2000)
    food_log = models.ForeignKey("food_logs.FoodLog", null=True, blank=True, on_delete=models.SET_NULL,
                                 related_name="posts")
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.PUBLISHED, db_index=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]


class PostMedia(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="media")
    file = models.FileField(upload_to=upload_to("posts"))
    kind = models.CharField(max_length=5, choices=[("IMAGE", "Imagen"), ("VIDEO", "Video")])
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]


class Comment(TimeStamped):
    class Status(models.TextChoices):
        VISIBLE = "VISIBLE", "Visible"
        HIDDEN = "HIDDEN", "Oculto"

    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="comments")
    body = models.CharField(max_length=500)
    status = models.CharField(max_length=7, choices=Status.choices, default=Status.VISIBLE)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["created_at"]


class Like(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="likes")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="likes")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["post", "user"], name="unique_like")]
