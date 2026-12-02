import * as React from "react";
import { AlertTriangle, FlaskConical, type LucideIcon, PawPrint, RefreshCw } from "lucide-react";
import { Badge, Card, Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

export function DemoBadge({ show = true, className }: { show?: boolean; className?: string }) {
  if (!show) return null;
  return (
    <Badge
      variant="outline"
      className={cn("border-dashed bg-ice/90 text-[0.65rem] uppercase tracking-wider", className)}
      title="Información de demostración, no corresponde a un animal ni a una persona real."
    >
      <FlaskConical aria-hidden /> Demo
    </Badge>
  );
}

export function EmptyState({
  icon: Icon = PawPrint,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-[var(--cc-radius-lg)] border border-dashed border-line-strong bg-surface/60 px-6 py-12 text-center", className)}>
      <span className="flex size-14 items-center justify-center rounded-full bg-sand/70 text-ink">
        <Icon className="size-7" aria-hidden />
      </span>
      <h3 className="text-lg font-semibold">{title}</h3>
      {description && <p className="max-w-sm text-sm text-muted">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof ApiError ? error.message : "No pudimos cargar esta sección.";
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--cc-radius-lg)] border border-danger/30 bg-danger-soft px-6 py-10 text-center">
      <AlertTriangle className="size-8 text-danger" aria-hidden />
      <p className="font-semibold text-ink">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw /> Reintentar
        </Button>
      )}
    </div>
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="overflow-hidden">
          <Skeleton className="aspect-[4/3] rounded-none" />
          <div className="space-y-3 p-5">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-2.5 w-full" />
          </div>
        </Card>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: string;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-extrabold uppercase tracking-widest text-primary">{eyebrow}</p>}
        <h1 className="text-3xl font-semibold text-ink sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

interface EBState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode; fallback?: React.ReactNode }, EBState> {
  state: EBState = { error: null };

  static getDerivedStateFromError(error: Error): EBState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("UI error", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        this.props.fallback ?? (
          <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-20 text-center">
            <AlertTriangle className="size-10 text-danger" aria-hidden />
            <h2 className="text-2xl font-semibold">Algo se rompió por aquí</h2>
            <p className="text-muted">Ya registramos el problema. Recarga la página para continuar.</p>
            <Button onClick={() => window.location.reload()}>
              <RefreshCw /> Recargar
            </Button>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
