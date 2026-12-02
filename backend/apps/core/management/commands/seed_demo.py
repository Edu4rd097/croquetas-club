"""Carga datos de DEMOSTRACIÓN. Todo queda marcado con is_demo=True y las imágenes llevan la marca «DEMO».

Uso:  python manage.py seed_demo [--reset]
Las contraseñas de las cuentas demo se toman de DEMO_PASSWORD (o se usa una por defecto SOLO en DEBUG)."""

import os
import random
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from django.utils import timezone

from apps.accounts.models import Role, User, UserProfile, Verification
from apps.animals.models import Animal, AnimalFollower, AnimalPhoto
from apps.core.demo_art import draw_animal, draw_receipt
from apps.core.geo import approximate
from apps.donations.models import Donation, Subscription
from apps.food_logs.models import Expense, FoodEvidence, FoodLog, Receipt
from apps.gamification.services import ensure_badges, evaluate_badges
from apps.moderation.models import Report
from apps.payments.models import Payment
from apps.social.models import Comment, Like, Post, PostMedia
from apps.transparency import ledger
from apps.transparency.models import FinancialLedgerEntry

CITIES = {
    "Monterrey": [("Centro", 25.6714, -100.3090), ("Mitras", 25.6930, -100.3500), ("Contry", 25.6280, -100.2800)],
    "Guadalajara": [("Americana", 20.6740, -103.3700), ("Oblatos", 20.6900, -103.3100)],
    "Ciudad de México": [("Roma", 19.4150, -99.1620), ("Iztapalapa", 19.3570, -99.0930), ("Coyoacán", 19.3500, -99.1620)],
    "Puebla": [("Analco", 19.0400, -98.1900)],
    "Querétaro": [("Centro Histórico", 20.5930, -100.3920)],
}
DOGS = ["Canela", "Firulais", "Chispa", "Toby", "Lola", "Bruno", "Negrita", "Rocco", "Pinta", "Tamal"]
CATS = ["Michi", "Nube", "Pelusa", "Garfio", "Luna", "Tigrillo", "Misha", "Bigotes", "Sombra", "Panqué"]
PERSONALITIES = ["Juguetón y confiado", "Tímido pero cariñoso", "Guardián del barrio", "Dormilón profesional",
                 "Muy sociable con otros animales", "Desconfiado al principio, leal después"]
STORIES = [
    "Vive cerca del mercado desde hace años. Los locatarios lo conocen y lo cuidan, pero no siempre alcanza para "
    "su comida diaria.",
    "Apareció en la parada del camión una tarde de lluvia. Desde entonces espera puntual su ración de la mañana.",
    "Comparte la esquina con otros animales y siempre deja que los más pequeños coman primero.",
    "Duerme bajo una banca del parque. Los vecinos le pusieron nombre y una cobijita, falta asegurar su plato.",
    "Recorre la colonia con calma; sabe exactamente a qué hora pasa su alimentadora.",
]
POST_LINES = [
    "Hoy {n} se terminó todo su plato en tiempo récord 🐾",
    "{n} nos recibió moviendo la cola. ¡Gracias a quienes hacen posible su comida!",
    "Mañana fresca y croquetas calientitas para {n}.",
    "{n} ya reconoce el sonido de la bolsa de croquetas 😄",
    "Siesta después del desayuno: {n} aprueba el menú.",
    "Gracias a sus patrocinadores, {n} tiene su comida asegurada esta semana.",
]
COMMENTS = ["¡Qué bonito! ❤️", "Gracias por cuidarlo", "Se ve muy contento", "Ya lo sigo 🐶", "Qué ternura 😻",
            "Gracias por la transparencia", "¡Vamos por la meta del mes!"]
SPONSOR_NAMES = ["Ana", "Luis", "María", "Jorge", "Sofía", "Diego", "Valeria", "Carlos", "Fernanda", "Ricardo",
                 "Paola", "Andrés", "Lucía", "Miguel", "Daniela", "Héctor", "Regina", "Emilio", "Camila", "Rubén"]
FEEDERS = [("Rosa Elena", "Monterrey"), ("Don Beto", "Monterrey"), ("Mariana G.", "Ciudad de México"),
           ("Julio César", "Guadalajara"), ("Claudia P.", "Querétaro")]


class Command(BaseCommand):
    help = "Carga datos de demostración claramente marcados."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Elimina la base de datos demo previa (solo DEBUG).")

    def handle(self, *args, reset=False, **opts):
        password = os.environ.get("DEMO_PASSWORD") or ("CroquetasDemo2026!" if settings.DEBUG else None)
        if not password:
            raise CommandError("Define DEMO_PASSWORD para cargar datos demo fuera de DEBUG.")
        if User.objects.filter(is_demo=True).exists():
            if not reset:
                self.stdout.write(self.style.WARNING("Ya hay datos demo. Usa --reset (solo en DEBUG) para recrearlos."))
                return
            if not settings.DEBUG:
                raise CommandError("--reset solo se permite con DEBUG=True.")
            raise CommandError("Para reiniciar en local borra db.sqlite3 y media/ y vuelve a migrar.")
        self.rnd = random.Random(2026)
        with transaction.atomic():
            self._seed(password)
        self.stdout.write(self.style.SUCCESS("Datos demo cargados."))
        self.stdout.write(f"  Admin:        admin@demo.croquetas.club / {password}")
        self.stdout.write(f"  Alimentador:  alimentador1@demo.croquetas.club / {password}")
        self.stdout.write(f"  Patrocinador: patrocinador1@demo.croquetas.club / {password}")

    # ------------------------------------------------------------------
    def _user(self, email, name, role, password, verified=False, city=""):
        u = User.objects.create_user(email=email, password=password, display_name=name, role=role,
                                     feeder_verified=verified, is_demo=True, accepted_terms_at=timezone.now(),
                                     is_staff=role == Role.ADMIN)
        UserProfile.objects.create(user=u, city=city, bio="Cuenta de demostración.")
        return u

    def _seed(self, password):
        rnd = self.rnd
        now = timezone.now()
        ensure_badges()
        admin = self._user("admin@demo.croquetas.club", "Admin Demo", Role.ADMIN, password)
        feeders = [self._user(f"alimentador{i + 1}@demo.croquetas.club", name, Role.FEEDER, password, True, city)
                   for i, (name, city) in enumerate(FEEDERS)]
        sponsors = [self._user(f"patrocinador{i + 1}@demo.croquetas.club", f"{name} (demo)", Role.SPONSOR,
                               password, city=rnd.choice(list(CITIES)))
                    for i, name in enumerate(SPONSOR_NAMES)]

        # Una solicitud de alimentador pendiente para que administración tenga algo que revisar.
        Verification.objects.create(user=sponsors[0], full_name="Ana López (demo)", phone="8112345678",
                                    city="Monterrey", area_description="Parque Fundidora y alrededores",
                                    motivation="Alimento a 4 perritos todas las mañanas antes del trabajo.",
                                    animals_estimate=4)

        # Animales -------------------------------------------------------
        animals = []
        for idx, (species, names) in enumerate((("DOG", DOGS), ("CAT", CATS))):
            for j, name in enumerate(names):
                feeder = feeders[(j + idx) % len(feeders)]
                city = next(c for f, c in FEEDERS if f == feeder.display_name)
                area, lat, lng = rnd.choice(CITIES[city])
                lat += rnd.uniform(-0.02, 0.02)
                lng += rnd.uniform(-0.02, 0.02)
                alat, alng = approximate(lat, lng, salt=f"demo-{species}-{j}")
                seed = idx * 100 + j
                a = Animal(
                    name=name, species=species, sex=rnd.choice(["MALE", "FEMALE", "UNKNOWN"]),
                    approx_age=rnd.choice(["1 año aprox.", "2 años aprox.", "4 años aprox.", "Cachorro", "Adulto mayor"]),
                    personality=rnd.choice(PERSONALITIES), short_story=f"{name} vive en {area} y busca quién le llene el plato.",
                    story=rnd.choice(STORIES), city=city, area=area, approx_lat=alat, approx_lng=alng, feeder=feeder,
                    monthly_goal=Decimal(rnd.choice([450, 600, 750, 900])), daily_ration="250 g de croquetas al día"
                    if species == "DOG" else "120 g de croquetas y una lata",
                    featured=j < 3, is_demo=True,
                )
                a.cover.save(f"cover-{seed}.jpg", draw_animal(species, seed), save=False)
                a.save()
                for k in range(2):
                    AnimalPhoto.objects.create(animal=a, image=draw_animal(species, seed * 10 + k + 1000, 700),
                                               caption=f"{name} en {area}", order=k)
                animals.append(a)

        # Seguidores -----------------------------------------------------
        for s in sponsors:
            for a in rnd.sample(animals, rnd.randint(1, 5)):
                AnimalFollower.objects.get_or_create(animal=a, user=s)

        # Donaciones simuladas (30) --------------------------------------
        amounts = [Decimal(x) for x in (20, 50, 100, 150, 250, 75, 300)]
        donations = []
        for i in range(30):
            donor = sponsors[i % len(sponsors)]
            animal = None if i % 6 == 0 else rnd.choice(animals)
            amount = rnd.choice(amounts)
            d = Donation.objects.create(donor=donor, animal=animal, amount=amount, is_demo=True,
                                        kind=Donation.Kind.ONE_TIME if amount in settings.SUGGESTED_AMOUNTS
                                        else Donation.Kind.CUSTOM, status=Donation.Status.PAID,
                                        paid_at=now - timedelta(days=rnd.randint(0, 150)))
            Payment.objects.create(donation=d, user=donor, provider="simulated", idempotency_key=f"demo-{i}",
                                   provider_payment_id=f"demo-{i}", amount=amount, status=Payment.Status.APPROVED,
                                   is_demo=True)
            ledger.record_donation(d)
            donations.append(d)
        # Dos patrocinios recurrentes activos
        for k, s in enumerate(sponsors[:2]):
            sub = Subscription.objects.create(user=s, animal=animals[k], amount=Decimal("100"), interval="MONTHLY",
                                              status=Subscription.Status.ACTIVE, provider="simulated",
                                              current_period_end=now + timedelta(days=20), is_demo=True)
            donations[k].subscription = sub
            donations[k].kind = Donation.Kind.RECURRING
            donations[k].save(update_fields=["subscription", "kind"])

        # Asignación del fondo general, desembolsos y gastos -----------------
        general = ledger.balance("GENERAL_FUND")
        if general > 0:
            ledger.allocate(animal=animals[5], amount=(general / 2).quantize(Decimal("1")), actor=admin,
                            memo="Asignación demo a quien menos recibió", is_demo=True)
        for a in animals[:12]:
            available = ledger.balance("ANIMAL", animal=a)
            if available >= Decimal("50"):
                d = ledger.disburse(animal=a, amount=(available * Decimal("0.8")).quantize(Decimal("1")),
                                    actor=admin, reference=f"DEMO-{a.pk}", is_demo=True)
                spent = (d.amount * Decimal("0.7")).quantize(Decimal("1"))
                exp = Expense.objects.create(feeder=a.feeder, animal=a, amount=spent, is_demo=True,
                                             description="Croquetas y alimento húmedo", vendor="Forrajera El Buen Plato",
                                             purchased_on=timezone.localdate() - timedelta(days=rnd.randint(1, 30)))
                Receipt.objects.create(expense=exp, file=draw_receipt(a.pk, str(spent), "Forrajera El Buen Plato"))
                ledger.record_expense(exp, actor=admin)
                exp.status = Expense.Status.APPROVED
                exp.reviewed_by = admin
                exp.reviewed_at = now
                exp.save()
        # Un gasto pendiente de revisión
        a = animals[0]
        if ledger.balance("FEEDER", animal=a, feeder=a.feeder) > 10:
            exp = Expense.objects.create(feeder=a.feeder, animal=a, amount=Decimal("10"), is_demo=True,
                                         description="Lata de alimento húmedo", vendor="Tiendita de la esquina",
                                         purchased_on=timezone.localdate())
            Receipt.objects.create(expense=exp, file=draw_receipt(9999, "10.00", "Tiendita de la esquina"))

        # Diario de alimentación (20) ------------------------------------
        for i in range(20):
            a = animals[i % len(animals)]
            log = FoodLog.objects.create(
                animal=a, author=a.feeder, fed_at=now - timedelta(days=rnd.randint(0, 25), hours=rnd.randint(0, 12)),
                food_type=rnd.choice(["KIBBLE", "WET", "MIXED"]), quantity=Decimal(rnd.choice([150, 200, 250, 300])),
                unit="g", cost=Decimal(rnd.choice([12, 15, 18, 25])), notes="Comió bien y tomó agua fresca.",
                is_demo=True,
            )
            FoodEvidence.objects.create(food_log=log, kind="IMAGE",
                                        file=draw_animal(a.species, 5000 + i, 600, caption=f"{a.name} comiendo"))

        # Publicaciones (30), comentarios y likes -------------------------
        for i in range(30):
            a = animals[(i * 7) % len(animals)]
            p = Post.objects.create(animal=a, author=a.feeder, body=rnd.choice(POST_LINES).format(n=a.name),
                                    is_demo=True)
            PostMedia.objects.create(post=p, kind="IMAGE", file=draw_animal(a.species, 7000 + i, 900))
            Post.objects.filter(pk=p.pk).update(created_at=now - timedelta(days=i * 0.8, hours=rnd.randint(0, 10)))
            for s in rnd.sample(sponsors, rnd.randint(0, 8)):
                Like.objects.get_or_create(post=p, user=s)
            for s in rnd.sample(sponsors, rnd.randint(0, 3)):
                Comment.objects.create(post=p, author=s, body=rnd.choice(COMMENTS), is_demo=True)

        # Un reporte abierto para el panel de moderación
        Report.objects.create(reporter=sponsors[3], target_type="POST", target_id=Post.objects.first().pk,
                              reason="SPAM", details="Reporte de ejemplo (demo).")

        for s in sponsors:
            evaluate_badges(s.pk)

        self._backdate_demo_ledger(donations)

    def _backdate_demo_ledger(self, donations):
        """Distribuye en el tiempo los asientos DEMO (solo is_demo=True) para que las gráficas muestren
        varios meses. Es la única escritura directa sobre el libro y nunca toca asientos reales."""
        table = FinancialLedgerEntry._meta.db_table
        with connection.cursor() as c:
            for d in donations:
                c.execute(f"UPDATE {table} SET created_at = %s WHERE donation_id = %s AND is_demo = %s",
                          [d.paid_at, d.pk, True])
            c.execute(f"UPDATE {table} SET created_at = %s WHERE entry_type IN ('ALLOCATION','DISBURSEMENT') "
                      f"AND is_demo = %s", [timezone.now() - timedelta(days=12), True])
