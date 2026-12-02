from django.core import signing
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory
from rest_framework.views import APIView

from . import services
from .models import Payment, Provider
from .providers import ProviderError, SimulatedProvider, get_provider


class PaymentSerializer(serializers.ModelSerializer):
    donation_id = serializers.IntegerField(source="donation.pk")
    target_label = serializers.CharField(source="donation.target_label")
    animal_slug = serializers.CharField(source="donation.animal.slug", default=None)
    interval = serializers.CharField(source="donation.subscription.interval", default=None)
    status_label = serializers.CharField(source="get_status_display")

    class Meta:
        model = Payment
        fields = ["id", "donation_id", "target_label", "animal_slug", "interval", "provider", "status",
                  "status_label", "status_detail", "amount", "currency", "checkout_url", "created_at", "is_demo"]


class PaymentDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=PaymentSerializer)
    def get(self, request, pk):
        payment = get_object_or_404(Payment.objects.select_related("donation__animal", "donation__subscription"),
                                    pk=pk, user=request.user)  # sin IDOR: solo pagos propios
        return Response(PaymentSerializer(payment).data)


class WebhookView(APIView):
    """Receptor de webhooks. Sin autenticación de usuario; la autenticidad la da la firma."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "webhooks"

    @extend_schema(request=None, responses={200: None})
    def post(self, request, provider):
        if provider not in Provider.values:
            raise NotFound()
        try:
            code, result = services.handle_webhook(provider, request)
        except ProviderError:
            return Response({"detail": "Pasarela no disponible."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({"result": result}, status=code)


class SandboxCompleteView(APIView):
    """Pantalla de pago del sandbox. El resultado se entrega como webhook firmado, por el mismo camino
    que usaría una pasarela real. Solo funciona si SIMULATED_PAYMENTS_ENABLED."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "donations"

    @extend_schema(request=None, responses=PaymentSerializer)
    def post(self, request, pk):
        try:
            provider = get_provider(Provider.SIMULATED)
        except ProviderError as exc:
            raise NotFound() from exc
        payment = get_object_or_404(Payment, pk=pk, user=request.user, provider=Provider.SIMULATED)
        try:
            data = signing.loads(request.data.get("t", ""), salt="sandbox-checkout", max_age=60 * 60 * 24 * 3)
        except signing.BadSignature as exc:
            raise PermissionDenied("Enlace de pago inválido o vencido.") from exc
        if data.get("p") != payment.pk:
            raise PermissionDenied("Enlace de pago inválido.")
        outcome = request.data.get("outcome")
        if outcome not in ("approve", "reject"):
            raise ValidationError({"outcome": "Usa approve o reject."})
        if payment.status == Payment.Status.PENDING:
            assert isinstance(provider, SimulatedProvider)
            body, signature = provider.build_event(payment, outcome)
            hook = APIRequestFactory().post("/api/v1/payments/webhooks/simulated/", body,
                                            content_type="application/json", HTTP_X_SANDBOX_SIGNATURE=signature)
            services.handle_webhook(Provider.SIMULATED, APIView().initialize_request(hook))
            payment.refresh_from_db()
        return Response(PaymentSerializer(payment).data)
