import { useState } from "react";
import { Flag } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/primitives";
import { reportsApi } from "@/services";
import { ApiError } from "@/lib/api";
import { useRequireAuth } from "@/hooks";
import type { ReportReason, ReportTarget } from "@/types/api";

const REASONS: { value: ReportReason; label: string }[] = [
  { value: "OUT_OF_SCOPE", label: "Pide dinero para algo que no es alimentación" },
  { value: "FRAUD", label: "Posible fraude" },
  { value: "ABUSE", label: "Maltrato o contenido violento" },
  { value: "PRIVACY", label: "Revela datos personales o ubicación exacta" },
  { value: "SPAM", label: "Spam" },
  { value: "OFFENSIVE", label: "Ofensivo" },
  { value: "OTHER", label: "Otro" },
];

export function ReportButton({
  targetType,
  targetId,
  label = "Reportar",
  variant = "ghost",
}: {
  targetType: ReportTarget;
  targetId: number;
  label?: string;
  variant?: "ghost" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("OUT_OF_SCOPE");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const requireAuth = useRequireAuth();

  const submit = async () => {
    setSending(true);
    try {
      await reportsApi.create(targetType, targetId, reason, details);
      toast.success("Gracias. El equipo de moderación lo revisará.");
      setOpen(false);
      setDetails("");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "No se pudo enviar el reporte.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant={variant} size="sm" onClick={() => requireAuth(() => setOpen(true))}>
        <Flag /> {label}
      </Button>
      <DialogContent title="Reportar contenido" description="Ayúdanos a mantener la comunidad segura y enfocada en la alimentación." side="sheet">
        <div className="space-y-4">
          <Field label="Motivo" htmlFor="report-reason">
            <Select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Detalles (opcional)" htmlFor="report-details">
            <Textarea id="report-details" maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button variant="danger" loading={sending} onClick={submit}>
              Enviar reporte
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
