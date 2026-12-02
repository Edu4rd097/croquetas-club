import { addMoney, compareMoney, formatMoney, fromCents, isValidAmount, percentOf, toCents } from "./money";

describe("money", () => {
  it("convierte a centavos sin errores de punto flotante", () => {
    expect(toCents("0.10") + toCents("0.20")).toBe(30n);
    expect(toCents("150")).toBe(15000n);
    expect(toCents("150.5")).toBe(15050n);
    expect(toCents("-3.07")).toBe(-307n);
    expect(fromCents(30n)).toBe("0.30");
    expect(fromCents(-307n)).toBe("-3.07");
  });

  it("suma y compara montos decimales", () => {
    expect(addMoney("0.10", "0.20", null, undefined)).toBe("0.30");
    expect(addMoney("999.99", "0.01")).toBe("1000.00");
    expect(compareMoney("10.00", "9.99")).toBe(1);
    expect(compareMoney("10", "10.00")).toBe(0);
  });

  it("valida el formato de los montos", () => {
    expect(isValidAmount("100")).toBe(true);
    expect(isValidAmount("100.25")).toBe(true);
    expect(isValidAmount("100.255")).toBe(false);
    expect(isValidAmount("1e3")).toBe(false);
    expect(isValidAmount("abc")).toBe(false);
    expect(() => toCents("12,50")).toThrow();
  });

  it("formatea en pesos mexicanos", () => {
    expect(formatMoney("1500.5")).toMatch(/\$1,500\.50/);
    expect(formatMoney(null)).toMatch(/\$0\.00/);
    expect(formatMoney("250.00", { compact: true })).toMatch(/\$250$/);
  });

  it("calcula porcentajes acotados", () => {
    expect(percentOf("150", "600")).toBe(25);
    expect(percentOf("900", "600")).toBe(100);
    expect(percentOf("10", "0")).toBe(0);
  });
});
