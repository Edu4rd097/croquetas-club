from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.utils.text import slugify

from apps.core.models import TimeStamped, upload_to


class Animal(TimeStamped):
    class Species(models.TextChoices):
        DOG = "DOG", "Perro"
        CAT = "CAT", "Gato"

    class Sex(models.TextChoices):
        MALE = "MALE", "Macho"
        FEMALE = "FEMALE", "Hembra"
        UNKNOWN = "UNKNOWN", "Desconocido"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Activo"
        PAUSED = "PAUSED", "En pausa"
        HIDDEN = "HIDDEN", "Oculto por moderación"
        ARCHIVED = "ARCHIVED", "Archivado"

    slug = models.SlugField(max_length=80, unique=True)
    name = models.CharField(max_length=40)
    species = models.CharField(max_length=3, choices=Species.choices, db_index=True)
    sex = models.CharField(max_length=7, choices=Sex.choices, default=Sex.UNKNOWN)
    approx_age = models.CharField(max_length=40, help_text="Ej. «2 años aprox.»")
    personality = models.CharField(max_length=200, blank=True)
    short_story = models.CharField(max_length=160)
    story = models.TextField(max_length=4000)
    city = models.CharField(max_length=80, db_index=True)
    area = models.CharField(max_length=120, help_text="Colonia o zona general, nunca una dirección.")
    approx_lat = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    approx_lng = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    cover = models.ImageField(upload_to=upload_to("animals/covers"), blank=True)
    feeder = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="animals")
    monthly_goal = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("600.00"), validators=[MinValueValidator(Decimal("50"))],
        help_text="Costo mensual estimado de su alimentación.",
    )
    daily_ration = models.CharField(max_length=80, blank=True, help_text="Ej. «250 g de croquetas al día»")
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    featured = models.BooleanField(default=False)
    is_demo = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(f"{self.name}-{self.city}")[:60] or "animal"
            slug, n = base, 2
            while Animal.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug, n = f"{base}-{n}", n + 1
            self.slug = slug
        super().save(*args, **kwargs)

    def can_manage(self, user) -> bool:
        if not user or not user.is_authenticated:
            return False
        return user.is_platform_admin or (user.is_verified_feeder and self.feeder_id == user.pk)

    def __str__(self):
        return self.name


class AnimalPhoto(models.Model):
    animal = models.ForeignKey(Animal, on_delete=models.CASCADE, related_name="photos")
    image = models.ImageField(upload_to=upload_to("animals/photos"))
    caption = models.CharField(max_length=140, blank=True)
    order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["order", "id"]


class AnimalFollower(models.Model):
    animal = models.ForeignKey(Animal, on_delete=models.CASCADE, related_name="followers")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="following")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["animal", "user"], name="unique_follow")]
