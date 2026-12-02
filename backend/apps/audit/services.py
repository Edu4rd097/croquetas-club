from .models import AuditLog

SENSITIVE_KEYS = {"password", "token", "access", "refresh", "secret", "authorization", "card"}


def client_ip(request):
    if request is None:
        return None
    return request.META.get("REMOTE_ADDR")


def audit(action: str, *, actor=None, obj=None, request=None, **metadata):
    clean = {k: v for k, v in metadata.items() if not any(s in k.lower() for s in SENSITIVE_KEYS)}
    if actor is None and request is not None and request.user.is_authenticated:
        actor = request.user
    return AuditLog.objects.create(
        actor=actor if (actor and actor.is_authenticated) else None,
        action=action,
        object_type=obj.__class__.__name__ if obj is not None else "",
        object_id=str(getattr(obj, "pk", "") or ""),
        metadata={k: str(v) for k, v in clean.items()},
        ip=client_ip(request),
    )
