import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/hooks";

export default function OfflinePage() {
  const online = useOnline();
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <WifiOff className="size-12 text-muted" aria-hidden />
      <h1 className="text-3xl font-semibold">Sin conexión</h1>
      <p className="text-muted">
        Puedes seguir navegando lo que ya habías cargado. Las donaciones y pagos solo están disponibles con conexión a internet.
      </p>
      <Button onClick={() => window.location.assign("/")} disabled={!online}>
        {online ? "Volver a intentar" : "Esperando conexión…"}
      </Button>
    </div>
  );
}
