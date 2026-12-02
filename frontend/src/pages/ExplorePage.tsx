import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Cat, Dog, PawPrint, Search, SearchX } from "lucide-react";
import { AnimalCard } from "@/components/animals";
import { CardGridSkeleton, EmptyState, ErrorState, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/primitives";
import { animalsApi, type AnimalFilters } from "@/services";
import { cn } from "@/lib/utils";
import { useDocumentTitle } from "@/hooks";

const SPECIES = [
  { value: "", label: "Todos", icon: PawPrint },
  { value: "DOG", label: "Perros", icon: Dog },
  { value: "CAT", label: "Gatos", icon: Cat },
] as const;

export default function ExplorePage() {
  useDocumentTitle("Explorar");
  const [params, setParams] = useSearchParams();
  const filters: AnimalFilters = {
    species: (params.get("species") as AnimalFilters["species"]) || "",
    city: params.get("city") || "",
    q: params.get("q") || "",
    needs_sponsors: params.get("needs_sponsors") === "1",
    ordering: (params.get("ordering") as AnimalFilters["ordering"]) || "recent",
    page: Number(params.get("page") || 1),
  };
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!("page" in patch)) next.delete("page");
    setParams(next, { replace: true });
  };

  const cities = useQuery({ queryKey: ["animals", "cities"], queryFn: animalsApi.cities, staleTime: 5 * 60_000 });
  const list = useQuery({
    queryKey: ["animals", "list", filters],
    queryFn: () => animalsApi.list(filters),
    placeholderData: keepPreviousData,
  });
  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.count / 12)) : 1;

  return (
    <div>
      <PageHeader
        eyebrow="Explorador"
        title="Conoce a los animalitos"
        description="Perros y gatos en situación de calle que alguien de la comunidad alimenta cada día."
      />

      <div className="mb-6 space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Especie">
          {SPECIES.map((s) => (
            <Button
              key={s.value}
              variant={filters.species === s.value ? "primary" : "outline"}
              size="sm"
              aria-pressed={filters.species === s.value}
              onClick={() => set({ species: s.value || null })}
            >
              <s.icon /> {s.label}
            </Button>
          ))}
          <Button
            variant={filters.needs_sponsors ? "success" : "outline"}
            size="sm"
            aria-pressed={filters.needs_sponsors}
            onClick={() => set({ needs_sponsors: filters.needs_sponsors ? null : "1" })}
          >
            Necesitan padrinos
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <form
            className="relative"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new FormData(e.currentTarget).get("q") as string;
              set({ q: q.trim() || null });
            }}
          >
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input key={filters.q} name="q" defaultValue={filters.q} placeholder="Buscar por nombre, historia o colonia" className="pl-10" aria-label="Buscar" />
          </form>
          <Select aria-label="Ciudad" value={filters.city} onChange={(e) => set({ city: e.target.value || null })}>
            <option value="">Todas las ciudades</option>
            {cities.data?.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Select aria-label="Ordenar" value={filters.ordering} onChange={(e) => set({ ordering: e.target.value })}>
            <option value="recent">Más recientes</option>
            <option value="least_sponsored">Menos patrocinados</option>
            <option value="needs_most">Más lejos de su meta</option>
            <option value="most_followed">Más seguidos</option>
          </Select>
        </div>
      </div>

      {list.isLoading ? (
        <CardGridSkeleton />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.data && list.data.results.length > 0 ? (
        <>
          <p className="mb-4 text-sm font-semibold text-muted">{list.data.count} animalitos</p>
          <div className={cn("grid gap-5 sm:grid-cols-2 lg:grid-cols-3", list.isFetching && "opacity-70")}>
            {list.data.results.map((a) => (
              <AnimalCard key={a.id} animal={a} />
            ))}
          </div>
          {totalPages > 1 && (
            <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Paginación">
              <Button variant="outline" size="sm" disabled={!list.data.previous} onClick={() => set({ page: String((filters.page ?? 1) - 1) })}>
                Anterior
              </Button>
              <span className="text-sm font-semibold text-muted">
                Página {filters.page} de {totalPages}
              </span>
              <Button variant="outline" size="sm" disabled={!list.data.next} onClick={() => set({ page: String((filters.page ?? 1) + 1) })}>
                Siguiente
              </Button>
            </nav>
          )}
        </>
      ) : (
        <EmptyState
          icon={SearchX}
          title="No encontramos animalitos con esos filtros"
          action={
            <Button variant="outline" size="sm" onClick={() => setParams({})}>
              Limpiar filtros
            </Button>
          }
        />
      )}
    </div>
  );
}
