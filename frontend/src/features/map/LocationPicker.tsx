import { useEffect } from "react";
import { Circle, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { LatLngExpression } from "leaflet";

export const MX_CENTER: [number, number] = [23.6345, -102.5528];
export const TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

function Recenter({ center }: { center: LatLngExpression | null }) {
  const map = useMap();
  useEffect(() => {
    if (center) map.setView(center, Math.max(map.getZoom(), 13));
  }, [center, map]);
  return null;
}

/** Selector de zona: el servidor redondea a ~1 km, aquí solo se muestra un círculo amplio. */
export function LocationPicker({
  value,
  onChange,
}: {
  value: { lat: number; lng: number } | null;
  onChange: (v: { lat: number; lng: number }) => void;
}) {
  const center: [number, number] | null = value ? [value.lat, value.lng] : null;
  return (
    <div className="space-y-1.5">
      <MapContainer center={center ?? MX_CENTER} zoom={center ? 13 : 5} className="h-64 w-full" scrollWheelZoom={false}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <ClickHandler onPick={(lat, lng) => onChange({ lat, lng })} />
        <Recenter center={center} />
        {center && <Circle center={center} radius={700} pathOptions={{ color: "#F49B45", fillOpacity: 0.25 }} />}
      </MapContainer>
      <p className="text-xs text-muted">
        Toca el mapa en la zona general donde vive. Guardamos solo una ubicación aproximada (~1 km); nunca la exacta.
      </p>
    </div>
  );
}
