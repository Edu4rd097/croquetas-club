from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import TimeStamped, upload_to


class FoodLog(TimeStamped):
    class FoodType(models.TextChoices):
        KIBBLE = "KIBBLE", "Croquetas"
        WET = "WET", "Alimento húmedo"
        HOMEMADE = "HOMEMADE", "Comida casera"
        MIXED = "MIXED", "Mixto"
        WATER = "WATER", "Agua fresca"

    class Unit(models.TextChoices):
        G = "g", "gramos"
        KG = "kg", "kilogramos"
        CAN = "lata", "latas"
        PORTION = "porcion", "porciones"

    animal = models.ForeignKey("animals.Animal", on_delete=models.CASCADE, related_name="food_logs")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="food_logs")
    fed_at = models.DateTimeField(db_index=True)
    food_type = models.CharField(max_length=9, choices=FoodType.choices)
    quantity = models.DecimalField(max_digits=8, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    unit = models.CharField(max_length=7, choices=Unit.choices, default=Unit.G)
    cost = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"),
                               validators=[MinValueValidator(Decimal("0"))])
    notes = models.CharField(max_length=500, blank=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["-fed_at"]


class FoodEvidence(models.Model):
    food_log = models.ForeignKey(FoodLog, on_delete=models.CASCADE, related_name="evidence")
    file = models.FileField(upload_to=upload_to("food/evidence"))
    kind = models.CharField(max_length=5, choices=[("IMAGE", "Imagen"), ("VIDEO", "Video")])
    created_at = models.DateTimeField(auto_now_add=True)


class Expense(TimeStamped):
    class Status(models.TextChoices):
        SUBMITTED = "SUBMITTED", "En revisión"
        APPROVED = "APPROVED", "Aprobado"
        REJECTED = "REJECTED", "Rechazado"

    feeder = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="expenses")
    animal = models.ForeignKey("animals.Animal", on_delete=models.PROTECT, related_name="expenses")
    food_log = models.OneToOneField(FoodLog, null=True, blank=True, on_delete=models.SET_NULL, related_name="expense")
    amount = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("1"))])
    description = models.CharField(max_length=300)
    vendor = models.CharField(max_length=120, blank=True)
    purchased_on = models.DateField()
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.SUBMITTED, db_index=True)
    review_notes = models.CharField(max_length=300, blank=True)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                    related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["-purchased_on", "-created_at"]


class Receipt(models.Model):
    expense = models.ForeignKey(Expense, on_delete=models.CASCADE, related_name="receipts")
    file = models.FileField(upload_to=upload_to("food/receipts"))
    created_at = models.DateTimeField(auto_now_add=True)
