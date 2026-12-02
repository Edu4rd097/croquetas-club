from decimal import Decimal

from django.db.models import Sum

from apps.donations.models import Donation, Subscription
from apps.notifications.services import notify

from .models import Badge, UserBadge

BADGES = [
    ("primera-huellita", "Primera Huellita", "Hiciste tu primera donación confirmada.", "PawPrint"),
    ("amigo-peludo", "Amigo Peludo", "Apoyaste a 3 animales distintos.", "Dog"),
    ("protector", "Protector", "Tienes un patrocinio recurrente activo.", "Shield"),
    ("corazon-animal", "Corazón Animal", "Has aportado $1,000 MXN o más.", "Heart"),
    ("angel-de-las-croquetas", "Ángel de las Croquetas", "Has aportado $5,000 MXN o más.", "Sparkles"),
]


def ensure_badges():
    for order, (code, name, description, icon) in enumerate(BADGES):
        Badge.objects.update_or_create(code=code, defaults={"name": name, "description": description,
                                                            "icon": icon, "order": order})


def evaluate_badges(user_id: int) -> list[str]:
    ensure_badges()
    paid = Donation.objects.filter(donor_id=user_id, status=Donation.Status.PAID)
    total = paid.aggregate(t=Sum("amount"))["t"] or Decimal("0")
    distinct_animals = paid.exclude(animal=None).values("animal").distinct().count()
    earned = {
        "primera-huellita": paid.exists(),
        "amigo-peludo": distinct_animals >= 3,
        "protector": Subscription.objects.filter(user_id=user_id, status=Subscription.Status.ACTIVE).exists(),
        "corazon-animal": total >= Decimal("1000"),
        "angel-de-las-croquetas": total >= Decimal("5000"),
    }
    awarded = []
    for code, ok in earned.items():
        if not ok:
            continue
        badge = Badge.objects.get(code=code)
        _, created = UserBadge.objects.get_or_create(user_id=user_id, badge=badge)
        if created:
            awarded.append(code)
            from django.contrib.auth import get_user_model

            notify(get_user_model().objects.get(pk=user_id), "BADGE", f"Nueva insignia: {badge.name}",
                   badge.description, "/panel/patrocinador")
    return awarded
