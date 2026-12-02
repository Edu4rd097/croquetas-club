import { useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, FlaskConical, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { ErrorState, ListSkeleton } from "@/components/common";
import { donationsApi } from "@/services";
import { ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { useDocumentTitle, useOnline } from "@/hooks";

/** Simula la pantalla de una pasarela externa. El resultado vuelve al backend como webhook firmado. */
export default function SandboxCheckoutPage() {
  useDocumentTitle("Pasarela de prueba");
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const online = useOnline();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const token = params.get("t") ?? "";
  const payment = useQuery({ queryKey: ["payment", id], queryFn: () => donationsApi.payment(Number(id)) });

  const complete = async (outcome: "approve" | "reject") => {
    setBusy(outcome);
    try {
      const updated = await donationsApi.sandboxComplete(Number(id), outcome, token);
      qc.setQueryData(["payment", id], updated);
      navigate(`/checkout/resultado/${id}`, { replace: true });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "No se pudo procesar.");
      setBusy(null);
    }
  };

  if (payment.isLoading) return <ListSkeleton rows={3} />;
  if (payment.isError) return <ErrorState error={payment.error} />;
  const p = payment.data!;
  if (p.status !== "PENDING") return <Navigate to={`/checkout/resultado/${id}`} replace />;

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="mb-4 flex items-center gap-2 rounded-[var(--cc-radius-md)] border-2 border-dashed border-warning bg-warning-soft px-4 py-3 text-sm font-bold text-warning">
        <FlaskConical className="size-5 shrink-0" aria-hidden />
        Pasarela de prueba — no se cobra dinero real
      </div>
      <Card className="space-y-5 p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-full bg-deep text-white">
            <CreditCard className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-sm text-muted">Sandbox Croquetas Pay</p>
            <p className="font-bold">Pago #{p.id}</p>
          </div>
        </div>
        <dl className="space-y-2 rounded-[var(--cc-radius-md)] bg-surface-muted p-4 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Destino</dt><dd className="font-bold">{p.target_label}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Concepto</dt><dd className="font-bold">Alimentación{p.interval ? (p.interval === "WEEKLY" ? " · semanal" : " · mensual") : ""}</dd></div>
          <div className="flex justify-between text-base"><dt className="text-muted">Total</dt><dd className="font-display text-xl font-semibold">{formatMoney(p.amount)} {p.currency}</dd></div>
        </dl>
        <p className="text-xs text-muted">
          En producción aquí verías la pantalla de Mercado Pago. Elige el resultado que quieres simular; la confirmación llega al
          servidor como una notificación firmada, igual que con una pasarela real.
        </p>
        <div className="grid gap-2">
          <Button variant="success" size="lg" disabled={!online || !token} loading={busy === "approve"} onClick={() => complete("approve")}>
            Aprobar pago de prueba
          </Button>
          <Button variant="outline" disabled={!online || !token} loading={busy === "reject"} onClick={() => complete("reject")}>
            <X /> Rechazar pago
          </Button>
        </div>
        {!token && <p className="text-sm font-semibold text-danger">Este enlace de pago está incompleto.</p>}
      </Card>
    </div>
  );
}
