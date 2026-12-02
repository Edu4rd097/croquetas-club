from celery import shared_task


@shared_task
def renew_due_subscriptions():
    from .services import renew_due

    return renew_due()
