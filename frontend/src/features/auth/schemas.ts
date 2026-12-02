import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Escribe tu correo.").email("Correo inválido."),
  password: z.string().min(1, "Escribe tu contraseña."),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    display_name: z.string().trim().min(2, "Mínimo 2 caracteres.").max(60, "Máximo 60 caracteres."),
    email: z.string().trim().min(1, "Escribe tu correo.").email("Correo inválido."),
    password: z
      .string()
      .min(10, "Mínimo 10 caracteres.")
      .max(128)
      .refine((v) => !/^\d+$/.test(v), "No puede ser solo números."),
    confirm: z.string(),
    accept_terms: z.literal(true, { errorMap: () => ({ message: "Debes aceptar los términos y el aviso de privacidad." }) }),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Las contraseñas no coinciden." });
export type RegisterValues = z.infer<typeof registerSchema>;
