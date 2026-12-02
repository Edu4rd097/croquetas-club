from rest_framework.permissions import SAFE_METHODS, BasePermission


class IsAdmin(BasePermission):
    message = "Solo administración."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_platform_admin)


class IsVerifiedFeeder(BasePermission):
    message = "Necesitas ser alimentador verificado."

    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and (u.is_verified_feeder or u.is_platform_admin))


class IsVerifiedFeederOrReadOnly(IsVerifiedFeeder):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return super().has_permission(request, view)


class WriteScopedThrottleMixin:
    """Aplica `throttle_scope` solo a métodos de escritura; las lecturas usan los límites generales."""

    def get_throttles(self):
        from rest_framework.throttling import AnonRateThrottle, UserRateThrottle

        if self.request.method in SAFE_METHODS:
            return [AnonRateThrottle(), UserRateThrottle()]
        return super().get_throttles()
