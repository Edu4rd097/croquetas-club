import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocation, useNavigate } from "react-router-dom";
import { HandHeart, Lock, ShieldCheck, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, Field, Input, Textarea } from "@/components/ui/primitives";
import { donationSchema, type DonationValues } from "@/features/donations/schema";
import { donationsApi } from "@/services";
import { ApiError } from "@/lib/api";
import { formatMoney, isValidAmount } from "@/lib/money";
import { cn, newIdempotencyKey } from "@/lib/utils";
import { useOnline } from "@/hooks";
import { useAuthStore } from "@/stores/auth";

const FREQUENCIES = [
  { value: "ONCE", label: "Una vez" },
  { value: "WEEKLY", label: "Cada semana" },
  { value: "MONTHLY", label: "Cada mes" },
] as const;

/** Formulario de donación. Nunca confirma pagos: solo abre el checkout de la pasarela. */
export function DonationCard({ animalSlug, targetName }: { animalSlug: string | null; targetName: string }) {
  const online = useOnline();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const config = useQuery({ queryKey: ["donations", "config"], queryFn: donationsApi.config, staleTime: 10 * 60_000 });
  const schema = useMemo(() => donationSchema(config.data?.min, config.data?.max), [config.data]);
  const [custom, setCustom] = useState(false);
  // Una clave por intento de checkout: si el usuario reintenta tras un error de red, el backend no duplica el cobro.
  const keyRef = useRef<{ key: string; fingerprint: string } | null>(null);

  const { register, handleSubmit, watch, setValue, formState } = useForm<DonationValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: "100", frequency: "ONCE", message: "", anonymous: false },
  });
  const amount = watch("amount");
  const frequency = watch("frequency");
  const suggested = config.data?.suggested_amounts ?? ["20", "50", "100", "150", "250"];

  const onSubmit = async (v: DonationValues) => {
    if (!online) return;
    if (!user) {
      navigate("/entrar", { state: { from: location.pathname } });
      return;
    }
    const fingerprint = `${animalSlug}|${v.amount}|${v.frequency}`;
    if (!keyRef.current || keyRef.current.fingerprint !== fingerprint) {
      keyRef.current = { key: newIdempotencyKey(), fingerprint };
    }
    try {
      const checkout = await donationsApi.start(
        {
          animal: animalSlug,
          amount: v.amount,
          interval: v.frequency === "ONCE" ? null : v.frequency,
          message: v.message,
          anonymous: v.anonymous,
        },
        keyRef.current.key,
      );
      const url = new URL(checkout.checkout_url, window.location.origin);
      if (url.origin === window.location.origin) navigate(url.pathname + url.search);
      else window.location.assign(checkout.checkout_url); // pasarela externa (Mercado Pago)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "No se pudo iniciar el pago.");
    }
  };

  return (
    <Card className="p-5 sm:p-7">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold">Ayuda a {targetName}</h2>
          {config.data?.sandbox && (
            <Badge variant="warning">
              <Lock /> Modo de prueba: no se cobra dinero real
            </Badge>
          )}
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-bold">Frecuencia</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup">
            {FREQUENCIES.map((f) => (
              <button
                key={f.value}
                type="button"
                role="radio"
                aria-checked={frequency === f.value}
                onClick={() => setValue("frequency", f.value)}
                className={cn(
                  "rounded-[var(--cc-radius-md)] border px-3 py-3 text-sm font-bold transition-colors",
                  frequency === f.value ? "border-primary bg-primary/15" : "border-line-strong bg-surface hover:bg-surface-muted",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-bold">Monto (MXN)</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {suggested.map((s) => {
              const value = String(Number(s));
              const active = !custom && amount === value;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setCustom(false);
                    setValue("amount", value, { shouldValidate: true });
                  }}
                  className={cn(
                    "rounded-[var(--cc-radius-md)] border py-3 font-display text-lg font-semibold transition-colors",
                    active ? "border-success bg-success text-white" : "border-line-strong bg-surface hover:bg-surface-muted",
                  )}
                >
                  ${value}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={custom}
              onClick={() => {
                setCustom(true);
                setValue("amount", "");
              }}
              className={cn(
                "rounded-[var(--cc-radius-md)] border py-3 text-sm font-bold transition-colors",
                custom ? "border-success bg-success-soft" : "border-line-strong bg-surface hover:bg-surface-muted",
              )}
            >
              Otro
            </button>
          </div>
          {custom && (
            <Field label="Monto personalizado" htmlFor="amount" className="mt-3" error={formState.errors.amount?.message}
              hint={`Entre ${formatMoney(config.data?.min ?? "10")} y ${formatMoney(config.data?.max ?? "10000")}`}>
              <Input id="amount" inputMode="decimal" placeholder="Ej. 75" aria-invalid={!!formState.errors.amount} {...register("amount")} />
            </Field>
          )}
          {!custom && formState.errors.amount && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{formState.errors.amount.message}</p>}
        </fieldset>

        <Field label="Mensaje (opcional)" htmlFor="message" error={formState.errors.message?.message}>
          <Textarea id="message" maxLength={200} placeholder="Unas palabras para quien le da de comer" className="min-h-20" {...register("message")} />
        </Field>
        <label className="flex items-center gap-3 text-sm font-semibold">
          <input type="checkbox" className="size-4 accent-[var(--cc-green)]" {...register("anonymous")} />
          Donar de forma anónima
        </label>

        {!online && (
          <p role="alert" className="flex items-center gap-2 rounded-[var(--cc-radius-sm)] bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">
            <WifiOff className="size-4" /> Sin conexión: los pagos solo se pueden hacer en línea.
          </p>
        )}

        <Button type="submit" variant="success" size="lg" className="w-full" loading={formState.isSubmitting} disabled={!online}>
          <HandHeart />
          {amount && isValidAmount(amount) && !formState.errors.amount ? `Donar ${formatMoney(amount)}` : "Donar"}
          {frequency === "WEEKLY" ? " cada semana" : frequency === "MONTHLY" ? " cada mes" : ""}
        </Button>
        <p className="flex items-start gap-2 text-xs text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          El pago se procesa en la pasarela y se confirma solo cuando ella nos lo notifica. Tu aportación se usa
          exclusivamente para alimentación y no es deducible de impuestos.
        </p>
      </form>
    </Card>
  );
}
