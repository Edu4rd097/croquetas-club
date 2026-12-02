import { donationSchema } from "./schema";

const parse = (amount: string, frequency = "ONCE") => donationSchema().safeParse({ amount, frequency });

describe("donationSchema", () => {
  it("acepta montos sugeridos y personalizados válidos", () => {
    for (const a of ["20", "50", "100", "150", "250", "75.50", "10", "10000"]) expect(parse(a).success).toBe(true);
    expect(parse("100", "MONTHLY").success).toBe(true);
  });

  it("rechaza montos fuera de rango o mal formados", () => {
    expect(parse("9.99").success).toBe(false);
    expect(parse("10000.01").success).toBe(false);
    expect(parse("").success).toBe(false);
    expect(parse("12.345").success).toBe(false);
    expect(parse("-5").success).toBe(false);
    expect(parse("abc").success).toBe(false);
  });

  it("respeta los límites que manda el servidor", () => {
    expect(donationSchema("20.00", "500.00").safeParse({ amount: "15", frequency: "ONCE" }).success).toBe(false);
    expect(donationSchema("20.00", "500.00").safeParse({ amount: "501", frequency: "ONCE" }).success).toBe(false);
  });

  it("rechaza frecuencias desconocidas", () => {
    expect(parse("100", "DAILY").success).toBe(false);
  });
});
