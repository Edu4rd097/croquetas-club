import { useParams, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PawPrint, Utensils } from "lucide-react";
import { AnimalProfileHeader } from "@/components/AnimalProfileHeader";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common";
import { ExpenseCard, FoodLogCard } from "@/components/food";
import { FinanceSummaryGrid, MovementsTable, SeriesChart } from "@/components/finance";
import { Card, CardContent, CardHeader, CardTitle, Skeleton } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlays";
import { Button } from "@/components/ui/button";
import { PostList } from "@/features/feed/PostList";
import { animalsApi, foodApi, publicApi } from "@/services";
import { ApiError } from "@/lib/api";
import { useDocumentTitle } from "@/hooks";
import { useState } from "react";

function FoodDiary({ slug }: { slug: string }) {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["food-logs", slug, page], queryFn: () => foodApi.list(slug, page), placeholderData: keepPreviousData });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.results.length) return <EmptyState icon={Utensils} title="Aún no hay comidas registradas" />;
  return (
    <div className="space-y-3">
      <ol className="relative space-y-3 border-l-2 border-mint pl-4">
        {q.data.results.map((l) => (
          <li key={l.id}>
            <FoodLogCard log={l} />
          </li>
        ))}
      </ol>
      <div className="flex justify-center gap-2">
        {q.data.previous && <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)}>Más recientes</Button>}
        {q.data.next && <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)}>Anteriores</Button>}
      </div>
    </div>
  );
}

function AnimalFinance({ slug }: { slug: string }) {
  const q = useQuery({ queryKey: ["transparency", slug], queryFn: () => publicApi.animalTransparency(slug) });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const t = q.data!;
  return (
    <div className="space-y-6">
      <FinanceSummaryGrid summary={t} scope="animal" />
      <Card>
        <CardHeader>
          <CardTitle>Últimos meses</CardTitle>
        </CardHeader>
        <CardContent>
          <SeriesChart series={t.series} height={240} />
        </CardContent>
      </Card>
      <section className="space-y-3">
        <h3 className="text-xl font-semibold">Movimientos</h3>
        {t.movements.length ? <MovementsTable movements={t.movements} /> : <p className="text-muted">Sin movimientos todavía.</p>}
      </section>
      <section className="space-y-3">
        <h3 className="text-xl font-semibold">Comprobantes de compra</h3>
        {t.evidence.length ? t.evidence.map((e) => <ExpenseCard key={e.id} expense={e} />) : (
          <p className="text-muted">Todavía no hay gastos comprobados.</p>
        )}
      </section>
    </div>
  );
}

export default function AnimalPage() {
  const { slug = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "publicaciones";
  const q = useQuery({ queryKey: ["animal", slug], queryFn: () => animalsApi.get(slug) });
  useDocumentTitle(q.data?.name ?? "Animalito");

  if (q.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="aspect-[16/9] max-h-[26rem] w-full" />
        <Skeleton className="h-10 w-1/3" />
      </div>
    );
  if (q.isError) {
    if (q.error instanceof ApiError && q.error.status === 404)
      return <EmptyState icon={PawPrint} title="Este perfil no existe o ya no está disponible" />;
    return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  }
  const a = q.data!;

  return (
    <div className="space-y-6">
      <AnimalProfileHeader animal={a} />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          <Tabs value={tab} onValueChange={(v) => setParams(v === "publicaciones" ? {} : { tab: v }, { replace: true })}>
            <TabsList>
              <TabsTrigger value="publicaciones">Publicaciones</TabsTrigger>
              <TabsTrigger value="diario">Diario de alimentación</TabsTrigger>
              <TabsTrigger value="transparencia">Transparencia</TabsTrigger>
            </TabsList>
            <TabsContent value="publicaciones">
              <PostList animal={a.slug} emptyText={`${a.name} todavía no tiene publicaciones.`} />
            </TabsContent>
            <TabsContent value="diario">
              <FoodDiary slug={a.slug} />
            </TabsContent>
            <TabsContent value="transparencia">
              <AnimalFinance slug={a.slug} />
            </TabsContent>
          </Tabs>
        </div>
        <aside className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Su historia</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-line leading-relaxed text-ink/85">{a.story}</p>
            </CardContent>
          </Card>
          {a.photos.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Galería</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-2">
                {a.photos.map((p) => (
                  <a key={p.id} href={p.image} target="_blank" rel="noreferrer" title={p.caption}>
                    <img src={p.image} alt={p.caption || `Foto de ${a.name}`} loading="lazy" className="aspect-square w-full rounded-[var(--cc-radius-sm)] object-cover" />
                  </a>
                ))}
              </CardContent>
            </Card>
          )}
          <p className="px-1 text-xs text-muted">
            Croquetas Club financia exclusivamente la alimentación de {a.name}. No recauda para tratamientos médicos,
            rescates ni adopciones.
          </p>
        </aside>
      </div>
    </div>
  );
}
