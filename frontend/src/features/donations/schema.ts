import { z } from "zod";
import { isValidAmount, toCents } from "@/lib/money";

export const MIN_AMOUNT = "10.00";
export const MAX_AMOUNT = "10000.00";

export function donationSchema(min = MIN_AMOUNT, max = MAX_AMOUNT) {
  return z.object({
    amount: z
      .string()
      .trim()
      .min(1, "Elige o escribe un monto.")
      .refine(isValidAmount, "Usa un monto válido con máximo dos decimales.")
      .refine((v) => !isValidAmount(v) || toCents(v) >= toCents(min), `El mínimo es $${Number(min)} MXN.`)
      .refine((v) => !isValidAmount(v) || toCents(v) <= toCents(max), `El máximo es $${Number(max).toLocaleString("es-MX")} MXN.`),
    frequency: z.enum(["ONCE", "WEEKLY", "MONTHLY"]),
    message: z.string().max(200, "Máximo 200 caracteres.").optional(),
    anonymous: z.boolean().optional(),
  });
}

export type DonationValues = z.infer<ReturnType<typeof donationSchema>>;
