from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.permissions import IsAdmin

from . import services
from .models import Report
from .serializers import AdminReportSerializer, ReportCreateSerializer


class ReportViewSet(mixins.CreateModelMixin, viewsets.GenericViewSet):
    serializer_class = ReportCreateSerializer
    permission_classes = [IsAuthenticated]
    throttle_scope = "reports"

    def perform_create(self, serializer):
        services.get_target(serializer.validated_data["target_type"], serializer.validated_data["target_id"])
        d = serializer.validated_data
        if Report.objects.filter(reporter=self.request.user, target_type=d["target_type"], target_id=d["target_id"],
                                 status=Report.Status.OPEN).exists():
            raise ValidationError({"detail": "Ya reportaste este contenido; lo estamos revisando."})
        serializer.save(reporter=self.request.user)


class AdminReportViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = AdminReportSerializer
    permission_classes = [IsAdmin]
    filterset_fields = ["status", "target_type", "reason"]
    queryset = Report.objects.select_related("reporter")

    @action(detail=True, methods=["post"])
    def hide(self, request, pk=None):
        return Response(self.get_serializer(services.resolve(self.get_object(), actor=request.user, hide=True,
                                                             request=request)).data)

    @action(detail=True, methods=["post"])
    def dismiss(self, request, pk=None):
        return Response(self.get_serializer(services.resolve(self.get_object(), actor=request.user, hide=False,
                                                             request=request)).data)

    @action(detail=False, methods=["post"])
    def restore(self, request):
        services.restore(request.data.get("target_type"), int(request.data.get("target_id", 0)), actor=request.user,
                         request=request)
        return Response(status=status.HTTP_204_NO_CONTENT)
