import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownToLine, CircleDollarSign, HandCoins, Hourglass, Landmark, ReceiptText } from "lucide-react";
import { Link } from "react-router-dom";
import { StatisticsCard } from "@/components/people";
import { DemoBadge } from "@/components/common";
import { Badge, Card } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";
import { formatDate, monthLabel } from "@/lib/utils";
import type { FinanceSummary, Movement, SeriesPoint } from "@/types/api";

export function FinanceSummaryGrid({ summary, scope = "global" }: { summary: FinanceSummary; scope?: "global" | "animal" }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatisticsCard icon={CircleDollarSign} tone="success" label="Total recaudado" value={formatMoney(summary.raised)}
        hint="Donaciones confirmadas por la pasarela" />
      <StatisticsCard icon={Landmark} label={scope === "global" ? "Asignado a animales" : "Recibido por este animal"}
        value={formatMoney(summary.allocated)} hint="Donaciones directas + asignaciones del fondo general" />
      <StatisticsCard icon={ArrowDownToLine} tone="primary" label="Desembolsado a alimentadores" value={formatMoney(summary.disbursed)}
        hint="Dinero entregado para comprar alimento" />
      <StatisticsCard icon={ReceiptText} tone="success" label="Gastos documentados" value={formatMoney(summary.documented_expenses)}
        hint="Con comprobante revisado" />
      <StatisticsCard icon={Hourglass} tone="warning" label="Pendiente de comprobar" value={formatMoney(summary.pending_receipts)}
        hint="Desembolsado sin comprobante aprobado aún" />
      <StatisticsCard icon={HandCoins} label="Saldo en plataforma" value={formatMoney(summary.platform_balance)}
        hint={scope === "global" && summary.general_fund_balance !== null
          ? `Incluye ${formatMoney(summary.general_fund_balance)} del fondo general`
          : "Disponible para próximos desembolsos"} />
    </div>
  );
}

const COLORS = { raised: "#438B68", disbursed: "#F49B45", spent: "#513D32" };

export function SeriesChart({ series, height = 280 }: { series: SeriesPoint[]; height?: number }) {
  // Number() solo para dibujar; los totales mostrados siempre salen del backend como string.
  const data = series.map((p) => ({
    month: monthLabel(p.month),
    Recaudado: Number(p.raised),
    Desembolsado: Number(p.disbursed),
    "Gasto comprobado": Number(p.spent),
  }));
  return (
    <div style={{ height }} role="img" aria-label="Gráfica mensual de recaudado, desembolsado y gasto comprobado">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#ecdcc6" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: "#8A8178", fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: "#8A8178", fontSize: 12 }} axisLine={false} tickLine={false}
            tickFormatter={(v: number) => `$${v.toLocaleString("es-MX")}`} />
          <Tooltip
            formatter={(v: number) => formatMoney(v.toFixed(2))}
            contentStyle={{ borderRadius: 14, border: "1px solid #ecdcc6", fontFamily: "Nunito" }}
            cursor={{ fill: "rgba(242,215,181,0.35)" }}
          />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Recaudado" fill={COLORS.raised} radius={[6, 6, 0, 0]} />
          <Bar dataKey="Desembolsado" fill={COLORS.disbursed} radius={[6, 6, 0, 0]} />
          <Bar dataKey="Gasto comprobado" fill={COLORS.spent} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const TYPE_VARIANT = {
  DONATION: "success",
  ALLOCATION: "mint",
  DISBURSEMENT: "primary",
  EXPENSE: "default",
  REFUND: "danger",
} as const;

export function MovementsTable({ movements }: { movements: Movement[] }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 font-bold">Fecha</th>
              <th className="px-4 py-3 font-bold">Movimiento</th>
              <th className="px-4 py-3 font-bold">Destino</th>
              <th className="px-4 py-3 text-right font-bold">Monto</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((m) => (
              <tr key={m.id} className="border-t border-line">
                <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(m.created_at)}</td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2">
                    <Badge variant={TYPE_VARIANT[m.entry_type]}>{m.type_label}</Badge>
                    <DemoBadge show={m.is_demo} />
                  </span>
                </td>
                <td className="px-4 py-3">
                  {m.animal_slug ? (
                    <Link to={`/animales/${m.animal_slug}`} className="font-semibold hover:underline">
                      {m.animal_name}
                    </Link>
                  ) : (
                    <span className="font-semibold">{m.account_label}</span>
                  )}
                  {m.memo && <span className="block text-xs text-muted">{m.memo}</span>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-bold">{formatMoney(m.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
