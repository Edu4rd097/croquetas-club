import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Flag, PawPrint, ReceiptText, ShieldCheck, Users, XCircle } from "lucide-react";
import { toast } from "sonner";
import { DemoBadge, EmptyState, ErrorState, ListSkeleton, PageHeader } from "@/components/common";
import { ExpenseCard } from "@/components/food";
import { FinanceSummaryGrid, SeriesChart } from "@/components/finance";
import { StatisticsCard } from "@/components/people";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, Field, Input, Select } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlays";
import { adminApi, dashboardApi, foodApi } from "@/services";
import { ApiError } from "@/lib/api";
import { formatMoney, isValidAmount, toCents } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/utils";
import { useDocumentTitle } from "@/hooks";
import type { FinanceSummary, Role } from "@/types/api";

const onErr = (e: unknown) => toast.error(e instanceof ApiError ? e.message : "No se pudo completar.");

function useAdminMutation<T>(fn: (v: T) => Promise<unknown>, success: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(success);
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["dashboard", "admin"] });
    },
    onError: onErr,
  });
}

/* ---------------------------------------------------------------- Resumen */
function Overview() {
  const q = useQuery({ queryKey: ["dashboard", "admin"], queryFn: dashboardApi.admin });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data!;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatisticsCard icon={ShieldCheck} tone="warning" label="Verificaciones pendientes" value={d.pending.verifications} />
        <StatisticsCard icon={Flag} tone="warning" label="Reportes abiertos" value={d.pending.reports} />
        <StatisticsCard icon={ReceiptText} tone="warning" label="Gastos por revisar" value={d.pending.expenses} />
        <StatisticsCard icon={AlertTriangle} label="Pagos pendientes > 1 h" value={d.pending.stale_payments} hint="Los concilia la tarea programada" />
      </div>
      <FinanceSummaryGrid summary={d.finance as unknown as FinanceSummary} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatisticsCard icon={Users} label="Usuarios" value={Object.values(d.users).reduce((a, b) => a + (b ?? 0), 0)}
          hint={`${d.users.SPONSOR ?? 0} patrocinadores · ${d.users.FEEDER ?? 0} alimentadores · ${d.users.ADMIN ?? 0} admins`} />
        <StatisticsCard icon={PawPrint} label="Animales activos" value={d.animals.ACTIVE ?? 0} hint={`${d.animals.PAUSED ?? 0} en pausa · ${d.animals.HIDDEN ?? 0} ocultos`} />
        <StatisticsCard label="Patrocinios activos" value={d.active_subscriptions}
          hint={`Pagos: ${d.payments.APPROVED ?? 0} aprobados · ${d.payments.PENDING ?? 0} pendientes · ${d.payments.REJECTED ?? 0} rechazados`} />
      </div>
      <Card><CardHeader><CardTitle>Últimos 6 meses</CardTitle></CardHeader><CardContent><SeriesChart series={d.series} /></CardContent></Card>
    </div>
  );
}

/* ---------------------------------------------------------------- Verificaciones */
function Verifications() {
  const [status, setStatus] = useState("PENDING");
  const q = useQuery({ queryKey: ["admin", "verifications", status], queryFn: () => adminApi.verifications(status) });
  const approve = useAdminMutation((id: number) => adminApi.approveVerification(id), "Alimentador verificado");
  const reject = useAdminMutation(({ id, notes }: { id: number; notes: string }) => adminApi.rejectVerification(id, notes), "Solicitud rechazada");
  return (
    <div className="space-y-4">
      <Select aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)} className="w-48">
        <option value="PENDING">Pendientes</option><option value="APPROVED">Aprobadas</option><option value="REJECTED">Rechazadas</option>
      </Select>
      {q.isLoading ? <ListSkeleton /> : !q.data?.results.length ? <EmptyState icon={ShieldCheck} title="No hay solicitudes" /> : q.data.results.map((v) => (
        <Card key={v.id} className="space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-lg font-bold">{v.full_name}</p>
            <span className="text-sm text-muted">{v.user_email} · {v.phone}</span>
            <DemoBadge show={v.user.is_demo} />
          </div>
          <p className="text-sm"><strong>Zona:</strong> {v.area_description}, {v.city} · <strong>Animales:</strong> {v.animals_estimate}</p>
          <p className="whitespace-pre-line rounded-[var(--cc-radius-sm)] bg-surface-muted p-3 text-sm">{v.motivation}</p>
          <p className="text-xs text-muted">Enviada {formatDateTime(v.created_at)}</p>
          {v.status === "PENDING" ? (
            <div className="flex gap-2">
              <Button variant="success" size="sm" loading={approve.isPending} onClick={() => approve.mutate(v.id)}><CheckCircle2 /> Aprobar</Button>
              <Button variant="outline" size="sm" onClick={() => {
                const notes = window.prompt("Motivo del rechazo (se le enviará a la persona):") ?? undefined;
                if (notes !== undefined) reject.mutate({ id: v.id, notes });
              }}><XCircle /> Rechazar</Button>
            </div>
          ) : <Badge variant={v.status === "APPROVED" ? "success" : "danger"}>{v.status === "APPROVED" ? "Aprobada" : "Rechazada"}{v.review_notes && ` · ${v.review_notes}`}</Badge>}
        </Card>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Usuarios */
function UsersTab() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ["admin", "users", search, role, page], queryFn: () => adminApi.users(search, role, page), placeholderData: keepPreviousData });
  const update = useAdminMutation(({ id, data }: { id: number; data: Parameters<typeof adminApi.updateUser>[1] }) => adminApi.updateUser(id, data), "Usuario actualizado");
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setSearch(q); setPage(1); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o correo" className="max-w-xs" aria-label="Buscar usuario" />
        <Select aria-label="Rol" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className="w-44">
          <option value="">Todos los roles</option><option value="SPONSOR">Patrocinadores</option><option value="FEEDER">Alimentadores</option><option value="ADMIN">Administradores</option>
        </Select>
        <Button type="submit" variant="outline">Buscar</Button>
      </form>
      {list.isLoading ? <ListSkeleton /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">Usuario</th><th className="px-4 py-3">Rol</th><th className="px-4 py-3">Verificado</th><th className="px-4 py-3">Activo</th><th className="px-4 py-3">Alta</th></tr>
            </thead>
            <tbody>
              {list.data?.results.map((u) => (
                <tr key={u.id} className="border-t border-line">
                  <td className="px-4 py-3"><p className="font-bold">{u.display_name} <DemoBadge show={u.is_demo} /></p><p className="text-xs text-muted">{u.email}</p></td>
                  <td className="px-4 py-3">
                    <Select aria-label={`Rol de ${u.display_name}`} value={u.role} className="h-9 w-40"
                      onChange={(e) => window.confirm(`¿Cambiar el rol de ${u.display_name}?`) && update.mutate({ id: u.id, data: { role: e.target.value as Role } })}>
                      <option value="SPONSOR">Patrocinador</option><option value="FEEDER">Alimentador</option><option value="ADMIN">Administrador</option>
                    </Select>
                  </td>
                  <td className="px-4 py-3">
                    {u.role === "FEEDER" ? (
                      <input type="checkbox" className="size-4 accent-[var(--cc-green)]" checked={u.feeder_verified} aria-label="Alimentador verificado"
                        onChange={(e) => update.mutate({ id: u.id, data: { feeder_verified: e.target.checked } })} />
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <input type="checkbox" className="size-4 accent-[var(--cc-green)]" checked={u.is_active} aria-label="Cuenta activa"
                      onChange={(e) => update.mutate({ id: u.id, data: { is_active: e.target.checked } })} />
                  </td>
                  <td className="px-4 py-3 text-muted">{formatDate(u.date_joined)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <div className="flex justify-center gap-2">
        <Button variant="outline" size="sm" disabled={!list.data?.previous} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
        <Button variant="outline" size="sm" disabled={!list.data?.next} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Reportes */
function Reports() {
  const [status, setStatus] = useState("OPEN");
  const q = useQuery({ queryKey: ["admin", "reports", status], queryFn: () => adminApi.reports(status) });
  const hide = useAdminMutation((id: number) => adminApi.hideReport(id), "Contenido ocultado");
  const dismiss = useAdminMutation((id: number) => adminApi.dismissReport(id), "Reporte descartado");
  const restore = useAdminMutation(({ t, id }: { t: "POST" | "COMMENT" | "ANIMAL"; id: number }) => adminApi.restore(t, id), "Contenido restaurado");
  const label = { POST: "Publicación", COMMENT: "Comentario", ANIMAL: "Perfil de animal" };
  return (
    <div className="space-y-4">
      <Select aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)} className="w-48">
        <option value="OPEN">Abiertos</option><option value="ACTIONED">Contenido ocultado</option><option value="DISMISSED">Descartados</option>
      </Select>
      {q.isLoading ? <ListSkeleton /> : !q.data?.results.length ? <EmptyState icon={Flag} title="Sin reportes" /> : q.data.results.map((r) => (
        <Card key={r.id} className="space-y-2 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="danger">{r.reason_label}</Badge>
            <Badge variant="outline">{label[r.target_type]}</Badge>
            <span className="text-xs text-muted">por {r.reporter_name} · {formatDateTime(r.created_at)}</span>
          </div>
          {r.details && <p className="text-sm">{r.details}</p>}
          {r.target_preview && (
            <div className="rounded-[var(--cc-radius-sm)] bg-surface-muted p-3 text-sm">
              <p className="line-clamp-3">{r.target_preview.text}</p>
              <Link to={r.target_preview.link} className="text-xs font-bold underline">Ver en contexto</Link>
              <span className="ml-2 text-xs text-muted">Estado actual: {r.target_preview.status}</span>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {r.status === "OPEN" ? (
              <>
                <Button size="sm" variant="danger" loading={hide.isPending} onClick={() => hide.mutate(r.id)}>Ocultar contenido</Button>
                <Button size="sm" variant="outline" loading={dismiss.isPending} onClick={() => dismiss.mutate(r.id)}>Descartar</Button>
              </>
            ) : r.target_preview?.status === "HIDDEN" ? (
              <Button size="sm" variant="outline" onClick={() => restore.mutate({ t: r.target_type, id: r.target_id })}>Restaurar contenido</Button>
            ) : null}
          </div>
        </Card>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Gastos */
function Expenses() {
  const [status, setStatus] = useState("SUBMITTED");
  const q = useQuery({ queryKey: ["admin", "expenses", status], queryFn: () => foodApi.expenses(status) });
  const approve = useAdminMutation((id: number) => foodApi.approveExpense(id), "Gasto aprobado y registrado en el libro");
  const reject = useAdminMutation(({ id, notes }: { id: number; notes: string }) => foodApi.rejectExpense(id, notes), "Gasto rechazado");
  return (
    <div className="space-y-4">
      <Select aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)} className="w-48">
        <option value="SUBMITTED">En revisión</option><option value="APPROVED">Aprobados</option><option value="REJECTED">Rechazados</option>
      </Select>
      {q.isLoading ? <ListSkeleton /> : !q.data?.results.length ? <EmptyState icon={ReceiptText} title="No hay gastos" /> : q.data.results.map((e) => (
        <ExpenseCard key={e.id} expense={e} actions={e.status === "SUBMITTED" ? (
          <>
            <Button size="sm" variant="success" onClick={() => approve.mutate(e.id)}>Aprobar</Button>
            <Button size="sm" variant="outline" onClick={() => {
              const notes = window.prompt("Motivo del rechazo:");
              if (notes !== null) reject.mutate({ id: e.id, notes });
            }}>Rechazar</Button>
          </>
        ) : undefined} />
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- Fondos */
function Funds() {
  const dash = useQuery({ queryKey: ["dashboard", "admin"], queryFn: dashboardApi.admin });
  const allocations = useQuery({ queryKey: ["admin", "allocations"], queryFn: adminApi.allocations });
  const disbursements = useQuery({ queryKey: ["admin", "disbursements"], queryFn: adminApi.disbursements });
  const audit = useQuery({ queryKey: ["admin", "ledger-audit"], queryFn: adminApi.ledgerAudit });
  const animals = dash.data?.animals_funds ?? [];
  const [alloc, setAlloc] = useState({ animal: "", amount: "", memo: "" });
  const [disb, setDisb] = useState({ animal: "", amount: "", method: "Transferencia", reference: "", memo: "" });
  const allocate = useAdminMutation(() => adminApi.allocate(alloc.animal, alloc.amount, alloc.memo), "Asignación registrada");
  const disburse = useAdminMutation(() => adminApi.disburse(disb), "Desembolso registrado");
  const ok = (v: string) => isValidAmount(v) && toCents(v) > 0n;

  return (
    <div className="space-y-6">
      {audit.data && (
        <Card className={`flex items-center gap-3 p-4 ${audit.data.balanced ? "bg-success-soft" : "bg-danger-soft"}`}>
          {audit.data.balanced ? <CheckCircle2 className="size-6 text-success" /> : <AlertTriangle className="size-6 text-danger" />}
          <p className="text-sm">
            <strong>Libro {audit.data.balanced ? "cuadrado" : "DESCUADRADO"}</strong> · {audit.data.entries} asientos · débitos {formatMoney(audit.data.debits)} = créditos {formatMoney(audit.data.credits)}
            {audit.data.unbalanced_transactions > 0 && ` · ${audit.data.unbalanced_transactions} transacciones con diferencia`}
          </p>
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Asignar del fondo general</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (ok(alloc.amount) && alloc.animal) allocate.mutate(undefined, { onSuccess: () => setAlloc({ animal: "", amount: "", memo: "" }) }); }}>
              <p className="text-sm text-muted">Disponible en el fondo general: <strong className="text-ink">{formatMoney(dash.data?.finance.general_fund_balance ?? "0")}</strong></p>
              <Field label="Animal" htmlFor="al-a"><Select id="al-a" value={alloc.animal} onChange={(e) => setAlloc({ ...alloc, animal: e.target.value })}><option value="">Elige…</option>{animals.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</Select></Field>
              <Field label="Monto" htmlFor="al-m"><Input id="al-m" inputMode="decimal" value={alloc.amount} onChange={(e) => setAlloc({ ...alloc, amount: e.target.value })} /></Field>
              <Field label="Nota pública" htmlFor="al-n"><Input id="al-n" maxLength={200} value={alloc.memo} onChange={(e) => setAlloc({ ...alloc, memo: e.target.value })} /></Field>
              <Button type="submit" loading={allocate.isPending} disabled={!ok(alloc.amount) || !alloc.animal}>Asignar</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Desembolsar a alimentador</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (ok(disb.amount) && disb.animal) disburse.mutate(undefined, { onSuccess: () => setDisb({ ...disb, amount: "", reference: "", memo: "" }) }); }}>
              <Field label="Animal" htmlFor="d-a"><Select id="d-a" value={disb.animal} onChange={(e) => setDisb({ ...disb, animal: e.target.value })}><option value="">Elige…</option>{animals.map((a) => <option key={a.slug} value={a.slug}>{a.name} · disponible {formatMoney(a.available)}</option>)}</Select></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Monto" htmlFor="d-m"><Input id="d-m" inputMode="decimal" value={disb.amount} onChange={(e) => setDisb({ ...disb, amount: e.target.value })} /></Field>
                <Field label="Método" htmlFor="d-me"><Input id="d-me" value={disb.method} onChange={(e) => setDisb({ ...disb, method: e.target.value })} /></Field>
              </div>
              <Field label="Referencia" htmlFor="d-r"><Input id="d-r" maxLength={80} value={disb.reference} onChange={(e) => setDisb({ ...disb, reference: e.target.value })} /></Field>
              <Field label="Nota" htmlFor="d-n"><Input id="d-n" maxLength={200} value={disb.memo} onChange={(e) => setDisb({ ...disb, memo: e.target.value })} /></Field>
              <Button type="submit" variant="success" loading={disburse.isPending} disabled={!ok(disb.amount) || !disb.animal}>Registrar desembolso</Button>
            </form>
          </CardContent>
        </Card>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted">
            <tr><th className="px-4 py-3">Animal</th><th className="px-4 py-3">Alimentador</th><th className="px-4 py-3 text-right">Disponible</th><th className="px-4 py-3 text-right">Por comprobar</th></tr>
          </thead>
          <tbody>
            {animals.map((a) => (
              <tr key={a.slug} className="border-t border-line">
                <td className="px-4 py-2.5 font-semibold"><Link className="hover:underline" to={`/animales/${a.slug}`}>{a.name}</Link></td>
                <td className="px-4 py-2.5">{a.feeder}</td>
                <td className="px-4 py-2.5 text-right">{formatMoney(a.available)}</td>
                <td className="px-4 py-2.5 text-right text-warning">{formatMoney(a.pending_receipts)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-2">
          <h3 className="text-lg font-semibold">Últimas asignaciones</h3>
          {allocations.data?.results.slice(0, 8).map((a) => (
            <Card key={a.id} className="flex justify-between p-3 text-sm"><span>{a.animal_name} <span className="text-muted">· {formatDate(a.created_at)}</span></span><strong>{formatMoney(a.amount)}</strong></Card>
          )) ?? <ListSkeleton rows={2} />}
        </section>
        <section className="space-y-2">
          <h3 className="text-lg font-semibold">Últimos desembolsos</h3>
          {disbursements.data?.results.slice(0, 8).map((d) => (
            <Card key={d.id} className="flex justify-between p-3 text-sm"><span>{d.animal_name} → {d.feeder_name} <span className="text-muted">· {formatDate(d.created_at)}</span></span><strong>{formatMoney(d.amount)}</strong></Card>
          )) ?? <ListSkeleton rows={2} />}
        </section>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Auditoría */
function AuditTab() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const q = useQuery({ queryKey: ["admin", "audit", page, action], queryFn: () => adminApi.auditLogs(page, action), placeholderData: keepPreviousData });
  return (
    <div className="space-y-4">
      <Input placeholder="Filtrar por acción exacta (ej. payment.approved)" value={action} onChange={(e) => { setAction(e.target.value.trim()); setPage(1); }} className="max-w-sm" aria-label="Acción" />
      {q.isLoading ? <ListSkeleton /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Acción</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Objeto</th><th className="px-4 py-3">Detalles</th></tr>
            </thead>
            <tbody>
              {q.data?.results.map((l) => (
                <tr key={l.id} className="border-t border-line align-top">
                  <td className="whitespace-nowrap px-4 py-2.5 text-muted">{formatDateTime(l.created_at)}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{l.action}</td>
                  <td className="px-4 py-2.5">{l.actor_name ?? "Sistema"}</td>
                  <td className="px-4 py-2.5 text-xs">{l.object_type} {l.object_id}</td>
                  <td className="px-4 py-2.5 text-xs text-muted">{Object.entries(l.metadata).map(([k, v]) => `${k}: ${v}`).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <div className="flex justify-center gap-2">
        <Button variant="outline" size="sm" disabled={!q.data?.previous} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
        <Button variant="outline" size="sm" disabled={!q.data?.next} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  useDocumentTitle("Administración");
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "resumen";
  return (
    <div>
      <PageHeader eyebrow="Administración" title="Panel de control" description="Verifica, modera y supervisa cada movimiento de fondos." />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="resumen">Resumen</TabsTrigger>
          <TabsTrigger value="verificaciones">Verificaciones</TabsTrigger>
          <TabsTrigger value="usuarios">Usuarios</TabsTrigger>
          <TabsTrigger value="reportes">Reportes</TabsTrigger>
          <TabsTrigger value="gastos">Gastos</TabsTrigger>
          <TabsTrigger value="fondos">Fondos</TabsTrigger>
          <TabsTrigger value="auditoria">Auditoría</TabsTrigger>
        </TabsList>
        <TabsContent value="resumen"><Overview /></TabsContent>
        <TabsContent value="verificaciones"><Verifications /></TabsContent>
        <TabsContent value="usuarios"><UsersTab /></TabsContent>
        <TabsContent value="reportes"><Reports /></TabsContent>
        <TabsContent value="gastos"><Expenses /></TabsContent>
        <TabsContent value="fondos"><Funds /></TabsContent>
        <TabsContent value="auditoria"><AuditTab /></TabsContent>
      </Tabs>
    </div>
  );
}
