import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BellRing, Camera, CheckCircle2, Clock, XCircle } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Switch, Textarea } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlays";
import { meApi, notificationsApi } from "@/services";
import { ApiError } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth";
import { useDocumentTitle } from "@/hooks";
import type { Profile } from "@/types/api";

function useRefreshMe() {
  const setUser = useAuthStore((s) => s.setUser);
  return async () => setUser(await meApi.get());
}

function ProfileTab() {
  const user = useAuthStore((s) => s.user)!;
  const refreshMe = useRefreshMe();
  const [name, setName] = useState(user.display_name);
  const [bio, setBio] = useState(user.profile?.bio ?? "");
  const [city, setCity] = useState(user.profile?.city ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      if (name.trim() !== user.display_name) await meApi.update(name.trim());
      await meApi.updateProfile({ bio, city });
      await refreshMe();
      toast.success("Perfil actualizado");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.append("avatar", file);
    try {
      await meApi.uploadAvatar(form);
      await refreshMe();
      toast.success("Foto actualizada");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.fieldError("avatar") ?? e.message : "No se pudo subir la foto.");
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>Tu perfil</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar name={user.display_name} src={user.profile?.avatar} className="size-20" />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-strong px-4 py-2 text-sm font-bold hover:bg-surface-muted">
            <Camera className="size-4" /> Cambiar foto
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => uploadAvatar(e.target.files?.[0])} />
          </label>
        </div>
        <Field label="Nombre para mostrar" htmlFor="s-name"><Input id="s-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Correo" htmlFor="s-email" hint="El correo no se puede cambiar por ahora."><Input id="s-email" value={user.email} disabled /></Field>
        <Field label="Ciudad" htmlFor="s-city"><Input id="s-city" maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} /></Field>
        <Field label="Sobre ti" htmlFor="s-bio"><Textarea id="s-bio" maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} /></Field>
        <Button onClick={save} loading={saving} disabled={name.trim().length < 2}>Guardar cambios</Button>
      </CardContent>
    </Card>
  );
}

const PREFS: { key: keyof Profile; label: string; hint: string }[] = [
  { key: "notify_posts", label: "Nuevas publicaciones", hint: "Cuando un animal que sigues publica algo." },
  { key: "notify_food_logs", label: "Alimentaciones", hint: "Cuando registran una comida de un animal que sigues." },
  { key: "notify_donations", label: "Donaciones", hint: "Donaciones recibidas por tus animales (alimentadores)." },
  { key: "notify_comments", label: "Comentarios", hint: "Respuestas a tus publicaciones." },
  { key: "public_supporter", label: "Aparecer como padrino o madrina", hint: "Mostrar tu nombre en los perfiles de los animales que apoyas." },
];

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function PushToggle() {
  const config = useQuery({ queryKey: ["push-config"], queryFn: notificationsApi.pushConfig });
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const supported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;

  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => setSubscribed(!!s)).catch(() => undefined);
  }, [supported]);

  if (!config.data?.enabled || !supported) return null;

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (on) {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") throw new Error("Permiso denegado");
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(config.data!.public_key) });
        await notificationsApi.subscribePush(sub.toJSON());
      } else {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await notificationsApi.unsubscribePush(sub.toJSON());
          await sub.unsubscribe();
        }
      }
      setSubscribed(on);
      toast.success(on ? "Notificaciones push activadas" : "Notificaciones push desactivadas");
    } catch {
      toast.error("No se pudieron cambiar las notificaciones push.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-4 rounded-[var(--cc-radius-md)] bg-mint/40 p-4">
      <div className="flex items-center gap-3">
        <BellRing className="size-5 text-deep" aria-hidden />
        <div>
          <p className="font-bold">Notificaciones en este dispositivo</p>
          <p className="text-xs text-muted">Recibe avisos aunque la app esté cerrada.</p>
        </div>
      </div>
      <Switch checked={subscribed} disabled={busy} onCheckedChange={toggle} aria-label="Notificaciones push" />
    </div>
  );
}

function NotificationsTab() {
  const user = useAuthStore((s) => s.user)!;
  const refreshMe = useRefreshMe();
  const update = useMutation({
    mutationFn: (patch: Partial<Profile>) => meApi.updateProfile(patch),
    onSuccess: () => refreshMe(),
    onError: () => toast.error("No se pudo guardar la preferencia."),
  });
  return (
    <Card>
      <CardHeader><CardTitle>Notificaciones y privacidad</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <PushToggle />
        {PREFS.map((p) => (
          <div key={p.key} className="flex items-center justify-between gap-4 border-b border-line pb-4 last:border-0">
            <div>
              <p className="font-bold">{p.label}</p>
              <p className="text-sm text-muted">{p.hint}</p>
            </div>
            <Switch
              checked={Boolean(user.profile?.[p.key])}
              onCheckedChange={(v) => update.mutate({ [p.key]: v })}
              aria-label={p.label}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

const passwordSchema = z
  .object({ current: z.string().min(1, "Requerida."), next: z.string().min(10, "Mínimo 10 caracteres."), confirm: z.string() })
  .refine((v) => v.next === v.confirm, { path: ["confirm"], message: "No coincide." });

function SecurityTab() {
  const clear = useAuthStore((s) => s.clear);
  const { register, handleSubmit, formState, reset, setError } = useForm<z.infer<typeof passwordSchema>>({ resolver: zodResolver(passwordSchema) });
  const onSubmit = handleSubmit(async (v) => {
    try {
      await meApi.changePassword(v.current, v.next);
      reset();
      toast.success("Contraseña actualizada. Vuelve a iniciar sesión.");
      clear();
    } catch (e) {
      if (e instanceof ApiError) {
        setError("current", { message: e.fieldError("current_password") });
        setError("next", { message: e.fieldError("new_password") });
        if (!e.fieldError("current_password") && !e.fieldError("new_password")) toast.error(e.message);
      }
    }
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cambiar contraseña</CardTitle>
        <CardDescription>Al cambiarla se cierran todas tus sesiones abiertas.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="max-w-sm space-y-4" noValidate>
          <Field label="Contraseña actual" htmlFor="pw-c" error={formState.errors.current?.message}><Input id="pw-c" type="password" autoComplete="current-password" {...register("current")} /></Field>
          <Field label="Nueva contraseña" htmlFor="pw-n" error={formState.errors.next?.message}><Input id="pw-n" type="password" autoComplete="new-password" {...register("next")} /></Field>
          <Field label="Confirma la nueva" htmlFor="pw-r" error={formState.errors.confirm?.message}><Input id="pw-r" type="password" autoComplete="new-password" {...register("confirm")} /></Field>
          <Button type="submit" loading={formState.isSubmitting}>Actualizar contraseña</Button>
        </form>
      </CardContent>
    </Card>
  );
}

const feederSchema = z.object({
  full_name: z.string().trim().min(3, "Escribe tu nombre completo.").max(120),
  phone: z.string().trim().refine((v) => { const d = v.replace(/\D/g, ""); return d.length >= 10 && d.length <= 13; }, "Teléfono inválido."),
  city: z.string().trim().min(2, "Requerida.").max(80),
  area_description: z.string().trim().min(5, "Describe la zona general.").max(200),
  motivation: z.string().trim().min(30, "Cuéntanos un poco más (mínimo 30 caracteres).").max(1500),
  animals_estimate: z.coerce.number().int().min(1, "Mínimo 1.").max(200),
});

function FeederTab() {
  const user = useAuthStore((s) => s.user)!;
  const qc = useQueryClient();
  const refreshMe = useRefreshMe();
  const app = user.feeder_application;
  const { register, handleSubmit, formState } = useForm<z.infer<typeof feederSchema>>({
    resolver: zodResolver(feederSchema),
    defaultValues: { animals_estimate: 1 },
  });
  const onSubmit = handleSubmit(async (v) => {
    try {
      await meApi.applyFeeder(v);
      await refreshMe();
      qc.invalidateQueries();
      toast.success("Solicitud enviada. Te avisaremos cuando la revisemos.");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "No se pudo enviar.");
    }
  });

  if (user.role === "ADMIN") return <Card className="p-6 text-muted">Las cuentas de administración no necesitan verificación.</Card>;
  if (user.feeder_verified)
    return (
      <Card className="flex items-center gap-3 p-6">
        <CheckCircle2 className="size-8 text-success" /> <p className="font-bold">Eres alimentador verificado. ¡Gracias por alimentarlos!</p>
      </Card>
    );

  const pending = app?.status === "PENDING";
  return (
    <Card>
      <CardHeader>
        <CardTitle>Quiero ser alimentador</CardTitle>
        <CardDescription>
          Si ya alimentas perros o gatos en tu colonia, solicita tu verificación para crearles un perfil y recibir apoyo para su
          comida. Solo financiamos alimentación.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {app && (
          <div className="flex items-center gap-3 rounded-[var(--cc-radius-md)] bg-surface-muted p-4">
            {app.status === "PENDING" ? <Clock className="size-6 text-warning" /> : app.status === "APPROVED" ? <CheckCircle2 className="size-6 text-success" /> : <XCircle className="size-6 text-danger" />}
            <div>
              <p className="font-bold">
                Solicitud del {formatDate(app.created_at)}:{" "}
                <Badge variant={app.status === "PENDING" ? "warning" : app.status === "APPROVED" ? "success" : "danger"}>
                  {app.status === "PENDING" ? "En revisión" : app.status === "APPROVED" ? "Aprobada" : "Rechazada"}
                </Badge>
              </p>
              {app.review_notes && <p className="text-sm text-muted">{app.review_notes}</p>}
            </div>
          </div>
        )}
        {!pending && (
          <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
            <Field label="Nombre completo" htmlFor="f-name" error={formState.errors.full_name?.message}><Input id="f-name" {...register("full_name")} /></Field>
            <Field label="Teléfono" htmlFor="f-phone" error={formState.errors.phone?.message}><Input id="f-phone" type="tel" inputMode="tel" {...register("phone")} /></Field>
            <Field label="Ciudad" htmlFor="f-city" error={formState.errors.city?.message}><Input id="f-city" {...register("city")} /></Field>
            <Field label="¿Cuántos animales alimentas?" htmlFor="f-n" error={formState.errors.animals_estimate?.message}><Input id="f-n" type="number" min={1} {...register("animals_estimate")} /></Field>
            <Field className="sm:col-span-2" label="Zona general donde alimentas" htmlFor="f-area" hint="Colonia o referencia general. Nunca una dirección exacta." error={formState.errors.area_description?.message}>
              <Input id="f-area" {...register("area_description")} />
            </Field>
            <Field className="sm:col-span-2" label="Cuéntanos tu historia" htmlFor="f-mot" error={formState.errors.motivation?.message}>
              <Textarea id="f-mot" {...register("motivation")} />
            </Field>
            <div className="sm:col-span-2"><Button type="submit" loading={formState.isSubmitting}>Enviar solicitud</Button></div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  useDocumentTitle("Configuración");
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "perfil";
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Cuenta" title="Configuración" />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="perfil">Perfil</TabsTrigger>
          <TabsTrigger value="notificaciones">Notificaciones</TabsTrigger>
          <TabsTrigger value="seguridad">Seguridad</TabsTrigger>
          <TabsTrigger value="alimentador">Alimentador</TabsTrigger>
        </TabsList>
        <TabsContent value="perfil"><ProfileTab /></TabsContent>
        <TabsContent value="notificaciones"><NotificationsTab /></TabsContent>
        <TabsContent value="seguridad"><SecurityTab /></TabsContent>
        <TabsContent value="alimentador"><FeederTab /></TabsContent>
      </Tabs>
    </div>
  );
}
