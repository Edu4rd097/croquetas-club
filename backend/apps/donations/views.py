from django.conf import settings
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.animals.models import Animal
from apps.core.permissions import WriteScopedThrottleMixin

from . import services
from .models import Donation, Subscription
from .serializers import CheckoutSerializer, DonationCreateSerializer, DonationSerializer, SubscriptionSerializer


class DonationViewSet(WriteScopedThrottleMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = DonationSerializer
    permission_classes = [IsAuthenticated]
    throttle_scope = "donations"

    def get_queryset(self):
        return Donation.objects.filter(donor=self.request.user).select_related("animal", "payment")

    @extend_schema(
        request=DonationCreateSerializer, responses={201: CheckoutSerializer},
        parameters=[OpenApiParameter("Idempotency-Key", str, OpenApiParameter.HEADER, required=True)],
    )
    def create(self, request):
        s = DonationCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        slug = s.validated_data.get("animal")
        animal = get_object_or_404(Animal, slug=slug) if slug else None
        payment = services.start_donation(
            user=request.user, amount=s.validated_data["amount"], animal=animal,
            interval=s.validated_data.get("interval"), idempotency_key=request.headers.get("Idempotency-Key", ""),
            message=s.validated_data.get("message", ""), anonymous=s.validated_data.get("anonymous", False),
            request=request,
        )
        return Response(CheckoutSerializer(payment).data, status=status.HTTP_201_CREATED)


class DonationConfigView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        return Response({
            "currency": settings.CURRENCY,
            "suggested_amounts": [str(a) for a in settings.SUGGESTED_AMOUNTS],
            "min": str(settings.DONATION_MIN),
            "max": str(settings.DONATION_MAX),
            "provider": settings.PAYMENTS_PROVIDER,
            "sandbox": settings.PAYMENTS_PROVIDER == "simulated",
            "intervals": [{"value": v, "label": label} for v, label in Subscription.Interval.choices],
        })


class RecentDonationsView(APIView):
    """Donaciones recientes para el muro público, sin datos personales."""

    permission_classes = [AllowAny]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        qs = Donation.objects.filter(status=Donation.Status.PAID).select_related("donor__profile", "animal")
        data = []
        for d in qs.order_by("-paid_at")[:12]:
            profile = getattr(d.donor, "profile", None)
            public = not d.anonymous and profile is not None and profile.public_supporter
            name = d.donor.display_name.split(" ")[0] if public else "Alguien"
            data.append({"id": d.pk, "name": name, "amount": str(d.amount), "target": d.target_label,
                         "animal_slug": d.animal.slug if d.animal_id else None, "paid_at": d.paid_at,
                         "is_demo": d.is_demo})
        return Response(data)


class SubscriptionViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = SubscriptionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Subscription.objects.filter(user=self.request.user).select_related("animal")

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        sub = services.cancel_subscription(self.get_object(), user=request.user, request=request)
        return Response(self.get_serializer(sub).data)
