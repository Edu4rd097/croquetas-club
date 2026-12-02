from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import audit
from apps.notifications.services import notify

from .models import Role, User, Verification


@transaction.atomic
def submit_feeder_application(user: User, data: dict) -> Verification:
    if user.is_verified_feeder:
        raise ValidationError({"detail": "Ya eres alimentador verificado."})
    if user.is_platform_admin:
        raise ValidationError({"detail": "Las cuentas de administración no solicitan verificación."})
    if user.verifications.filter(status=Verification.Status.PENDING).exists():
        raise ValidationError({"detail": "Ya tienes una solicitud en revisión."})
    verification = Verification.objects.create(user=user, **data)
    for admin in User.objects.filter(role=Role.ADMIN, is_active=True):
        notify(admin, "ALERT", "Nueva solicitud de alimentador",
               f"{user.display_name} quiere ser alimentador.", "/panel/admin?tab=verificaciones")
    audit("feeder_application.submitted", actor=user, obj=verification)
    return verification


@transaction.atomic
def review_feeder_application(verification: Verification, *, reviewer: User, approve: bool, notes: str = "",
                              request=None) -> Verification:
    verification = Verification.objects.select_for_update().get(pk=verification.pk)
    if verification.status != Verification.Status.PENDING:
        raise ValidationError({"detail": "La solicitud ya fue revisada."})
    verification.status = Verification.Status.APPROVED if approve else Verification.Status.REJECTED
    verification.review_notes = notes[:500]
    verification.reviewed_by = reviewer
    verification.reviewed_at = timezone.now()
    verification.save()
    user = verification.user
    if approve:
        user.role = Role.FEEDER
        user.feeder_verified = True
        user.save(update_fields=["role", "feeder_verified"])
        notify(user, "ALERT", "¡Ya eres alimentador verificado!",
               "Ahora puedes registrar animales y documentar su alimentación.", "/panel/alimentador")
    else:
        notify(user, "ALERT", "Tu solicitud de alimentador no fue aprobada",
               notes or "Puedes enviar una nueva solicitud con más detalles.", "/configuracion")
    action = "feeder_application.approved" if approve else "feeder_application.rejected"
    audit(action, actor=reviewer, obj=verification, request=request, user_id=user.pk)
    return verification


@transaction.atomic
def admin_update_user(target: User, *, actor: User, data: dict, request=None) -> User:
    if target.pk == actor.pk and ("role" in data or data.get("is_active") is False):
        raise ValidationError({"detail": "No puedes cambiar tu propio rol ni desactivarte."})
    changed = {}
    for field in ("role", "feeder_verified", "is_active"):
        if field in data and getattr(target, field) != data[field]:
            changed[field] = f"{getattr(target, field)} -> {data[field]}"
            setattr(target, field, data[field])
    if target.role != Role.FEEDER:
        target.feeder_verified = False
    target.is_staff = target.role == Role.ADMIN
    target.save()
    if changed:
        audit("user.admin_update", actor=actor, obj=target, request=request, **changed)
    return target
