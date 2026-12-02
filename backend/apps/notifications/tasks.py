import json
import logging

from celery import shared_task
from django.conf import settings
from django.contrib.auth import get_user_model

logger = logging.getLogger(__name__)


@shared_task
def fan_out(user_ids, kind, title, body="", link=""):
    from .services import notify

    for user in get_user_model().objects.filter(pk__in=user_ids, is_active=True).select_related("profile"):
        notify(user, kind, title, body, link)


@shared_task
def send_push(notification_id):
    if not (settings.VAPID_PRIVATE_KEY and settings.VAPID_CLAIM_EMAIL):
        return "push-disabled"
    from pywebpush import WebPushException, webpush

    from .models import Notification, PushSubscription

    n = Notification.objects.filter(pk=notification_id).first()
    if not n:
        return "missing"
    payload = json.dumps({"title": n.title, "body": n.body, "url": n.link or "/"})
    for sub in PushSubscription.objects.filter(user_id=n.user_id):
        try:
            webpush(
                {"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                payload,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": f"mailto:{settings.VAPID_CLAIM_EMAIL}"},
            )
        except WebPushException as exc:
            if exc.response is not None and exc.response.status_code in (404, 410):
                sub.delete()
            else:
                logger.warning("push failed: %s", exc)
    return "sent"
