from decimal import Decimal

from django.db.models import (
    Count,
    DecimalField,
    Exists,
    IntegerField,
    OuterRef,
    Q,
    Subquery,
    Sum,
    Value,
)
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.transparency.ledger import annotate_animal_totals
from apps.transparency.models import Account, FinancialLedgerEntry

from .models import Animal, AnimalFollower

MONEY = DecimalField(max_digits=14, decimal_places=2)


def public_animals(user=None, *, base=None):
    """Animales visibles públicamente con métricas agregadas mediante subconsultas (sin duplicar filas)."""
    from apps.donations.models import Donation

    month_start = timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    month_sub = (
        FinancialLedgerEntry.objects.filter(animal=OuterRef("pk"), account=Account.ANIMAL, direction="CREDIT",
                                            created_at__gte=month_start)
        .values("animal").annotate(t=Sum("amount")).values("t")
    )
    followers_sub = (
        AnimalFollower.objects.filter(animal=OuterRef("pk")).values("animal").annotate(c=Count("id")).values("c")
    )
    sponsors_sub = (
        Donation.objects.filter(animal=OuterRef("pk"), status=Donation.Status.PAID)
        .values("animal").annotate(c=Count("donor", distinct=True)).values("c")
    )
    if base is None:
        base = Animal.objects.filter(status=Animal.Status.ACTIVE)
    qs = base.select_related("feeder", "feeder__profile")
    qs = annotate_animal_totals(qs).annotate(
        month_raised=Coalesce(Subquery(month_sub, output_field=MONEY), Value(Decimal("0")), output_field=MONEY),
        followers_count=Coalesce(Subquery(followers_sub, output_field=IntegerField()), Value(0)),
        sponsors_count=Coalesce(Subquery(sponsors_sub, output_field=IntegerField()), Value(0)),
    )
    if user is not None and user.is_authenticated:
        qs = qs.annotate(is_following=Exists(AnimalFollower.objects.filter(animal=OuterRef("pk"), user=user)))
    return qs


def visible_for(user):
    """Activos para todos; además, los que el usuario administra aunque estén pausados u ocultos."""
    base = Animal.objects.filter(status=Animal.Status.ACTIVE)
    if user is not None and user.is_authenticated and (user.is_verified_feeder or user.is_platform_admin):
        base = Animal.objects.filter(Q(status=Animal.Status.ACTIVE) | Q(pk__in=managed_animals(user).values("pk")))
    return public_animals(user, base=base)


def managed_animals(user):
    """Animales que el usuario puede administrar (incluye pausados)."""
    qs = Animal.objects.exclude(status=Animal.Status.ARCHIVED) if user.is_platform_admin else \
        Animal.objects.filter(feeder=user).exclude(status=Animal.Status.ARCHIVED)
    return qs


def apply_filters(qs, params):
    species = params.get("species")
    if species in ("DOG", "CAT"):
        qs = qs.filter(species=species)
    city = params.get("city")
    if city:
        qs = qs.filter(city__iexact=city.strip())
    q = params.get("q")
    if q:
        qs = qs.filter(Q(name__icontains=q) | Q(short_story__icontains=q) | Q(area__icontains=q))
    if params.get("featured") in ("1", "true"):
        qs = qs.filter(featured=True)
    if params.get("needs_sponsors") in ("1", "true"):
        qs = qs.filter(sponsors_count__lt=5)
    ordering = params.get("ordering")
    if ordering == "least_sponsored":
        qs = qs.order_by("sponsors_count", "month_raised", "-created_at")
    elif ordering == "most_followed":
        qs = qs.order_by("-followers_count", "-created_at")
    elif ordering == "needs_most":
        qs = qs.order_by("month_raised", "-created_at")
    else:
        qs = qs.order_by("-created_at")
    return qs
