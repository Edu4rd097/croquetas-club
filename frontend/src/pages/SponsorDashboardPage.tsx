import { useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, HandHeart, Heart, PawPrint, Receipt, Utensils } from "lucide-react";
import { toast } from "sonner";
import { AnimalCard } from "@/components/animals";
import { CardGridSkeleton, DemoBadge, EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/common";
import { SponsorBadge, StatisticsCard } from "@/components/people";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/primitives";
import { dashboardApi, donationsApi } from "@/services";
import { ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth";
import { useDocumentTitle } from "@/hooks";
import type { Donation, Subscription } from "@/types/api";

const DONATION_VARIANT: Record<Donation["status"], "success" | "warning" | "danger" | "outline"> = {
  PAID: "success", PENDING: "warning", FAILED: "danger", CANCELLED: "outline", REFUNDED: "outline",
};

function SubscriptionRow({ sub }: { sub: Subscription }) {
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => donationsApi.cancelSubscription(sub.id),
    onSuccess: () => {
      toast.success("Patrocinio cancelado. No se harán más cobros.");
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "No se pudo cancelar."),
  });
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-mint text-deep"><CalendarClock className="size-5" /></span>
      <div className="flex-1">
        <p className="font-bold">
          {formatMoney(sub.amount)} {sub.interval_label.toLowerCase()} ·{" "}
          {sub.animal_slug ? <Link className="underline" to={`/animales/${sub.animal_slug}`}>{sub.animal_name}</Link> : "Fondo general"}
        </p>
        <p className="text-xs text-muted">
          {sub.status === "ACTIVE" && `Próxima renovación: ${formatDate(sub.current_period_end)}`}
          {sub.status === "PAST_DUE" && "Renovación pendiente de pago"}
          {sub.status === "CANCELLED" && `Cancelado el ${formatDate(sub.cancelled_at)}`}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={sub.status === "ACTIVE" ? "success" : sub.status === "PAST_DUE" ? "warning" : "outline"}>{sub.status_label}</Badge>
        <DemoBadge show={sub.is_demo} />
        {sub.status !== "CANCELLED" && (
          <Button variant="ghost" size="sm" loading={cancel.isPending}
            onClick={() => window.confirm("¿Cancelar este patrocinio? No se harán más cobros.") && cancel.mutate()}>
            Cancelar
          </Button>
        )}
      </div>
    </Card>
  );
}

function DonationHistory() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["dashboard", "donations", page], queryFn: () => donationsApi.mine(page), placeholderData: keepPreviousData });
  if (q.isLoading) return <ListSkeleton />;
  if (!q.data?.results.length) return <EmptyState icon={Receipt} title="Aún no tienes donaciones" />;
  return (
    <div className="space-y-3">
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Destino</th><th className="px-4 py-3">Tipo</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Monto</th></tr>
          </thead>
          <tbody>
            {q.data.results.map((d) => (
              <tr key={d.id} className="border-t border-line">
                <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(d.paid_at ?? d.created_at)}</td>
                <td className="px-4 py-3 font-semibold">{d.animal_slug ? <Link className="hover:underline" to={`/animales/${d.animal_slug}`}>{d.target_label}</Link> : d.target_label}</td>
                <td className="px-4 py-3">{d.kind_label}</td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-1.5">
                    <Badge variant={DONATION_VARIANT[d.status]}>{d.status_label}</Badge>
                    {d.status === "PENDING" && d.payment_id && <Link className="text-xs font-bold underline" to={`/checkout/pago/${d.payment_id}`}>Completar</Link>}
                    <DemoBadge show={d.is_demo} />
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-bold">{formatMoney(d.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="flex justify-center gap-2">
        <Button variant="outline" size="sm" disabled={!q.data.previous} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
        <Button variant="outline" size="sm" disabled={!q.data.next} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
      </div>
    </div>
  );
}

export default function SponsorDashboardPage() {
  useDocumentTitle("Mi panel");
  const user = useAuthStore((s) => s.user);
  const q = useQuery({ queryKey: ["dashboard", "sponsor"], queryFn: dashboardApi.sponsor });

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Mi panel"
        title={`Hola, ${user?.display_name ?? ""}`}
        description="Tu historial de ayuda, tus insignias y los animalitos que sigues."
        actions={<Button asChild variant="success"><Link to="/ayudar"><HandHeart /> Ayudar ahora</Link></Button>}
      />
      {q.isLoading ? <CardGridSkeleton count={3} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatisticsCard icon={Heart} tone="success" label="Has aportado" value={formatMoney(q.data!.total_donated)} hint={`${q.data!.donations_count} donaciones confirmadas`} />
            <StatisticsCard icon={PawPrint} tone="primary" label="Animalitos apoyados" value={q.data!.animals_supported} />
            <StatisticsCard icon={Utensils} label="Comidas de tus animalitos este mes" value={q.data!.feedings_this_month_of_my_animals} />
            <StatisticsCard label="Al fondo general" value={formatMoney(q.data!.general_fund_donated)} />
          </div>

          <section className="space-y-4">
            <h2 className="text-2xl font-semibold">Insignias</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {q.data!.badges.map((b) => <SponsorBadge key={b.code} badge={b} />)}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-semibold">Mis patrocinios</h2>
            {q.data!.subscriptions.length ? (
              <div className="space-y-3">{q.data!.subscriptions.map((s) => <SubscriptionRow key={s.id} sub={s} />)}</div>
            ) : (
              <EmptyState icon={CalendarClock} title="No tienes patrocinios recurrentes"
                description="Con un patrocinio semanal o mensual aseguras su plato sin pensarlo."
                action={<Button asChild size="sm"><Link to="/explorar">Elegir un animalito</Link></Button>} />
            )}
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-semibold">Mis animalitos</h2>
            {q.data!.animals.length ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{q.data!.animals.map((a) => <AnimalCard key={a.id} animal={a} />)}</div>
            ) : (
              <EmptyState title="Aún no sigues ni apoyas a ningún animalito" action={<Button asChild size="sm"><Link to="/explorar">Explorar</Link></Button>} />
            )}
          </section>
        </>
      )}
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Historial de donaciones</h2>
        <DonationHistory />
      </section>
    </div>
  );
}
