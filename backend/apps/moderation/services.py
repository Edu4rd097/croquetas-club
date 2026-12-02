from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import audit
from apps.core.scope import out_of_scope_terms

from .models import Report


def auto_flag(target_type: str, target_id: int, *texts: str) -> Report | None:
    """Si el texto parece pedir dinero para algo distinto de alimentación, se abre un reporte de sistema."""
    terms = out_of_scope_terms(*texts)
    if not terms:
        return None
    report, _ = Report.objects.get_or_create(
        reporter=None, target_type=target_type, target_id=target_id, status=Report.Status.OPEN,
        defaults={"reason": Report.Reason.OUT_OF_SCOPE,
                  "details": "Marcado automáticamente: " + ", ".join(terms)},
    )
    return report


def get_target(target_type: str, target_id: int):
    from apps.animals.models import Animal
    from apps.social.models import Comment, Post

    model = {"POST": Post, "COMMENT": Comment, "ANIMAL": Animal}.get(target_type)
    if model is None:
        raise ValidationError({"target_type": "Tipo inválido."})
    obj = model.objects.filter(pk=target_id).first()
    if obj is None:
        raise ValidationError({"target_id": "El contenido no existe."})
    return obj


@transaction.atomic
def resolve(report: Report, *, actor, hide: bool, request=None) -> Report:
    report = Report.objects.select_for_update().get(pk=report.pk)
    if report.status != Report.Status.OPEN:
        raise ValidationError({"detail": "El reporte ya fue resuelto."})
    if hide:
        target = get_target(report.target_type, report.target_id)
        target.status = "HIDDEN"
        target.save(update_fields=["status"])
        # Todos los reportes abiertos sobre el mismo contenido quedan resueltos.
        Report.objects.filter(target_type=report.target_type, target_id=report.target_id,
                              status=Report.Status.OPEN).exclude(pk=report.pk).update(
            status=Report.Status.ACTIONED, resolved_by=actor, resolved_at=timezone.now())
    report.status = Report.Status.ACTIONED if hide else Report.Status.DISMISSED
    report.resolved_by = actor
    report.resolved_at = timezone.now()
    report.save()
    audit("report.actioned" if hide else "report.dismissed", actor=actor, obj=report, request=request,
          target=f"{report.target_type}:{report.target_id}")
    return report


@transaction.atomic
def restore(target_type: str, target_id: int, *, actor, request=None):
    target = get_target(target_type, target_id)
    target.status = {"POST": "PUBLISHED", "COMMENT": "VISIBLE", "ANIMAL": "ACTIVE"}[target_type]
    target.save(update_fields=["status"])
    audit("moderation.restored", actor=actor, obj=target, request=request)
    return target
