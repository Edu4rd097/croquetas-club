import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { LocationPicker } from "@/features/map/LocationPicker";
import { animalsApi, feedApi, foodApi } from "@/services";
import { ApiError } from "@/lib/api";
import { isValidAmount, toCents } from "@/lib/money";
import type { AnimalCard, AnimalDetail } from "@/types/api";

const money = (min: string, max: string, label = "Monto") =>
  z.string().trim().refine(isValidAmount, `${label} inválido.`)
    .refine((v) => !isValidAmount(v) || (toCents(v) >= toCents(min) && toCents(v) <= toCents(max)), `${label} entre $${min} y $${max}.`);

function applyServerErrors(e: unknown, setError: (k: never, v: { message: string }) => void, fields: string[]) {
  if (!(e instanceof ApiError)) return toast.error("No se pudo guardar.");
  let any = false;
  for (const f of fields) {
    const m = e.fieldError(f);
    if (m) { setError(f as never, { message: m }); any = true; }
  }
  if (!any) toast.error(e.message);
}

/* ------------------------------------------------------------------ Animal */

const animalSchema = z.object({
  name: z.string().trim().min(1, "Requerido.").max(40),
  species: z.enum(["DOG", "CAT"]),
  sex: z.enum(["MALE", "FEMALE", "UNKNOWN"]),
  approx_age: z.string().trim().min(1, "Requerida.").max(40),
  personality: z.string().max(200).optional(),
  short_story: z.string().trim().min(10, "Mínimo 10 caracteres.").max(160),
  story: z.string().trim().min(30, "Cuenta un poco más (mínimo 30 caracteres).").max(4000),
  city: z.string().trim().min(2, "Requerida.").max(80),
  area: z.string().trim().min(2, "Requerida.").max(120),
  monthly_goal: money("50", "5000", "La meta"),
  daily_ration: z.string().max(80).optional(),
  status: z.enum(["ACTIVE", "PAUSED"]).optional(),
});
type AnimalValues = z.infer<typeof animalSchema>;
const ANIMAL_FIELDS = Object.keys(animalSchema.shape);

export function AnimalForm({ animal, onSaved }: { animal?: AnimalDetail; onSaved: (slug: string) => void }) {
  const qc = useQueryClient();
  const [cover, setCover] = useState<File | null>(null);
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(
    animal?.approx_lat ? { lat: Number(animal.approx_lat), lng: Number(animal.approx_lng) } : null,
  );
  const { register, handleSubmit, formState, setError } = useForm<AnimalValues>({
    resolver: zodResolver(animalSchema),
    defaultValues: animal
      ? {
          name: animal.name, species: animal.species, sex: animal.sex, approx_age: animal.approx_age,
          personality: animal.personality, short_story: animal.short_story, story: animal.story, city: animal.city,
          area: animal.area, monthly_goal: animal.monthly_goal, daily_ration: animal.daily_ration,
          status: animal.status === "PAUSED" ? "PAUSED" : "ACTIVE",
        }
      : { species: "DOG", sex: "UNKNOWN", monthly_goal: "600" },
  });
  const err = formState.errors;

  const onSubmit = handleSubmit(async (v) => {
    const form = new FormData();
    Object.entries(v).forEach(([k, val]) => {
      if (val !== undefined && !(k === "status" && !animal)) form.append(k, String(val));
    });
    if (cover) form.append("cover", cover);
    if (loc) {
      form.append("lat", loc.lat.toFixed(6));
      form.append("lng", loc.lng.toFixed(6));
    }
    try {
      const saved = animal ? await animalsApi.update(animal.slug, form) : await animalsApi.create(form);
      toast.success(animal ? "Cambios guardados" : "¡Perfil creado!");
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["animals"] });
      qc.invalidateQueries({ queryKey: ["animal"] });
      onSaved(saved.slug);
    } catch (e) {
      applyServerErrors(e, setError as never, [...ANIMAL_FIELDS, "cover", "lat", "lng"]);
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Nombre" htmlFor="a-name" error={err.name?.message}><Input id="a-name" {...register("name")} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Especie" htmlFor="a-sp"><Select id="a-sp" {...register("species")}><option value="DOG">Perro</option><option value="CAT">Gato</option></Select></Field>
        <Field label="Sexo" htmlFor="a-sex"><Select id="a-sex" {...register("sex")}><option value="UNKNOWN">No sé</option><option value="MALE">Macho</option><option value="FEMALE">Hembra</option></Select></Field>
      </div>
      <Field label="Edad aproximada" htmlFor="a-age" error={err.approx_age?.message}><Input id="a-age" placeholder="Ej. 3 años aprox." {...register("approx_age")} /></Field>
      <Field label="Personalidad" htmlFor="a-per" error={err.personality?.message}><Input id="a-per" placeholder="Juguetón, tímido…" {...register("personality")} /></Field>
      <Field className="sm:col-span-2" label="Historia breve" htmlFor="a-short" hint="Aparece en las tarjetas (máx. 160)." error={err.short_story?.message}><Input id="a-short" maxLength={160} {...register("short_story")} /></Field>
      <Field className="sm:col-span-2" label="Su historia" htmlFor="a-story" hint="Recuerda: solo recaudamos para alimentación." error={err.story?.message}><Textarea id="a-story" rows={5} {...register("story")} /></Field>
      <Field label="Ciudad" htmlFor="a-city" error={err.city?.message}><Input id="a-city" {...register("city")} /></Field>
      <Field label="Colonia o zona" htmlFor="a-area" hint="Nunca una dirección exacta." error={err.area?.message}><Input id="a-area" {...register("area")} /></Field>
      <Field label="Meta mensual de alimentación (MXN)" htmlFor="a-goal" error={err.monthly_goal?.message}><Input id="a-goal" inputMode="decimal" {...register("monthly_goal")} /></Field>
      <Field label="Ración diaria" htmlFor="a-rat" error={err.daily_ration?.message}><Input id="a-rat" placeholder="250 g de croquetas" {...register("daily_ration")} /></Field>
      {animal && (
        <Field label="Estado" htmlFor="a-st"><Select id="a-st" {...register("status")}><option value="ACTIVE">Activo (recibe donaciones)</option><option value="PAUSED">En pausa</option></Select></Field>
      )}
      <Field label="Foto de portada" htmlFor="a-cover" hint="JPG, PNG o WEBP, máx. 8 MB.">
        <Input id="a-cover" type="file" accept="image/jpeg,image/png,image/webp" className="pt-2.5" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
      </Field>
      <div className="sm:col-span-2"><LocationPicker value={loc} onChange={setLoc} /></div>
      <div className="sm:col-span-2"><Button type="submit" loading={formState.isSubmitting}>{animal ? "Guardar cambios" : "Crear perfil"}</Button></div>
    </form>
  );
}

export function GalleryManager({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["animal", slug], queryFn: () => animalsApi.get(slug) });
  const [busy, setBusy] = useState(false);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const form = new FormData();
        form.append("image", f);
        await animalsApi.addPhoto(slug, form);
      }
      toast.success("Fotos agregadas");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "No se pudo subir.");
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ["animal", slug] });
    }
  };
  const remove = async (id: number) => {
    await animalsApi.deletePhoto(slug, id).catch(() => toast.error("No se pudo borrar."));
    qc.invalidateQueries({ queryKey: ["animal", slug] });
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {q.data?.photos.map((p) => (
          <div key={p.id} className="relative">
            <img src={p.image} alt="" className="aspect-square w-full rounded-[var(--cc-radius-sm)] object-cover" />
            <button type="button" onClick={() => remove(p.id)} aria-label="Borrar foto" className="absolute right-1 top-1 rounded-full bg-surface/90 p-1.5 text-danger shadow-sm"><Trash2 className="size-4" /></button>
          </div>
        ))}
      </div>
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-strong px-4 py-2 text-sm font-bold hover:bg-surface-muted">
        <ImagePlus className="size-4" /> {busy ? "Subiendo…" : "Agregar fotos a la galería"}
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
      </label>
    </div>
  );
}

/* ------------------------------------------------------------------ Publicación */

export function PostComposer({ animals, onDone }: { animals: Pick<AnimalCard, "slug" | "name">[]; onDone?: () => void }) {
  const qc = useQueryClient();
  const [animal, setAnimal] = useState(animals[0]?.slug ?? "");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!animal || !body.trim()) return;
    const form = new FormData();
    form.append("animal", animal);
    form.append("body", body.trim());
    files.slice(0, 4).forEach((f) => form.append("files", f));
    setSending(true);
    try {
      await feedApi.create(form);
      toast.success("¡Publicado!");
      setBody("");
      setFiles([]);
      qc.invalidateQueries({ queryKey: ["feed"] });
      onDone?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.fieldError("files") ?? err.message : "No se pudo publicar.");
    } finally {
      setSending(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Animal" htmlFor="p-an"><Select id="p-an" value={animal} onChange={(e) => setAnimal(e.target.value)}>{animals.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</Select></Field>
      <Field label="¿Qué quieres contar?" htmlFor="p-body"><Textarea id="p-body" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Hoy llegó feliz por sus croquetas…" /></Field>
      <Field label="Fotos o videos (máx. 4)" htmlFor="p-files" hint="JPG, PNG, WEBP, MP4 o WEBM.">
        <Input id="p-files" type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="pt-2.5"
          onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 4))} />
      </Field>
      <Button type="submit" loading={sending} disabled={!body.trim() || !animal}>Publicar</Button>
    </form>
  );
}

/* ------------------------------------------------------------------ Alimentación */

const foodSchema = z.object({
  animal: z.string().min(1, "Elige un animal."),
  fed_at: z.string().min(1, "Requerida.").refine((v) => new Date(v).getTime() <= Date.now() + 5 * 60_000, "No puede estar en el futuro."),
  food_type: z.enum(["KIBBLE", "WET", "HOMEMADE", "MIXED", "WATER"]),
  quantity: z.string().trim().refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, "Cantidad inválida."),
  unit: z.enum(["g", "kg", "lata", "porcion"]),
  cost: z.string().trim().refine((v) => v === "" || isValidAmount(v), "Costo inválido."),
  vendor: z.string().max(120).optional(),
  notes: z.string().max(500).optional(),
});
type FoodValues = z.infer<typeof foodSchema>;

function localNow() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function FoodLogForm({ animals, onDone }: { animals: Pick<AnimalCard, "slug" | "name">[]; onDone?: () => void }) {
  const qc = useQueryClient();
  const [files, setFiles] = useState<File[]>([]);
  const [receipt, setReceipt] = useState<File | null>(null);
  const { register, handleSubmit, formState, reset, setError } = useForm<FoodValues>({
    resolver: zodResolver(foodSchema),
    defaultValues: { animal: animals[0]?.slug ?? "", fed_at: localNow(), food_type: "KIBBLE", unit: "g", quantity: "250", cost: "" },
  });
  const err = formState.errors;
  const onSubmit = handleSubmit(async (v) => {
    if (receipt && !v.cost) return setError("cost", { message: "Indica el costo del comprobante." });
    const form = new FormData();
    form.append("animal", v.animal);
    form.append("fed_at", new Date(v.fed_at).toISOString());
    form.append("food_type", v.food_type);
    form.append("quantity", v.quantity);
    form.append("unit", v.unit);
    form.append("cost", v.cost || "0");
    if (v.notes) form.append("notes", v.notes);
    if (v.vendor) form.append("vendor", v.vendor);
    files.forEach((f) => form.append("files", f));
    if (receipt) form.append("receipt", receipt);
    try {
      await foodApi.create(form);
      toast.success("Comida registrada");
      reset({ ...v, fed_at: localNow(), notes: "" });
      setFiles([]);
      setReceipt(null);
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["food-logs"] });
      onDone?.();
    } catch (e) {
      applyServerErrors(e, setError as never, ["fed_at", "quantity", "cost", "files", "receipt"]);
    }
  });
  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Animal" htmlFor="fl-an" error={err.animal?.message}><Select id="fl-an" {...register("animal")}>{animals.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</Select></Field>
      <Field label="Fecha y hora" htmlFor="fl-at" error={err.fed_at?.message}><Input id="fl-at" type="datetime-local" {...register("fed_at")} /></Field>
      <Field label="Tipo de alimento" htmlFor="fl-type"><Select id="fl-type" {...register("food_type")}><option value="KIBBLE">Croquetas</option><option value="WET">Alimento húmedo</option><option value="HOMEMADE">Comida casera</option><option value="MIXED">Mixto</option><option value="WATER">Agua fresca</option></Select></Field>
      <div className="grid grid-cols-[1fr_8rem] gap-3">
        <Field label="Cantidad" htmlFor="fl-q" error={err.quantity?.message}><Input id="fl-q" inputMode="decimal" {...register("quantity")} /></Field>
        <Field label="Unidad" htmlFor="fl-u"><Select id="fl-u" {...register("unit")}><option value="g">gramos</option><option value="kg">kilos</option><option value="lata">latas</option><option value="porcion">porciones</option></Select></Field>
      </div>
      <Field label="Costo (MXN, opcional)" htmlFor="fl-c" error={err.cost?.message}><Input id="fl-c" inputMode="decimal" placeholder="0.00" {...register("cost")} /></Field>
      <Field label="Tienda (opcional)" htmlFor="fl-v"><Input id="fl-v" {...register("vendor")} /></Field>
      <Field className="sm:col-span-2" label="Observaciones" htmlFor="fl-n" error={err.notes?.message}><Textarea id="fl-n" maxLength={500} className="min-h-20" {...register("notes")} /></Field>
      <Field label="Fotos o videos de la comida" htmlFor="fl-f" hint="Hasta 4 archivos.">
        <Input id="fl-f" type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="pt-2.5" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 4))} />
      </Field>
      <Field label="Comprobante (opcional)" htmlFor="fl-r" hint="Ticket o factura (imagen o PDF). Se enviará a revisión como gasto." error={err.root?.message}>
        <Input id="fl-r" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="pt-2.5" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
      </Field>
      <div className="sm:col-span-2"><Button type="submit" variant="success" loading={formState.isSubmitting}>Registrar comida</Button></div>
    </form>
  );
}

/* ------------------------------------------------------------------ Gasto */

export function ExpenseForm({ animals, onDone }: { animals: Pick<AnimalCard, "slug" | "name">[]; onDone?: () => void }) {
  const qc = useQueryClient();
  const [animal, setAnimal] = useState(animals[0]?.slug ?? "");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [vendor, setVendor] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [receipts, setReceipts] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const amountOk = isValidAmount(amount) && toCents(amount) > 0n;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amountOk || !receipts.length) return;
    const form = new FormData();
    form.append("animal", animal);
    form.append("amount", amount);
    form.append("description", description || "Compra de alimento");
    form.append("vendor", vendor);
    form.append("purchased_on", date);
    receipts.forEach((r) => form.append("receipts", r));
    setSending(true);
    try {
      await foodApi.createExpense(form);
      toast.success("Gasto enviado a revisión");
      setAmount(""); setDescription(""); setVendor(""); setReceipts([]);
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      onDone?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo enviar.");
    } finally {
      setSending(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label="Animal" htmlFor="e-an"><Select id="e-an" value={animal} onChange={(e) => setAnimal(e.target.value)}>{animals.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</Select></Field>
      <Field label="Monto (MXN)" htmlFor="e-am" error={amount && !amountOk ? "Monto inválido." : undefined}><Input id="e-am" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Descripción" htmlFor="e-d"><Input id="e-d" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Bulto de croquetas 4 kg" /></Field>
      <Field label="Tienda" htmlFor="e-v"><Input id="e-v" maxLength={120} value={vendor} onChange={(e) => setVendor(e.target.value)} /></Field>
      <Field label="Fecha de compra" htmlFor="e-date"><Input id="e-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Comprobantes" htmlFor="e-r" hint="Obligatorio: imagen o PDF, hasta 4.">
        <Input id="e-r" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="pt-2.5" onChange={(e) => setReceipts(Array.from(e.target.files ?? []).slice(0, 4))} />
      </Field>
      <div className="sm:col-span-2"><Button type="submit" loading={sending} disabled={!amountOk || !receipts.length || !animal}>Enviar gasto</Button></div>
    </form>
  );
}
