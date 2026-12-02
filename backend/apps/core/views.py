"""Salud, estadísticas públicas y dashboards por rol."""

from datetime import timedelta
from decimal import Decimal

from django.db import connection
from django.db.models import Count, Q, Sum
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Role, User, Verification
from apps.animals.models import Animal, AnimalFollower
from apps.animals.selectors import public_animals
from apps.animals.serializers import AnimalCardSerializer
from apps.core.permissions import IsAdmin, IsVerifiedFeeder
from apps.donations.models import Donation, Subscription
from apps.donations.serializers import DonationSerializer, SubscriptionSerializer
from apps.food_logs.models import Expense, FoodLog
from apps.food_logs.serializers import ExpenseSerializer, FoodLogSerializer
from apps.gamification.models import Badge, UserBadge
from apps.gamification.services import ensure_badges
from apps.moderation.models import Report
from apps.payments.models import Payment
from apps.transparency import ledger
from apps.transparency.models import Account
from apps.transparency.views import monthly_series

ZERO = Decimal("0")


def _m(v):
    return f"{(v or ZERO):.2f}"


class HealthView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        with connection.cursor() as c:
            c.execute("SELECT 1")
        return Response({"status": "ok", "time": timezone.now()})


class PublicStatsView(APIView):
    """Cifras reales para la landing (incluyen datos demo si existen, y lo indican)."""

    permission_classes = [AllowAny]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        s = ledger.summary()
        return Response({
            "animals": Animal.objects.filter(status=Animal.Status.ACTIVE).count(),
            "dogs": Animal.objects.filter(status=Animal.Status.ACTIVE, species="DOG").count(),
            "cats": Animal.objects.filter(status=Animal.Status.ACTIVE, species="CAT").count(),
            "sponsors": Donation.objects.filter(status=Donation.Status.PAID).values("donor").distinct().count(),
            "feeders": User.objects.filter(role=Role.FEEDER, feeder_verified=True, is_active=True).count(),
            "feedings": FoodLog.objects.count(),
            "raised": _m(s["raised"]),
            "documented_expenses": _m(s["documented_expenses"]),
            "cities": Animal.objects.filter(status=Animal.Status.ACTIVE).values("city").distinct().count(),
            "includes_demo_data": Animal.objects.filter(is_demo=True).exists(),
        })


class SponsorDashboardView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        user = request.user
        ensure_badges()
        paid = Donation.objects.filter(donor=user, status=Donation.Status.PAID)
        agg = paid.aggregate(total=Sum("amount"), count=Count("id"))
        supported_ids = paid.exclude(animal=None).values_list("animal_id", flat=True).distinct()
        following_ids = AnimalFollower.objects.filter(user=user).values_list("animal_id", flat=True)
        animals = public_animals(user).filter(Q(pk__in=supported_ids) | Q(pk__in=following_ids))
        earned = {ub.badge_id: ub.awarded_at for ub in UserBadge.objects.filter(user=user)}
        month_start = timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        feedings = FoodLog.objects.filter(animal_id__in=list(supported_ids) + list(following_ids),
                                          fed_at__gte=month_start).count()
        return Response({
            "total_donated": _m(agg["total"]),
            "donations_count": agg["count"],
            "animals_supported": len(set(supported_ids)),
            "general_fund_donated": _m(paid.filter(animal=None).aggregate(t=Sum("amount"))["t"]),
            "feedings_this_month_of_my_animals": feedings,
            "animals": AnimalCardSerializer(animals[:24], many=True, context={"request": request}).data,
            "subscriptions": SubscriptionSerializer(
                Subscription.objects.filter(user=user).exclude(status=Subscription.Status.PENDING)
                .select_related("animal"), many=True).data,
            "recent_donations": DonationSerializer(
                Donation.objects.filter(donor=user).select_related("animal", "payment")[:10], many=True).data,
            "badges": [
                {"code": b.code, "name": b.name, "description": b.description, "icon": b.icon,
                 "earned": b.pk in earned, "awarded_at": earned.get(b.pk)}
                for b in Badge.objects.all()
            ],
        })


class FeederDashboardView(APIView):
    permission_classes = [IsVerifiedFeeder]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        user = request.user
        animals = Animal.objects.filter(feeder=user).exclude(status=Animal.Status.ARCHIVED).order_by("name")
        rows = []
        for a in animals:
            s = ledger.summary(a)
            rows.append({
                "slug": a.slug, "name": a.name, "species": a.species, "status": a.status,
                "monthly_goal": _m(a.monthly_goal), "raised": _m(s["allocated"]),
                "raised_this_month": _m(ledger.raised_this_month(a)),
                "available_on_platform": _m(s["platform_balance"]), "disbursed": _m(s["disbursed"]),
                "documented": _m(s["documented_expenses"]),
                "pending_receipts": _m(ledger.balance(Account.FEEDER, animal=a, feeder=user)),
                "followers": a.followers.count(),
                "last_fed_at": a.food_logs.order_by("-fed_at").values_list("fed_at", flat=True).first(),
                "cover": request.build_absolute_uri(a.cover.url) if a.cover else None,
            })
        logs = FoodLog.objects.filter(animal__feeder=user).select_related("animal", "author", "expense") \
            .prefetch_related("evidence")[:10]
        expenses = Expense.objects.filter(feeder=user).select_related("animal").prefetch_related("receipts")[:15]
        return Response({
            "animals": rows,
            "totals": {
                "disbursed": _m(sum((Decimal(r["disbursed"]) for r in rows), ZERO)),
                "pending_receipts": _m(ledger.balance(Account.FEEDER, feeder=user)),
                "documented": _m(sum((Decimal(r["documented"]) for r in rows), ZERO)),
                "feedings_this_month": FoodLog.objects.filter(
                    animal__feeder=user,
                    fed_at__gte=timezone.localtime().replace(day=1, hour=0, minute=0, second=0)).count(),
            },
            "recent_food_logs": FoodLogSerializer(logs, many=True, context={"request": request}).data,
            "expenses": ExpenseSerializer(expenses, many=True, context={"request": request}).data,
        })


class AdminDashboardView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        s = ledger.summary()
        return Response({
            "finance": {k: (_m(v) if v is not None else None) for k, v in s.items()},
            "series": monthly_series(),
            "users": dict(User.objects.values_list("role").annotate(c=Count("id")).values_list("role", "c")),
            "animals": dict(Animal.objects.values_list("status").annotate(c=Count("id")).values_list("status", "c")),
            "payments": dict(Payment.objects.values_list("status").annotate(c=Count("id")).values_list("status", "c")),
            "pending": {
                "verifications": Verification.objects.filter(status=Verification.Status.PENDING).count(),
                "reports": Report.objects.filter(status=Report.Status.OPEN).count(),
                "expenses": Expense.objects.filter(status=Expense.Status.SUBMITTED).count(),
                "stale_payments": Payment.objects.filter(
                    status=Payment.Status.PENDING,
                    created_at__lt=timezone.now() - timedelta(hours=1)).count(),
            },
            "active_subscriptions": Subscription.objects.filter(status=Subscription.Status.ACTIVE).count(),
            "animals_funds": [
                {"slug": a.slug, "name": a.name, "feeder": a.feeder.display_name,
                 "available": _m(ledger.balance(Account.ANIMAL, animal=a)),
                 "pending_receipts": _m(ledger.balance(Account.FEEDER, animal=a))}
                for a in Animal.objects.exclude(status=Animal.Status.ARCHIVED).select_related("feeder").order_by("name")
            ],
        })
