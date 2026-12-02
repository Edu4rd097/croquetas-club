from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, F, Q, Sum
from django.db.models.functions import TruncMonth
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.animals.models import Animal
from apps.audit.services import audit
from apps.core.permissions import IsAdmin
from apps.food_logs.models import Expense, FoodLog
from apps.food_logs.serializers import ExpenseSerializer

from . import ledger
from .models import Account, AnimalAllocation, Disbursement, EntryType, FinancialLedgerEntry


def _money(d: dict) -> dict:
    return {k: (f"{v:.2f}" if isinstance(v, Decimal) else v) for k, v in d.items()}


class MovementSerializer(serializers.ModelSerializer):
    """Un movimiento público = el lado crédito de cada transacción (sin datos personales del donante)."""

    type_label = serializers.CharField(source="get_entry_type_display")
    account_label = serializers.CharField(source="get_account_display")
    animal_name = serializers.CharField(source="animal.name", default=None)
    animal_slug = serializers.CharField(source="animal.slug", default=None)

    class Meta:
        model = FinancialLedgerEntry
        fields = ["id", "transaction_id", "entry_type", "type_label", "account", "account_label", "amount",
                  "animal_name", "animal_slug", "memo", "created_at", "is_demo"]


def public_movements(animal=None):
    qs = FinancialLedgerEntry.objects.filter(direction="CREDIT").select_related("animal")
    if animal is not None:
        qs = qs.filter(animal=animal)
    return qs


def monthly_series(animal=None, months=6):
    since = timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    for _ in range(months - 1):  # retrocede mes a mes para que el mes actual siempre sea el último
        since = (since - timedelta(days=1)).replace(day=1)
    qs = FinancialLedgerEntry.objects.filter(direction="CREDIT", created_at__gte=since)
    if animal is not None:
        qs = qs.filter(animal=animal)
    rows = (
        qs.annotate(month=TruncMonth("created_at"))
        .values("month")
        .annotate(
            raised=Sum("amount", filter=Q(entry_type=EntryType.DONATION)),
            disbursed=Sum("amount", filter=Q(entry_type=EntryType.DISBURSEMENT)),
            spent=Sum("amount", filter=Q(entry_type=EntryType.EXPENSE)),
        )
        .order_by("month")
    )
    by_month = {r["month"].strftime("%Y-%m"): r for r in rows}
    out = []
    cursor = since.date()
    for _ in range(months):
        key = cursor.strftime("%Y-%m")
        r = by_month.get(key, {})
        out.append({"month": key, "raised": f"{r.get('raised') or 0:.2f}",
                    "disbursed": f"{r.get('disbursed') or 0:.2f}", "spent": f"{r.get('spent') or 0:.2f}"})
        cursor = (cursor.replace(day=28) + timedelta(days=4)).replace(day=1)
    return out


class TransparencyView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        month_start = timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        data = _money(ledger.summary())
        data.update({
            "series": monthly_series(),
            "animals_active": Animal.objects.filter(status=Animal.Status.ACTIVE).count(),
            "feedings_this_month": FoodLog.objects.filter(fed_at__gte=month_start).count(),
            "feedings_total": FoodLog.objects.count(),
            "approved_receipts": Expense.objects.filter(status=Expense.Status.APPROVED).count(),
            "pending_receipts_count": Expense.objects.filter(status=Expense.Status.SUBMITTED).count(),
            "includes_demo_data": FinancialLedgerEntry.objects.filter(is_demo=True).exists(),
        })
        return Response(data)


class MovementViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    permission_classes = [AllowAny]
    serializer_class = MovementSerializer
    filterset_fields = ["entry_type"]

    def get_queryset(self):
        qs = public_movements()
        slug = self.request.query_params.get("animal")
        if slug:
            qs = qs.filter(animal__slug=slug)
        return qs


class AnimalTransparencyView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, slug):
        animal = get_object_or_404(Animal, slug=slug, status=Animal.Status.ACTIVE)
        expenses = Expense.objects.filter(animal=animal, status=Expense.Status.APPROVED).prefetch_related(
            "receipts")[:20]
        return Response({
            **_money(ledger.summary(animal)),
            "monthly_goal": f"{animal.monthly_goal:.2f}",
            "raised_this_month": f"{ledger.raised_this_month(animal):.2f}",
            "series": monthly_series(animal),
            "movements": MovementSerializer(public_movements(animal)[:30], many=True).data,
            "evidence": ExpenseSerializer(expenses, many=True, context={"request": request}).data,
        })


class EvidenceViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Gastos aprobados con sus comprobantes, públicos."""

    permission_classes = [AllowAny]
    serializer_class = ExpenseSerializer

    def get_queryset(self):
        return Expense.objects.filter(status=Expense.Status.APPROVED).select_related("animal", "feeder") \
            .prefetch_related("receipts")


# --------------------------------------------------------------------------- administración

class AllocationSerializer(serializers.ModelSerializer):
    animal = serializers.SlugRelatedField(slug_field="slug", queryset=Animal.objects.filter(
        status=Animal.Status.ACTIVE))
    animal_name = serializers.CharField(source="animal.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.display_name", read_only=True)

    class Meta:
        model = AnimalAllocation
        fields = ["id", "animal", "animal_name", "amount", "memo", "created_by_name", "created_at", "is_demo"]
        read_only_fields = ["id", "created_at", "is_demo"]


class DisbursementSerializer(serializers.ModelSerializer):
    animal = serializers.SlugRelatedField(slug_field="slug", queryset=Animal.objects.exclude(
        status=Animal.Status.ARCHIVED))
    animal_name = serializers.CharField(source="animal.name", read_only=True)
    feeder_name = serializers.CharField(source="feeder.display_name", read_only=True)

    class Meta:
        model = Disbursement
        fields = ["id", "animal", "animal_name", "feeder_name", "amount", "method", "reference", "memo",
                  "created_at", "is_demo"]
        read_only_fields = ["id", "feeder_name", "created_at", "is_demo"]


class AllocationViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdmin]
    serializer_class = AllocationSerializer
    queryset = AnimalAllocation.objects.select_related("animal", "created_by")

    def create(self, request):
        s = self.get_serializer(data=request.data)
        s.is_valid(raise_exception=True)
        a = ledger.allocate(animal=s.validated_data["animal"], amount=s.validated_data["amount"], actor=request.user,
                            memo=s.validated_data.get("memo", ""))
        audit("ledger.allocation", actor=request.user, obj=a, request=request, amount=a.amount, animal=a.animal_id)
        return Response(self.get_serializer(a).data, status=status.HTTP_201_CREATED)


class DisbursementViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdmin]
    serializer_class = DisbursementSerializer
    queryset = Disbursement.objects.select_related("animal", "feeder")

    def create(self, request):
        s = self.get_serializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = ledger.disburse(actor=request.user, **s.validated_data)
        audit("ledger.disbursement", actor=request.user, obj=d, request=request, amount=d.amount, animal=d.animal_id)
        from apps.notifications.services import notify

        notify(d.feeder, "ALERT", f"Recibiste ${d.amount} para {d.animal.name}",
               "Recuerda subir el comprobante de compra del alimento.", "/panel/alimentador")
        return Response(self.get_serializer(d).data, status=status.HTTP_201_CREATED)


class LedgerAuditView(APIView):
    """Verificación de integridad: el libro de partida doble debe sumar cero."""

    permission_classes = [IsAdmin]

    @extend_schema(responses=None)
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        totals = FinancialLedgerEntry.objects.aggregate(
            credits=Sum("amount", filter=Q(direction="CREDIT")), debits=Sum("amount", filter=Q(direction="DEBIT")),
            entries=Count("id"),
        )
        credits, debits = totals["credits"] or Decimal(0), totals["debits"] or Decimal(0)
        unbalanced = (
            FinancialLedgerEntry.objects.values("transaction_id")
            .annotate(c=Sum("amount", filter=Q(direction="CREDIT")), d=Sum("amount", filter=Q(direction="DEBIT")))
            .exclude(c=F("d"))
            .count()
        )
        return Response({
            "credits": f"{credits:.2f}", "debits": f"{debits:.2f}", "entries": totals["entries"],
            "balanced": credits == debits and unbalanced == 0, "unbalanced_transactions": unbalanced,
            "accounts": {acc: f"{ledger.balance(acc):.2f}" for acc in Account.values},
        })

