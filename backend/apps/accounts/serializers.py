from django.contrib.auth import password_validation
from django.utils import timezone
from rest_framework import serializers

from apps.core.validators import validate_image

from .models import Role, User, UserProfile, Verification


class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = [
            "bio", "avatar", "city", "notify_posts", "notify_food_logs", "notify_donations",
            "notify_comments", "public_supporter",
        ]

    def validate_avatar(self, value):
        if value:
            validate_image(value)
        return value


class VerificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Verification
        fields = [
            "id", "full_name", "phone", "city", "area_description", "motivation", "animals_estimate",
            "status", "review_notes", "created_at", "reviewed_at",
        ]
        read_only_fields = ["id", "status", "review_notes", "created_at", "reviewed_at"]

    def validate_phone(self, value):
        digits = "".join(ch for ch in value if ch.isdigit())
        if not 10 <= len(digits) <= 13:
            raise serializers.ValidationError("Teléfono inválido.")
        return value


class MeSerializer(serializers.ModelSerializer):
    profile = ProfileSerializer(read_only=True)
    feeder_application = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "email", "display_name", "role", "feeder_verified", "is_demo", "date_joined",
            "profile", "feeder_application",
        ]
        read_only_fields = ["id", "email", "role", "feeder_verified", "is_demo", "date_joined"]

    def get_feeder_application(self, obj):
        v = obj.verifications.order_by("-created_at").first()
        return VerificationSerializer(v).data if v else None


class PublicUserSerializer(serializers.ModelSerializer):
    avatar = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "display_name", "role", "feeder_verified", "avatar", "is_demo"]

    def get_avatar(self, obj):
        profile = getattr(obj, "profile", None)
        if profile and profile.avatar:
            request = self.context.get("request")
            url = profile.avatar.url
            return request.build_absolute_uri(url) if request else url
        return None


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=10, max_length=128)
    display_name = serializers.CharField(min_length=2, max_length=60)
    accept_terms = serializers.BooleanField()

    def validate_email(self, value):
        value = value.lower().strip()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Ya existe una cuenta con este correo.")
        return value

    def validate_accept_terms(self, value):
        if not value:
            raise serializers.ValidationError("Debes aceptar los términos y el aviso de privacidad.")
        return value

    def validate(self, attrs):
        password_validation.validate_password(
            attrs["password"], User(email=attrs["email"], display_name=attrs["display_name"])
        )
        return attrs

    def create(self, validated):
        user = User.objects.create_user(
            email=validated["email"],
            password=validated["password"],
            display_name=validated["display_name"],
            role=Role.SPONSOR,  # el rol nunca proviene del cliente
            accepted_terms_at=timezone.now(),
        )
        UserProfile.objects.create(user=user)
        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=10, max_length=128)

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError({"current_password": "La contraseña actual no es correcta."})
        password_validation.validate_password(attrs["new_password"], user)
        return attrs


class AdminVerificationSerializer(VerificationSerializer):
    user = PublicUserSerializer(read_only=True)
    user_email = serializers.EmailField(source="user.email", read_only=True)

    class Meta(VerificationSerializer.Meta):
        fields = VerificationSerializer.Meta.fields + ["user", "user_email"]


class AdminUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id", "email", "display_name", "role", "feeder_verified", "is_active", "is_demo", "date_joined",
            "last_login",
        ]
        read_only_fields = ["id", "email", "display_name", "is_demo", "date_joined", "last_login"]
