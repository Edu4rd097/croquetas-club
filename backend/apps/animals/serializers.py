from decimal import Decimal

from rest_framework import serializers

from apps.accounts.serializers import PublicUserSerializer
from apps.core.validators import validate_image

from .models import Animal, AnimalPhoto


def _abs(request, file):
    if not file:
        return None
    return request.build_absolute_uri(file.url) if request else file.url


class AnimalPhotoSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = AnimalPhoto
        fields = ["id", "image", "caption", "order"]

    def get_image(self, obj):
        return _abs(self.context.get("request"), obj.image)


class AnimalPhotoUploadSerializer(serializers.ModelSerializer):
    class Meta:
        model = AnimalPhoto
        fields = ["id", "image", "caption", "order"]

    def validate_image(self, value):
        return validate_image(value)


class AnimalCardSerializer(serializers.ModelSerializer):
    """Versión compacta para el explorador y el mapa."""

    cover = serializers.SerializerMethodField()
    total_raised = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    raised_this_month = serializers.SerializerMethodField()
    followers_count = serializers.IntegerField(read_only=True)
    sponsors_count = serializers.IntegerField(read_only=True)
    progress = serializers.SerializerMethodField()
    species_label = serializers.CharField(source="get_species_display", read_only=True)
    is_following = serializers.SerializerMethodField()

    class Meta:
        model = Animal
        fields = [
            "id", "slug", "name", "species", "species_label", "sex", "approx_age", "short_story", "city", "area",
            "approx_lat", "approx_lng", "cover", "monthly_goal", "total_raised", "raised_this_month", "progress",
            "followers_count", "sponsors_count", "status", "featured", "is_demo", "is_following",
        ]

    def get_cover(self, obj):
        return _abs(self.context.get("request"), obj.cover)

    def get_raised_this_month(self, obj):
        value = getattr(obj, "month_raised", None)
        return f"{(value or Decimal('0')):.2f}"

    def get_progress(self, obj):
        month = getattr(obj, "month_raised", None) or Decimal("0")
        if not obj.monthly_goal:
            return 0
        return min(100, int(month * 100 / obj.monthly_goal))

    def get_is_following(self, obj):
        return bool(getattr(obj, "is_following", False))


class AnimalDetailSerializer(AnimalCardSerializer):
    feeder = PublicUserSerializer(read_only=True)
    photos = AnimalPhotoSerializer(many=True, read_only=True)
    sex_label = serializers.CharField(source="get_sex_display", read_only=True)
    can_manage = serializers.SerializerMethodField()
    top_sponsors = serializers.SerializerMethodField()

    class Meta(AnimalCardSerializer.Meta):
        fields = AnimalCardSerializer.Meta.fields + [
            "sex_label", "personality", "story", "daily_ration", "feeder", "photos", "can_manage", "top_sponsors",
            "created_at",
        ]

    def get_can_manage(self, obj):
        request = self.context.get("request")
        return obj.can_manage(request.user) if request else False

    def get_top_sponsors(self, obj):
        from django.db.models import Sum

        from apps.donations.models import Donation

        rows = (
            Donation.objects.filter(animal=obj, status=Donation.Status.PAID, anonymous=False,
                                    donor__profile__public_supporter=True)
            .values("donor__id", "donor__display_name")
            .annotate(total=Sum("amount"))
            .order_by("-total")[:6]
        )
        return [{"id": r["donor__id"], "display_name": r["donor__display_name"]} for r in rows]


class AnimalWriteSerializer(serializers.ModelSerializer):
    lat = serializers.DecimalField(max_digits=9, decimal_places=6, write_only=True, required=False,
                                   min_value=Decimal("14"), max_value=Decimal("33"))
    lng = serializers.DecimalField(max_digits=9, decimal_places=6, write_only=True, required=False,
                                   min_value=Decimal("-118.5"), max_value=Decimal("-86"))

    class Meta:
        model = Animal
        fields = [
            "id", "slug", "name", "species", "sex", "approx_age", "personality", "short_story", "story", "city",
            "area", "cover", "monthly_goal", "daily_ration", "status", "lat", "lng",
        ]
        read_only_fields = ["id", "slug"]

    def validate_cover(self, value):
        return validate_image(value) if value else value

    def validate_status(self, value):
        request = self.context["request"]
        if value == Animal.Status.HIDDEN and not request.user.is_platform_admin:
            raise serializers.ValidationError("Solo administración puede ocultar perfiles.")
        if self.instance and self.instance.status == Animal.Status.HIDDEN and not request.user.is_platform_admin:
            raise serializers.ValidationError("Este perfil está oculto por moderación.")
        return value

    def validate_monthly_goal(self, value):
        if value > Decimal("5000"):
            raise serializers.ValidationError("La meta mensual de alimentación no puede superar $5,000.")
        return value
