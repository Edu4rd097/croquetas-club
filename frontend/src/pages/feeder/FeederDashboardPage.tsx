import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, Hourglass, Pencil, PlusCircle, ReceiptText, Utensils } from "lucide-react";
import { CardGridSkeleton, EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/common";
import { ExpenseCard, FoodLogCard } from "@/components/food";
import { StatisticsCard } from "@/components/people";
import { SpeciesIcon } from "@/components/animals";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { Dialog, DialogContent, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlays";
import { animalsApi, dashboardApi } from "@/services";
import { formatMoney } from "@/lib/money";
import { timeAgo } from "@/lib/utils";
import { useDocumentTitle } from "@/hooks";
import { AnimalForm, ExpenseForm, FoodLogForm, GalleryManager, PostComposer } from "./forms";

function EditAnimalDialog({ slug, onClose }: { slug: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ["animal", slug], queryFn: () => animalsApi.get(slug) });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Editar ${q.data?.name ?? ""}`} className="sm:max-w-3xl">
        {q.data ? (
          <div className="space-y-8">
            <AnimalForm animal={q.data} onSaved={onClose} />
            <div className="space-y-2">
              <h3 className="text-lg font-semibold">Galería</h3>
              <GalleryManager slug={slug} />
            </div>
          </div>
        ) : (
          <ListSkeleton />
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function FeederDashboardPage() {
  useDocumentTitle("Panel de alimentador");
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "animales";
  const [editing, setEditing] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["dashboard", "feeder"], queryFn: dashboardApi.feeder });
  const animals = q.data?.animals ?? [];
  const goTab = (t: string) => setParams({ tab: t }, { replace: true });
  const noAnimals = (
    <EmptyState title="Primero registra un animal" action={<Button size="sm" onClick={() => goTab("registrar")}>Registrar animal</Button>} />
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Alimentador"
        title="Tu panel"
        description="Documenta cada comida y comprueba cada compra: así la comunidad confía y sigue ayudando."
        actions={<Button onClick={() => goTab("alimentacion")} variant="success"><Utensils /> Registrar comida</Button>}
      />
      {q.isLoading ? <CardGridSkeleton count={3} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatisticsCard icon={ArrowDownToLine} tone="primary" label="Te han desembolsado" value={formatMoney(q.data!.totals.disbursed)} />
          <StatisticsCard icon={Hourglass} tone="warning" label="Pendiente de comprobar" value={formatMoney(q.data!.totals.pending_receipts)} hint="Sube tus tickets" />
          <StatisticsCard icon={ReceiptText} tone="success" label="Gasto comprobado" value={formatMoney(q.data!.totals.documented)} />
          <StatisticsCard icon={Utensils} label="Comidas este mes" value={q.data!.totals.feedings_this_month} />
        </div>
      )}

      <Tabs value={tab} onValueChange={goTab}>
        <TabsList>
          <TabsTrigger value="animales">Mis animales</TabsTrigger>
          <TabsTrigger value="alimentacion">Alimentación</TabsTrigger>
          <TabsTrigger value="publicar">Publicar</TabsTrigger>
          <TabsTrigger value="gastos">Gastos</TabsTrigger>
          <TabsTrigger value="registrar">Registrar animal</TabsTrigger>
        </TabsList>

        <TabsContent value="animales">
          {q.isLoading ? <ListSkeleton /> : animals.length ? (
            <Card className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-3">Animal</th><th className="px-4 py-3">Este mes</th><th className="px-4 py-3">En plataforma</th>
                    <th className="px-4 py-3">Desembolsado</th><th className="px-4 py-3">Por comprobar</th><th className="px-4 py-3">Última comida</th><th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {animals.map((a) => (
                    <tr key={a.slug} className="border-t border-line">
                      <td className="px-4 py-3">
                        <Link to={`/animales/${a.slug}`} className="flex items-center gap-3 font-bold hover:underline">
                          {a.cover ? <img src={a.cover} alt="" className="size-10 rounded-full object-cover" /> : <SpeciesIcon species={a.species} className="size-6" />}
                          {a.name}
                        </Link>
                        {a.status !== "ACTIVE" && <Badge variant="warning" className="mt-1">{a.status === "PAUSED" ? "En pausa" : "Oculto"}</Badge>}
                      </td>
                      <td className="px-4 py-3">{formatMoney(a.raised_this_month)} <span className="text-xs text-muted">/ {formatMoney(a.monthly_goal, { compact: true })}</span></td>
                      <td className="px-4 py-3 font-semibold">{formatMoney(a.available_on_platform)}</td>
                      <td className="px-4 py-3">{formatMoney(a.disbursed)}</td>
                      <td className="px-4 py-3 font-semibold text-warning">{formatMoney(a.pending_receipts)}</td>
                      <td className="px-4 py-3 text-muted">{a.last_fed_at ? timeAgo(a.last_fed_at) : "—"}</td>
                      <td className="px-4 py-3"><Button size="sm" variant="ghost" onClick={() => setEditing(a.slug)}><Pencil /> Editar</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : noAnimals}
          <p className="mt-3 text-xs text-muted">
            «En plataforma» es lo recaudado que aún no se te ha entregado. Administración realiza los desembolsos y tú subes los comprobantes.
          </p>
        </TabsContent>

        <TabsContent value="alimentacion" className="space-y-6">
          {animals.length ? (
            <Card><CardHeader><CardTitle>Registrar una comida</CardTitle></CardHeader><CardContent><FoodLogForm animals={animals} /></CardContent></Card>
          ) : noAnimals}
          <section className="space-y-3">
            <h3 className="text-xl font-semibold">Últimas comidas</h3>
            {q.data?.recent_food_logs.length ? q.data.recent_food_logs.map((l) => <FoodLogCard key={l.id} log={l} showAnimal />) : <p className="text-muted">Aún no registras comidas.</p>}
          </section>
        </TabsContent>

        <TabsContent value="publicar">
          {animals.length ? (
            <Card><CardHeader><CardTitle>Nueva publicación</CardTitle><CardDescription>Fotos, videos e historias para quienes los siguen.</CardDescription></CardHeader>
              <CardContent><PostComposer animals={animals} /></CardContent></Card>
          ) : noAnimals}
        </TabsContent>

        <TabsContent value="gastos" className="space-y-6">
          {animals.length ? (
            <Card><CardHeader><CardTitle>Comprobar un gasto</CardTitle><CardDescription>Sube el ticket de la compra de alimento. Administración lo revisa antes de publicarlo.</CardDescription></CardHeader>
              <CardContent><ExpenseForm animals={animals} /></CardContent></Card>
          ) : noAnimals}
          <section className="space-y-3">
            <h3 className="text-xl font-semibold">Mis gastos</h3>
            {q.data?.expenses.length ? q.data.expenses.map((e) => <ExpenseCard key={e.id} expense={e} />) : <p className="text-muted">Aún no envías gastos.</p>}
          </section>
        </TabsContent>

        <TabsContent value="registrar">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><PlusCircle className="size-5" /> Registrar un animal</CardTitle>
              <CardDescription>Solo animales en situación de calle que alimentas regularmente. Recaudamos exclusivamente para su comida.</CardDescription>
            </CardHeader>
            <CardContent><AnimalForm onSaved={() => goTab("animales")} /></CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      {editing && <EditAnimalDialog slug={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
