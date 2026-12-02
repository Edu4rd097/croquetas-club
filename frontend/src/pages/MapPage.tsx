import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Circle, MapContainer, Popup, TileLayer } from "react-leaflet";
import { ShieldCheck } from "lucide-react";
import { ErrorState, PageHeader } from "@/components/common";
import { Progress, Skeleton } from "@/components/ui/primitives";
import { MX_CENTER, TILE_ATTRIBUTION, TILE_URL } from "@/features/map/LocationPicker";
import { animalsApi } from "@/services";
import { useDocumentTitle } from "@/hooks";

export default function MapPage() {
  useDocumentTitle("Mapa");
  const q = useQuery({ queryKey: ["animals", "map"], queryFn: animalsApi.map });
  const points = q.data ?? [];
  const center: [number, number] = points.length
    ? [points.reduce((s, p) => s + Number(p.lat), 0) / points.length, points.reduce((s, p) => s + Number(p.lng), 0) / points.length]
    : MX_CENTER;

  return (
    <div>
      <PageHeader eyebrow="Mapa" title="¿Dónde comen?" description="Zonas aproximadas donde viven los animalitos." />
      <p className="mb-4 flex items-center gap-2 rounded-[var(--cc-radius-md)] bg-mint/50 px-4 py-3 text-sm font-semibold text-deep">
        <ShieldCheck className="size-5 shrink-0" aria-hidden /> Para protegerlos mostramos ubicaciones aproximadas (radio de ~1 km), nunca la exacta.
      </p>
      {q.isLoading ? (
        <Skeleton className="h-[60vh] w-full" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <MapContainer key={points.length} center={center} zoom={points.length ? 6 : 5} className="h-[65vh] w-full shadow-sm">
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
          {points.map((p) => (
            <Circle
              key={p.slug}
              center={[Number(p.lat), Number(p.lng)]}
              radius={800}
              pathOptions={{ color: p.species === "DOG" ? "#F49B45" : "#438B68", fillOpacity: 0.35, weight: 2 }}
            >
              <Popup>
                <div className="w-48 space-y-2 font-sans">
                  {p.cover && <img src={p.cover} alt={p.name} className="aspect-[4/3] w-full rounded-lg object-cover" />}
                  <p className="text-base font-bold">{p.name}</p>
                  <p className="text-xs text-muted">{p.area}, {p.city}</p>
                  <Progress value={p.progress} label={`Meta del mes ${p.progress}%`} />
                  <Link to={`/animales/${p.slug}`} className="block text-sm font-bold text-ink underline">Ver perfil</Link>
                </div>
              </Popup>
            </Circle>
          ))}
        </MapContainer>
      )}
      <div className="mt-3 flex gap-4 text-sm font-semibold text-muted">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-primary" /> Perros</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-success" /> Gatos</span>
      </div>
    </div>
  );
}
