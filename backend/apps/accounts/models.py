from django.conf import settings
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models

from apps.core.models import TimeStamped, upload_to


class Role(models.TextChoices):
    SPONSOR = "SPONSOR", "Patrocinador"
    FEEDER = "FEEDER", "Alimentador"
    ADMIN = "ADMIN", "Administrador"


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create(self, email, password, **extra):
        if not email:
            raise ValueError("El correo es obligatorio.")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, username=email, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("role", Role.SPONSOR)
        return self._create(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        extra.update(is_staff=True, is_superuser=True, role=Role.ADMIN)
        return self._create(email, password, **extra)


class User(AbstractUser):
    email = models.EmailField("correo", unique=True)
    display_name = models.CharField(max_length=60)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.SPONSOR, db_index=True)
    feeder_verified = models.BooleanField(default=False)
    is_demo = models.BooleanField(default=False)
    accepted_terms_at = models.DateTimeField(null=True, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["display_name"]
    objects = UserManager()

    @property
    def is_platform_admin(self) -> bool:
        return self.role == Role.ADMIN

    @property
    def is_verified_feeder(self) -> bool:
        return self.role == Role.FEEDER and self.feeder_verified

    def __str__(self):
        return self.display_name or self.email


class UserProfile(TimeStamped):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    bio = models.CharField(max_length=280, blank=True)
    avatar = models.ImageField(upload_to=upload_to("avatars"), blank=True)
    city = models.CharField(max_length=80, blank=True)
    notify_posts = models.BooleanField(default=True)
    notify_food_logs = models.BooleanField(default=True)
    notify_donations = models.BooleanField(default=True)
    notify_comments = models.BooleanField(default=True)
    public_supporter = models.BooleanField(
        default=True, help_text="Mostrar mi nombre como patrocinador en perfiles de animales."
    )


class Verification(TimeStamped):
    """Solicitud para convertirse en alimentador verificado."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pendiente"
        APPROVED = "APPROVED", "Aprobada"
        REJECTED = "REJECTED", "Rechazada"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="verifications")
    full_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    city = models.CharField(max_length=80)
    area_description = models.CharField(max_length=200, help_text="Zona general donde alimenta.")
    motivation = models.TextField(max_length=1500)
    animals_estimate = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    review_notes = models.CharField(max_length=500, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user"], condition=models.Q(status="PENDING"), name="one_pending_verification_per_user"
            )
        ]
