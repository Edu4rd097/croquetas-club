import { useRef, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ListSkeleton } from "@/components/common";
import { isVerifiedFeeder, roleHome, useAuthStore } from "@/stores/auth";
import type { Me } from "@/types/api";

/** Guardas de ruta: solo mejoran la experiencia. La autorización real la aplica el backend. */
export function RequireAuth({ children, check, deniedText }: {
  children: ReactNode;
  check?: (u: Me) => boolean;
  deniedText?: string;
}) {
  const { status, user } = useAuthStore();
  const location = useLocation();
  if (status === "loading") return <ListSkeleton rows={4} />;
  if (!user) return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />;
  if (check && !check(user)) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
        <ShieldAlert className="size-10 text-warning" aria-hidden />
        <h1 className="text-2xl font-semibold">Esta sección no está disponible para tu cuenta</h1>
        <p className="text-muted">{deniedText ?? "No tienes permisos para ver esta página."}</p>
        <Button asChild variant="outline">
          <Link to="/">Volver al inicio</Link>
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}

export const RequireFeeder = ({ children }: { children: ReactNode }) => (
  <RequireAuth
    check={isVerifiedFeeder}
    deniedText="Necesitas ser alimentador verificado. Puedes enviar tu solicitud desde Configuración."
  >
    {children}
  </RequireAuth>
);

export const RequireAdmin = ({ children }: { children: ReactNode }) => (
  <RequireAuth check={(u) => u.role === "ADMIN"}>{children}</RequireAuth>
);

export function GuestOnly({ children }: { children: ReactNode }) {
  const { status, user } = useAuthStore();
  // Solo redirige si ya había sesión al llegar; tras iniciar sesión aquí, la propia página decide a dónde ir.
  const hadSession = useRef<boolean | null>(null);
  if (hadSession.current === null && status !== "loading") hadSession.current = !!user;
  if (status === "loading") return <ListSkeleton rows={3} />;
  if (hadSession.current && user) return <Navigate to={roleHome(user)} replace />;
  return <>{children}</>;
}
