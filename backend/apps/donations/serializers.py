from rest_framework import serializers

from .models import Donation, Subscription


class DonationCreateSerializer(serializers.Serializer):
    animal = serializers.SlugField(required=False, allow_null=True, allow_blank=True)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2)
    interval = serializers.ChoiceField(choices=Subscription.Interval.choices, required=False, allow_null=True)
    message = serializers.CharField(required=False, allow_blank=True, max_length=200)
    anonymous = serializers.BooleanField(required=False, default=False)


class CheckoutSerializer(serializers.Serializer):
    payment_id = serializers.IntegerField(source="pk")
    status = serializers.CharField()
    checkout_url = serializers.CharField()
    provider = serializers.CharField()
    amount = serializers.DecimalField(max_digits=10, decimal_places=2)


class DonationSerializer(serializers.ModelSerializer):
    animal_slug = serializers.CharField(source="animal.slug", default=None, read_only=True)
    animal_name = serializers.CharField(source="animal.name", default=None, read_only=True)
    target_label = serializers.CharField(read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    payment_id = serializers.IntegerField(source="payment.pk", default=None, read_only=True)
    provider = serializers.CharField(source="payment.provider", default=None, read_only=True)

    class Meta:
        model = Donation
        fields = ["id", "animal_slug", "animal_name", "target_label", "amount", "currency", "kind", "kind_label",
                  "status", "status_label", "message", "anonymous", "paid_at", "created_at", "payment_id",
                  "provider", "is_demo"]


class SubscriptionSerializer(serializers.ModelSerializer):
    animal_slug = serializers.CharField(source="animal.slug", default=None, read_only=True)
    animal_name = serializers.CharField(source="animal.name", default=None, read_only=True)
    interval_label = serializers.CharField(source="get_interval_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Subscription
        fields = ["id", "animal_slug", "animal_name", "amount", "interval", "interval_label", "status",
                  "status_label", "current_period_end", "cancelled_at", "created_at", "is_demo"]
