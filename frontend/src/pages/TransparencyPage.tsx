import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Info, Receipt, Utensils } from "lucide-react";
import { DemoBadge, EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/common";
import { ExpenseCard } from "@/components/food";
import { FinanceSummaryGrid, MovementsTable, SeriesChart } from "@/components/finance";
import { StatisticsCard } from "@/components/people";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Select } from "@/components/ui/primitives";
import { publicApi } from "@/services";
import { useDocumentTitle } from "@/hooks";

function Movements() {
  const [page, setPage] = useState(1);
  const [type, setType] = useState("");
  const q = useQuery({ queryKey: ["movements", page, type], queryFn: () => publicApi.movements(page, type), placeholderData: keepPreviousData });
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-semibold">Movimientos</h2>
        <Select aria-label="Tipo de movimiento" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className="w-56">
          <option value="">Todos los movimientos</option>
          <option value="DONATION">Donaciones recibidas</option>
          <option value="ALLOCATION">Asignaciones del fondo general</option>
          <option value="DISBURSEMENT">Desembolsos a alimentadores</option>
          <option value="EXPENSE">Gastos comprobados</option>
          <option value="REFUND">Reembolsos</option>
        </Select>
      </div>
      {q.isLoading ? <ListSkeleton /> : q.isError ? <ErrorState error={q.error} /> : q.data!.results.length ? (
        <>
          <MovementsTable movements={q.data!.results} />
          <div className="flex justify-center gap-2">
            <Button variant="outline" size="sm" disabled={!q.data!.previous} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
            <Button variant="outline" size="sm" disabled={!q.data!.next} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
          </div>
        </>
      ) : <EmptyState title="Sin movimientos" />}
    </section>
  );
}

function Evidence() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["evidence", page], queryFn: () => publicApi.evidence(page), placeholderData: keepPreviousData });
  return (
    <section className="space-y-3">
      <h2 className="text-2xl font-semibold">Evidencias de compra</h2>
      {q.isLoading ? <ListSkeleton /> : q.data?.results.length ? (
        <>
          <div className="space-y-3">{q.data.results.map((e) => <ExpenseCard key={e.id} expense={e} />)}</div>
          <div className="flex justify-center gap-2">
            <Button variant="outline" size="sm" disabled={!q.data.previous} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
            <Button variant="outline" size="sm" disabled={!q.data.next} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
          </div>
        </>
      ) : <EmptyState icon={Receipt} title="Aún no hay comprobantes aprobados" />}
    </section>
  );
}

export default function TransparencyPage() {
  useDocumentTitle("Transparencia");
  const q = useQuery({ queryKey: ["transparency"], queryFn: publicApi.transparency });
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Transparencia"
        title="Cada peso, a la vista"
        description="Lo recaudado no es lo mismo que lo gastado. Mostramos por separado cuánto entra, cuánto se asigna, cuánto se entrega a las personas alimentadoras y cuánto ya está comprobado con ticket."
      />
      {q.isLoading ? <ListSkeleton rows={4} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <>
          {q.data!.includes_demo_data && (
            <p className="flex items-center gap-2 rounded-[var(--cc-radius-md)] bg-ice px-4 py-3 text-sm">
              <DemoBadge /> Estas cifras incluyen datos de demostración (donaciones simuladas, sin dinero real).
            </p>
          )}
          <FinanceSummaryGrid summary={q.data!} />
          <div className="grid gap-4 sm:grid-cols-3">
            <StatisticsCard icon={Utensils} label="Comidas este mes" value={q.data!.feedings_this_month} hint={`${q.data!.feedings_total} en total`} />
            <StatisticsCard icon={Receipt} tone="success" label="Comprobantes aprobados" value={q.data!.approved_receipts} hint={`${q.data!.pending_receipts_count} en revisión`} />
            <StatisticsCard label="Animales activos" value={q.data!.animals_active} />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Últimos 6 meses</CardTitle>
              <CardDescription>Recaudado vs. desembolsado vs. gasto comprobado.</CardDescription>
            </CardHeader>
            <CardContent>
              <SeriesChart series={q.data!.series} />
            </CardContent>
          </Card>
          <Card className="flex gap-3 bg-mint/40 p-5 text-sm">
            <Info className="size-5 shrink-0 text-deep" aria-hidden />
            <div className="space-y-1">
              <p><strong>¿Cómo leer estas cifras?</strong> Una donación entra al fondo del animal (o al fondo general). Administración entrega ese dinero a la persona alimentadora (desembolso) y ella sube el comprobante de compra. Mientras no se aprueba el comprobante, el monto aparece como “pendiente de comprobar”.</p>
              <p>El libro es de partida doble y no se puede editar ni borrar: las correcciones se registran como movimientos nuevos.</p>
            </div>
          </Card>
        </>
      )}
      <Movements />
      <Evidence />
    </div>
  );
}
