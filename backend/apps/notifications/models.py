from django.conf import settings
from django.db import models


class Notification(models.Model):
    class Kind(models.TextChoices):
        POST = "POST", "Nueva publicación"
        FOOD_LOG = "FOOD_LOG", "Alimentación"
        DONATION = "DONATION", "Donación"
        PAYMENT = "PAYMENT", "Confirmación de pago"
        RENEWAL = "RENEWAL", "Renovación"
        COMMENT = "COMMENT", "Comentario"
        BADGE = "BADGE", "Insignia"
        ALERT = "ALERT", "Alerta"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    title = models.CharField(max_length=140)
    body = models.CharField(max_length=400, blank=True)
    link = models.CharField(max_length=200, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "read_at"])]


class PushSubscription(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="push_subscriptions")
    endpoint = models.URLField(max_length=500, unique=True)
    p256dh = models.CharField(max_length=200)
    auth = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)
