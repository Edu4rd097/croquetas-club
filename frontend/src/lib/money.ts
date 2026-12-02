/**
 * Utilidades de dinero. Los montos llegan de la API como strings decimales ("150.00").
 * Nunca hacemos aritmética con float: para comparar o sumar trabajamos en centavos enteros (BigInt).
 */

const formatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const DECIMAL_RE = /^-?\d+(\.\d{1,2})?$/;

export function isValidAmount(value: string): boolean {
  return DECIMAL_RE.test(value.trim());
}

/** "150.5" → 15050n centavos. Lanza si el formato no es decimal con ≤ 2 decimales. */
export function toCents(value: string | number): bigint {
  const raw = String(value).trim();
  if (!DECIMAL_RE.test(raw)) throw new Error(`Monto inválido: ${raw}`);
  const negative = raw.startsWith("-");
  const [int, frac = ""] = raw.replace("-", "").split(".");
  const cents = BigInt(int) * 100n + BigInt((frac + "00").slice(0, 2));
  return negative ? -cents : cents;
}

/** 15050n → "150.50" */
export function fromCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const int = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${int}.${frac}`;
}

export function addMoney(...values: (string | null | undefined)[]): string {
  return fromCents(values.reduce<bigint>((acc, v) => acc + (v ? toCents(v) : 0n), 0n));
}

export function compareMoney(a: string, b: string): number {
  const d = toCents(a) - toCents(b);
  return d === 0n ? 0 : d > 0n ? 1 : -1;
}

/** Formato visual. Number() solo se usa para mostrar, nunca para calcular. */
export function formatMoney(value: string | null | undefined, { compact = false } = {}): string {
  if (value === null || value === undefined || value === "") return compact ? "$0" : formatter.format(0);
  const normalized = fromCents(toCents(value));
  return (compact ? compactFormatter : formatter).format(Number(normalized));
}

/** Porcentaje entero 0–100 de a/b calculado en centavos. */
export function percentOf(part: string, total: string): number {
  const t = toCents(total);
  if (t <= 0n) return 0;
  const p = (toCents(part) * 100n) / t;
  return Number(p > 100n ? 100n : p < 0n ? 0n : p);
}
