from django.db import transaction

from .models import Notification

PREFERENCE_BY_KIND = {
    "POST": "notify_posts",
    "FOOD_LOG": "notify_food_logs",
    "DONATION": "notify_donations",
    "COMMENT": "notify_comments",
}


def after_commit(fn):
    """Con Celery real la tarea se encola al confirmar la transacción; en modo eager se ejecuta ya."""
    from django.conf import settings

    if settings.CELERY_TASK_ALWAYS_EAGER:
        fn()
    else:
        transaction.on_commit(fn)


def wants(user, kind: str) -> bool:
    field = PREFERENCE_BY_KIND.get(kind)
    profile = getattr(user, "profile", None)
    if not field or profile is None:
        return True
    return getattr(profile, field, True)


def notify(user, kind: str, title: str, body: str = "", link: str = "") -> Notification | None:
    if not user or not user.is_active or not wants(user, kind):
        return None
    notification = Notification.objects.create(user=user, kind=kind, title=title[:140], body=body[:400],
                                               link=link[:200])
    from django.conf import settings

    if settings.VAPID_PRIVATE_KEY:
        from .tasks import send_push

        after_commit(lambda: send_push.delay(notification.pk))
    return notification


def notify_many(user_ids, kind: str, title: str, body: str = "", link: str = ""):
    from .tasks import fan_out

    ids = list(user_ids)
    if ids:
        after_commit(lambda: fan_out.delay(ids, kind, title, body, link))
