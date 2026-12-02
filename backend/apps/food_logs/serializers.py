from rest_framework import serializers

from apps.accounts.serializers import PublicUserSerializer

from .models import Expense, FoodEvidence, FoodLog, Receipt


def _abs(request, f):
    return request.build_absolute_uri(f.url) if request else f.url


class FoodEvidenceSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = FoodEvidence
        fields = ["id", "kind", "url"]

    def get_url(self, obj):
        return _abs(self.context.get("request"), obj.file)


class FoodLogSerializer(serializers.ModelSerializer):
    author = PublicUserSerializer(read_only=True)
    evidence = FoodEvidenceSerializer(many=True, read_only=True)
    animal_slug = serializers.CharField(source="animal.slug", read_only=True)
    animal_name = serializers.CharField(source="animal.name", read_only=True)
    food_type_label = serializers.CharField(source="get_food_type_display", read_only=True)
    expense_status = serializers.SerializerMethodField()

    class Meta:
        model = FoodLog
        fields = ["id", "animal_slug", "animal_name", "author", "fed_at", "food_type", "food_type_label",
                  "quantity", "unit", "cost", "notes", "evidence", "expense_status", "is_demo", "created_at"]

    def get_expense_status(self, obj):
        exp = getattr(obj, "expense", None)
        return exp.status if exp else None


class FoodLogCreateSerializer(serializers.ModelSerializer):
    animal = serializers.SlugField()
    files = serializers.ListField(child=serializers.FileField(), required=False, max_length=4)
    receipt = serializers.FileField(required=False)
    vendor = serializers.CharField(required=False, allow_blank=True, max_length=120)

    class Meta:
        model = FoodLog
        fields = ["animal", "fed_at", "food_type", "quantity", "unit", "cost", "notes", "files", "receipt", "vendor"]


class ReceiptSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = Receipt
        fields = ["id", "url"]

    def get_url(self, obj):
        return _abs(self.context.get("request"), obj.file)


class ExpenseSerializer(serializers.ModelSerializer):
    receipts = ReceiptSerializer(many=True, read_only=True)
    animal_slug = serializers.CharField(source="animal.slug", read_only=True)
    animal_name = serializers.CharField(source="animal.name", read_only=True)
    feeder_name = serializers.CharField(source="feeder.display_name", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Expense
        fields = ["id", "animal_slug", "animal_name", "feeder_name", "food_log", "amount", "description", "vendor",
                  "purchased_on", "status", "status_label", "review_notes", "receipts", "is_demo", "created_at"]
        read_only_fields = fields
