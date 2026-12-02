import { registerSchema } from "./schemas";

const valid = {
  display_name: "Ana",
  email: "ana@correo.mx",
  password: "croquetas-2026",
  confirm: "croquetas-2026",
  accept_terms: true,
};

describe("registerSchema", () => {
  it("acepta un registro válido", () => expect(registerSchema.safeParse(valid).success).toBe(true));
  it("exige aceptar términos", () => expect(registerSchema.safeParse({ ...valid, accept_terms: false }).success).toBe(false));
  it("exige contraseñas iguales, largas y no solo numéricas", () => {
    expect(registerSchema.safeParse({ ...valid, confirm: "otra-cosa-123" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: "corta", confirm: "corta" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: "1234567890", confirm: "1234567890" }).success).toBe(false);
  });
});
