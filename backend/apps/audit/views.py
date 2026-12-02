from rest_framework import mixins, serializers, viewsets

from apps.core.permissions import IsAdmin

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.display_name", default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "created_at", "action", "actor_name", "object_type", "object_id", "metadata", "ip"]


class AuditLogViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdmin]
    serializer_class = AuditLogSerializer
    filterset_fields = ["action", "object_type"]
    queryset = AuditLog.objects.select_related("actor")
