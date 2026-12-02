from datetime import timedelta
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from apps.animals.models import Animal, AnimalFollower
from apps.audit.services import audit
from apps.core.permissions import IsAdmin, IsVerifiedFeeder, WriteScopedThrottleMixin
from apps.core.validators import detect_media_kind, validate_receipt
from apps.notifications.services import notify, notify_many
from apps.transparency import ledger

from .models import Expense, FoodEvidence, FoodLog, Receipt
from .serializers import ExpenseSerializer, FoodLogCreateSerializer, FoodLogSerializer


def _drf(exc: DjangoValidationError, field: str):
    return ValidationError({field: exc.messages})


class FoodLogViewSet(WriteScopedThrottleMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                     viewsets.GenericViewSet):
    """Diario de alimentación. Público para lectura; solo el alimentador del animal registra."""

    serializer_class = FoodLogSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    throttle_scope = "uploads"

    def get_queryset(self):
        qs = FoodLog.objects.filter(animal__status=Animal.Status.ACTIVE).select_related(
            "animal", "author", "author__profile", "expense").prefetch_related("evidence")
        animal = self.request.query_params.get("animal")
        if animal:
            qs = qs.filter(animal__slug=animal)
        return qs

    @extend_schema(parameters=[OpenApiParameter("animal", str)])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(request=FoodLogCreateSerializer, responses={201: FoodLogSerializer})
    def create(self, request, *args, **kwargs):
        s = FoodLogCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = dict(s.validated_data)
        animal = get_object_or_404(Animal, slug=data.pop("animal"))
        if not animal.can_manage(request.user):
            raise PermissionDenied("Solo el alimentador responsable documenta a este animal.")
        if data["fed_at"] > timezone.now() + timedelta(minutes=5):
            raise ValidationError({"fed_at": "La fecha no puede estar en el futuro."})
        files = data.pop("files", []) or []
        receipt = data.pop("receipt", None)
        vendor = data.pop("vendor", "")
        kinds = []
        for f in files:
            try:
                kinds.append(detect_media_kind(f))
            except DjangoValidationError as exc:
                raise _drf(exc, "files") from exc
        if receipt is not None:
            try:
                validate_receipt(receipt)
            except DjangoValidationError as exc:
                raise _drf(exc, "receipt") from exc
            if not data.get("cost"):
                raise ValidationError({"cost": "Indica el costo si adjuntas un comprobante."})

        with transaction.atomic():
            log = FoodLog.objects.create(animal=animal, author=request.user, **data)
            for f, kind in zip(files, kinds, strict=False):
                FoodEvidence.objects.create(food_log=log, file=f, kind=kind)
            if receipt is not None:
                expense = Expense.objects.create(
                    feeder=animal.feeder, animal=animal, food_log=log, amount=log.cost,
                    description=f"{log.get_food_type_display()} · {log.quantity} {log.unit}", vendor=vendor,
                    purchased_on=timezone.localtime(log.fed_at).date(),
                )
                Receipt.objects.create(expense=expense, file=receipt)
            notify_many(AnimalFollower.objects.filter(animal=animal).values_list("user_id", flat=True), "FOOD_LOG",
                        f"{animal.name} ya comió 🐾", f"{log.get_food_type_display()} · {log.quantity} {log.unit}",
                        f"/animales/{animal.slug}?tab=diario")
        audit("food_log.created", actor=request.user, obj=log, request=request)
        log = self.get_queryset().get(pk=log.pk)
        return Response(FoodLogSerializer(log, context={"request": request}).data, status=status.HTTP_201_CREATED)


class ExpenseViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Gastos con comprobante. El alimentador ve los suyos; administración los revisa."""

    serializer_class = ExpenseSerializer
    permission_classes = [IsVerifiedFeeder]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_fields = ["status"]

    def get_queryset(self):
        qs = Expense.objects.select_related("animal", "feeder").prefetch_related("receipts")
        if self.request.user.is_platform_admin:
            return qs
        return qs.filter(feeder=self.request.user)

    def create(self, request):
        animal = get_object_or_404(Animal, slug=request.data.get("animal"))
        if not animal.can_manage(request.user):
            raise PermissionDenied("No administras este animal.")
        files = request.FILES.getlist("receipts")
        if not files:
            raise ValidationError({"receipts": "Adjunta al menos un comprobante."})
        for f in files:
            try:
                validate_receipt(f)
            except DjangoValidationError as exc:
                raise _drf(exc, "receipts") from exc
        try:
            amount = Decimal(str(request.data.get("amount")))
        except InvalidOperation as exc:
            raise ValidationError({"amount": "Monto inválido."}) from exc
        if amount <= 0 or amount > Decimal("20000"):
            raise ValidationError({"amount": "Monto fuera de rango."})
        with transaction.atomic():
            expense = Expense.objects.create(
                feeder=animal.feeder, animal=animal, amount=amount.quantize(Decimal("0.01")),
                description=(request.data.get("description") or "Compra de alimento")[:300],
                vendor=(request.data.get("vendor") or "")[:120],
                purchased_on=request.data.get("purchased_on") or timezone.localdate(),
            )
            for f in files[:4]:
                Receipt.objects.create(expense=expense, file=f)
        audit("expense.submitted", actor=request.user, obj=expense, request=request, amount=expense.amount)
        return Response(self.get_serializer(expense).data, status=status.HTTP_201_CREATED)

    def _review(self, request, approve: bool):
        if not request.user.is_platform_admin:
            raise PermissionDenied("Solo administración revisa gastos.")
        with transaction.atomic():
            expense = Expense.objects.select_for_update().get(pk=self.get_object().pk)
            if expense.status != Expense.Status.SUBMITTED:
                raise ValidationError({"detail": "Este gasto ya fue revisado."})
            if approve:
                ledger.record_expense(expense, actor=request.user)
            expense.status = Expense.Status.APPROVED if approve else Expense.Status.REJECTED
            expense.review_notes = (request.data.get("notes") or "")[:300]
            expense.reviewed_by = request.user
            expense.reviewed_at = timezone.now()
            expense.save()
        notify(expense.feeder, "ALERT", f"Gasto {'aprobado' if approve else 'rechazado'}: ${expense.amount}",
               expense.review_notes or expense.description, "/panel/alimentador")
        audit("expense.approved" if approve else "expense.rejected", actor=request.user, obj=expense,
              request=request, amount=expense.amount)
        return Response(self.get_serializer(expense).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAdmin])
    def approve(self, request, pk=None):
        return self._review(request, True)

    @action(detail=True, methods=["post"], permission_classes=[IsAdmin])
    def reject(self, request, pk=None):
        return self._review(request, False)
