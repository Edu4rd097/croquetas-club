import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { WifiOff } from "lucide-react";
import { ErrorBoundary, ListSkeleton } from "@/components/common";
import { useOnline } from "@/hooks";
import { Footer, MobileNavigation, ResponsiveSidebar, TopBar } from "./navigation";

function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-deep px-4 py-2 text-sm font-bold text-white">
      <WifiOff className="size-4" aria-hidden /> Sin conexión. Puedes seguir viendo lo que ya cargaste; las donaciones
      están desactivadas.
    </div>
  );
}

function PageFallback() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <ListSkeleton rows={5} />
    </div>
  );
}

/** Layout de la app: barra lateral en escritorio, barra superior y navegación inferior en móvil. */
export function AppShell() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh">
      <ResponsiveSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBanner />
        <TopBar />
        <main id="contenido" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-[calc(var(--mobile-nav-h)+2rem)] pt-6 sm:px-6 lg:pb-12">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <MobileNavigation />
    </div>
  );
}

/** Layout público (landing, legales, acceso): barra superior con navegación y pie de página. */
export function PublicLayout() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineBanner />
      <TopBar showNav />
      <main id="contenido" className="flex-1">
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
      <MobileNavigation />
    </div>
  );
}
