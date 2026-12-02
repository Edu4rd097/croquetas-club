import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Camera,
  ChevronDown,
  Compass,
  HandHeart,
  HeartHandshake,
  ReceiptText,
  Scale,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/primitives";
import { AnimalCard } from "@/components/animals";
import { PostCard } from "@/components/PostCard";
import { CardGridSkeleton, DemoBadge, EmptyState, ListSkeleton } from "@/components/common";
import { StatisticsCard } from "@/components/people";
import { animalsApi, feedApi, publicApi } from "@/services";
import { formatMoney } from "@/lib/money";
import { timeAgo } from "@/lib/utils";
import { useDocumentTitle } from "@/hooks";

const STEPS = [
  { icon: Compass, title: "Conoce a un animalito", text: "Cada perro y gato tiene su perfil, su historia y una persona alimentadora verificada que lo cuida en la calle." },
  { icon: HandHeart, title: "Llena su plato", text: "Dona una vez o patrocina cada semana o cada mes. Tu aportación se destina solo a su alimentación." },
  { icon: Camera, title: "Mira cómo come", text: "La persona alimentadora publica fotos, videos y un diario de cada comida." },
  { icon: ReceiptText, title: "Verifica cada peso", text: "Separamos lo recaudado, lo desembolsado y lo gastado con comprobante. Todo es público." },
];

const TESTIMONIALS = [
  { name: "Mariana", city: "Monterrey", text: "Me encanta ver a Canela en el diario. Sé exactamente qué día comió y qué compraron con mi aportación." },
  { name: "Jorge", city: "CDMX", text: "No puedo adoptar, pero sí puedo patrocinar 100 pesos al mes. Es poquito y suma." },
  { name: "Ana Lucía", city: "Guadalajara", text: "Lo que más me gusta es la transparencia: los comprobantes están ahí para cualquiera." },
];

const FAQ = [
  { q: "¿A qué se destina mi donación?", a: "Exclusivamente a la alimentación de perros y gatos en situación de calle: croquetas, alimento húmedo, comida casera y agua. No financiamos cirugías, tratamientos médicos, rescates, alojamiento ni adopciones." },
  { q: "¿Croquetas Club es un refugio o una asociación de rescate?", a: "No. No somos refugio, casa de ayuda, clínica veterinaria ni centro de adopción. Somos una plataforma que ayuda a financiar el plato de comida de animalitos que viven en la calle y que alguien de la comunidad ya alimenta." },
  { q: "¿Quiénes son las personas alimentadoras?", a: "Vecinas y vecinos que ya alimentan animales en su colonia. Antes de publicar un perfil pasan por una verificación del equipo de Croquetas Club." },
  { q: "¿Cómo sé que el dinero se usó bien?", a: "En la página de Transparencia mostramos por separado lo recaudado, lo asignado a cada animal, lo entregado a alimentadores y los gastos con comprobante revisado. Lo recaudado no es lo mismo que lo gastado y nunca lo presentamos así." },
  { q: "¿Mi donación es deducible de impuestos?", a: "No. Croquetas Club no es donataria autorizada, por lo que las aportaciones no son deducibles de impuestos." },
  { q: "¿Por qué no veo la ubicación exacta de los animales?", a: "Para protegerlos. Solo mostramos una zona aproximada (alrededor de 1 km)." },
  { q: "¿Se cobran pagos reales hoy?", a: "Todavía no. Mientras se constituye formalmente la entidad que recibirá y administrará los fondos, los pagos funcionan en modo de prueba y no se cobra dinero real." },
];

export default function LandingPage() {
  useDocumentTitle("");
  const featured = useQuery({ queryKey: ["animals", "featured"], queryFn: () => animalsApi.list({ page_size: 6, ordering: "needs_most" }) });
  const posts = useQuery({ queryKey: ["feed", "landing"], queryFn: () => feedApi.page() });
  const stats = useQuery({ queryKey: ["stats"], queryFn: publicApi.stats });
  const transparency = useQuery({ queryKey: ["transparency"], queryFn: publicApi.transparency });
  const recent = useQuery({ queryKey: ["donations", "recent"], queryFn: publicApi.recentDonations });

  return (
    <div>
      {/* HERO */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-10 sm:px-6 md:grid-cols-[1.1fr_1fr] md:pt-16">
        <div className="space-y-6">
          <Badge variant="mint" className="px-3 py-1 text-sm">
            <Utensils /> Microfilantropía para su alimentación
          </Badge>
          <h1 className="text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-6xl">
            No puedes llevarlos a todos a casa.{" "}
            <span className="text-primary">Pero puedes ayudar a llenarles el plato.</span>
          </h1>
          <p className="max-w-xl text-lg text-ink/80">
            Sigue a perros y gatos que viven en la calle, mira cómo comen cada día y apoya su alimentación con
            aportaciones desde $20 MXN, con transparencia total.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to="/explorar">
                Explorar animalitos <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="success">
              <Link to="/ayudar">
                <HandHeart /> Ayudar ahora
              </Link>
            </Button>
          </div>
          {stats.data && (
            <p className="text-sm font-semibold text-muted">
              {stats.data.animals} animalitos · {stats.data.feedings} comidas documentadas · {stats.data.cities} ciudades
              {stats.data.includes_demo_data && <DemoBadge className="ml-2 align-middle" />}
            </p>
          )}
        </div>
        <div className="relative">
          <div className="grid grid-cols-2 gap-3">
            {(featured.data?.results ?? []).slice(0, 4).map((a, i) => (
              <Link
                key={a.id}
                to={`/animales/${a.slug}`}
                className={`overflow-hidden rounded-[var(--cc-radius-xl)] border-4 border-surface shadow-md ${i % 2 ? "translate-y-6" : ""}`}
              >
                {a.cover ? (
                  <img src={a.cover} alt={a.name} className="aspect-square w-full object-cover" />
                ) : (
                  <div className="flex aspect-square items-center justify-center bg-sand text-3xl font-bold">{a.name}</div>
                )}
              </Link>
            ))}
            {featured.isLoading &&
              Array.from({ length: 4 }).map((_, i) => <div key={i} className="aspect-square animate-pulse rounded-[var(--cc-radius-xl)] bg-sand/60" />)}
          </div>
          {recent.data && recent.data[0] && (
            <Card className="absolute -bottom-6 left-4 right-4 flex items-center gap-3 p-3 sm:left-auto sm:w-72">
              <span className="flex size-10 items-center justify-center rounded-full bg-success-soft text-success">
                <HeartHandshake className="size-5" aria-hidden />
              </span>
              <p className="text-sm">
                <strong>{recent.data[0].name}</strong> aportó {formatMoney(recent.data[0].amount)} para{" "}
                <strong>{recent.data[0].target}</strong>{" "}
                <span className="text-muted">{timeAgo(recent.data[0].paid_at)}</span>
              </p>
            </Card>
          )}
        </div>
      </section>

      {/* DESTACADOS */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-primary">Necesitan padrinos</p>
            <h2 className="text-3xl font-semibold">Animalitos destacados</h2>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/explorar">Ver todos</Link>
          </Button>
        </div>
        {featured.isLoading ? (
          <CardGridSkeleton count={3} />
        ) : featured.data?.results.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.data.results.slice(0, 6).map((a) => (
              <AnimalCard key={a.id} animal={a} />
            ))}
          </div>
        ) : (
          <EmptyState title="Aún no hay animalitos publicados" description="Pronto verás aquí a los primeros perfiles." />
        )}
      </section>

      {/* CÓMO FUNCIONA */}
      <section className="bg-surface/70 py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="mb-8 text-center text-3xl font-semibold">Cómo funciona</h2>
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <Card className="h-full space-y-3 p-6">
                  <span className="flex size-12 items-center justify-center rounded-[var(--cc-radius-md)] bg-primary/20 text-primary-fg">
                    <s.icon className="size-6" aria-hidden />
                  </span>
                  <p className="text-xs font-extrabold text-muted">PASO {i + 1}</p>
                  <h3 className="text-lg font-semibold">{s.title}</h3>
                  <p className="text-sm text-ink/80">{s.text}</p>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* TRANSPARENCIA + ESTADÍSTICAS */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
          <div className="space-y-4">
            <p className="text-xs font-extrabold uppercase tracking-widest text-success">Transparencia</p>
            <h2 className="text-3xl font-semibold">Lo recaudado no es lo mismo que lo gastado. Te mostramos ambos.</h2>
            <p className="text-ink/80">
              Cada donación entra a un libro contable auditable. Ves cuánto se recaudó, cuánto se entregó a las personas
              alimentadoras y cuánto ya está comprobado con ticket.
            </p>
            <Button asChild variant="success">
              <Link to="/transparencia">
                <Scale /> Ver transparencia completa
              </Link>
            </Button>
            {transparency.data?.includes_demo_data && (
              <p className="text-xs text-muted">
                <DemoBadge className="mr-1" /> Las cifras incluyen donaciones simuladas de demostración.
              </p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <StatisticsCard tone="success" label="Recaudado" value={transparency.data ? formatMoney(transparency.data.raised) : "—"} />
            <StatisticsCard tone="primary" label="Entregado a alimentadores" value={transparency.data ? formatMoney(transparency.data.disbursed) : "—"} />
            <StatisticsCard label="Gastos con comprobante" value={transparency.data ? formatMoney(transparency.data.documented_expenses) : "—"} />
            <StatisticsCard tone="warning" label="Pendiente de comprobar" value={transparency.data ? formatMoney(transparency.data.pending_receipts) : "—"} />
            <StatisticsCard label="Perros y gatos" value={stats.data ? `${stats.data.dogs} · ${stats.data.cats}` : "—"} hint="perros · gatos" />
            <StatisticsCard label="Padrinos y madrinas" value={stats.data?.sponsors ?? "—"} hint={stats.data ? `${stats.data.feeders} alimentadores verificados` : undefined} />
          </div>
        </div>
      </section>

      {/* ÚLTIMAS PUBLICACIONES */}
      <section className="bg-surface/70 py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="mb-6 flex items-end justify-between">
            <h2 className="text-3xl font-semibold">Últimas publicaciones</h2>
            <Button asChild variant="outline" size="sm">
              <Link to="/feed">Ir al feed</Link>
            </Button>
          </div>
          {posts.isLoading ? (
            <ListSkeleton rows={2} />
          ) : posts.data?.results.length ? (
            <div className="space-y-5">
              {posts.data.results.slice(0, 2).map((p) => (
                <PostCard key={p.id} post={p} />
              ))}
            </div>
          ) : (
            <EmptyState title="Todavía no hay publicaciones" />
          )}
        </div>
      </section>

      {/* TESTIMONIOS */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <h2 className="text-3xl font-semibold">Lo que dice la comunidad</h2>
          <Badge variant="outline">Testimonios de ejemplo</Badge>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <Card key={t.name} className="space-y-3 p-6">
              <p className="leading-relaxed">“{t.text}”</p>
              <p className="text-sm font-bold">
                {t.name} <span className="font-semibold text-muted">· {t.city}</span>
              </p>
              <DemoBadge />
            </Card>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <h2 className="mb-6 text-3xl font-semibold">Preguntas frecuentes</h2>
        <div className="space-y-3">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-[var(--cc-radius-md)] border border-line bg-surface p-5 open:shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">
                {f.q}
                <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-3 text-ink/80">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
