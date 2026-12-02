import { Link } from "react-router-dom";
import { Clock, FileCheck2, Receipt, Utensils } from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";
import { DemoBadge } from "@/components/common";
import { formatMoney } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { Expense, FoodLog } from "@/types/api";

const EXPENSE_BADGE = {
  SUBMITTED: { variant: "warning", label: "Comprobante en revisión" },
  APPROVED: { variant: "success", label: "Gasto comprobado" },
  REJECTED: { variant: "danger", label: "Comprobante rechazado" },
} as const;

export function FoodLogCard({ log, showAnimal = false }: { log: FoodLog; showAnimal?: boolean }) {
  return (
    <Card className="relative flex gap-4 p-4">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-mint text-deep">
        <Utensils className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">
            {log.food_type_label} · {Number(log.quantity).toLocaleString("es-MX")} {log.unit}
          </span>
          {showAnimal && (
            <Link to={`/animales/${log.animal_slug}`} className="text-sm font-semibold text-primary-fg underline-offset-2 hover:underline">
              {log.animal_name}
            </Link>
          )}
          <DemoBadge show={log.is_demo} />
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden /> {formatDateTime(log.fed_at)}
          </span>
          <span>por {log.author.display_name}</span>
          {log.cost !== "0.00" && <span className="font-semibold text-ink">{formatMoney(log.cost)}</span>}
        </p>
        {log.notes && <p className="text-sm">{log.notes}</p>}
        {log.expense_status && (
          <Badge variant={EXPENSE_BADGE[log.expense_status].variant}>
            <Receipt /> {EXPENSE_BADGE[log.expense_status].label}
          </Badge>
        )}
        {log.evidence.length > 0 && (
          <div className="scrollbar-none flex gap-2 overflow-x-auto pt-1">
            {log.evidence.map((e) =>
              e.kind === "VIDEO" ? (
                <video key={e.id} src={e.url} controls preload="metadata" className="h-28 rounded-[var(--cc-radius-sm)] bg-deep" />
              ) : (
                <a key={e.id} href={e.url} target="_blank" rel="noreferrer">
                  <img src={e.url} alt={`Evidencia de alimentación de ${log.animal_name}`} loading="lazy" className="h-28 w-28 rounded-[var(--cc-radius-sm)] object-cover" />
                </a>
              ),
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

export function ExpenseCard({ expense, actions }: { expense: Expense; actions?: React.ReactNode }) {
  const b = EXPENSE_BADGE[expense.status];
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
        <FileCheck2 className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">{formatMoney(expense.amount)}</span>
          <Badge variant={b.variant}>{expense.status_label}</Badge>
          <DemoBadge show={expense.is_demo} />
        </div>
        <p className="text-sm">{expense.description}</p>
        <p className="text-xs text-muted">
          {expense.animal_name} · {expense.feeder_name} · {formatDate(expense.purchased_on)}
          {expense.vendor && ` · ${expense.vendor}`}
        </p>
        {expense.review_notes && <p className="mt-1 text-xs italic text-muted">“{expense.review_notes}”</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {expense.receipts.map((r, i) => (
            <a
              key={r.id}
              href={r.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-sand/60 px-3 py-1 text-xs font-bold hover:bg-sand"
            >
              <Receipt className="size-3.5" aria-hidden /> Comprobante {i + 1}
            </a>
          ))}
        </div>
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </Card>
  );
}
