import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, Utensils } from "lucide-react";
import { DonationCard } from "@/components/DonationCard";
import { AnimalPlaceholder } from "@/components/animals";
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/common";
import { Card } from "@/components/ui/primitives";
import { Select } from "@/components/ui/primitives";
import { animalsApi } from "@/services";
import { formatMoney } from "@/lib/money";
import { useDocumentTitle } from "@/hooks";

export default function HelpPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  useDocumentTitle("Ayudar");
  const animal = useQuery({ queryKey: ["animal", slug], queryFn: () => animalsApi.get(slug!), enabled: !!slug });
  const options = useQuery({ queryKey: ["animals", "help-options"], queryFn: () => animalsApi.list({ page_size: 50, ordering: "needs_most" }) });

  if (slug && animal.isLoading) return <ListSkeleton rows={4} />;
  if (slug && animal.isError) return <ErrorState error={animal.error} />;
  const a = animal.data;
  if (a && a.status !== "ACTIVE")
    return <EmptyState title={`${a.name} no está recibiendo donaciones por ahora`} action={<Link className="font-bold underline" to="/ayudar">Apoyar el fondo general</Link>} />;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Ayudar ahora"
        title={a ? `Llena el plato de ${a.name}` : "Fondo general de alimentación"}
        description={
          a
            ? "Tu aportación se destina exclusivamente a su alimentación."
            : "El fondo general se reparte entre los animalitos que más lo necesitan cada mes."
        }
      />
      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            {a ? (
              <>
                {a.cover ? <img src={a.cover} alt={a.name} className="aspect-[4/3] w-full object-cover" /> : <AnimalPlaceholder species={a.species} className="aspect-[4/3]" />}
                <div className="space-y-1 p-4">
                  <p className="font-display text-xl font-semibold">{a.name}</p>
                  <p className="text-sm text-muted">{a.area}, {a.city}</p>
                  <p className="text-sm">Meta mensual: <strong>{formatMoney(a.monthly_goal)}</strong></p>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 p-6 text-center">
                <span className="flex size-16 items-center justify-center rounded-full bg-mint text-deep"><Building2 className="size-8" /></span>
                <p className="text-sm text-ink/80">Administración asigna el fondo general a animales con menos padrinos y lo publica en Transparencia.</p>
              </div>
            )}
          </Card>
          <label className="block space-y-1.5">
            <span className="text-sm font-bold">¿A quién quieres ayudar?</span>
            <Select value={slug ?? ""} onChange={(e) => navigate(e.target.value ? `/ayudar/${e.target.value}` : "/ayudar")}>
              <option value="">Fondo general de alimentación</option>
              {options.data?.results.map((o) => (
                <option key={o.slug} value={o.slug}>{o.name} · {o.city}</option>
              ))}
            </Select>
          </label>
          <p className="flex gap-2 text-xs text-muted">
            <Utensils className="size-4 shrink-0" aria-hidden /> Solo alimentación: no financiamos cirugías, tratamientos, rescates ni adopciones.
          </p>
        </div>
        <DonationCard key={slug ?? "general"} animalSlug={a?.slug ?? null} targetName={a?.name ?? "el fondo general"} />
      </div>
    </div>
  );
}
