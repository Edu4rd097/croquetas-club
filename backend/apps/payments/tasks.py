from celery import shared_task


@shared_task
def reconcile_pending_payments():
    from .services import reconcile

    return reconcile()
