import { isVerifiedFeeder, roleHome, useAuthStore } from "./auth";
import type { Me } from "@/types/api";

const base: Me = {
  id: 1, email: "a@b.mx", display_name: "Ana", role: "SPONSOR", feeder_verified: false, is_demo: false,
  date_joined: "2026-01-01", profile: null, feeder_application: null,
};

describe("auth store", () => {
  beforeEach(() => useAuthStore.setState({ accessToken: null, user: null, status: "loading" }));

  it("guarda la sesión solo en memoria y la limpia", () => {
    useAuthStore.getState().setSession("tok", base);
    expect(useAuthStore.getState()).toMatchObject({ accessToken: "tok", status: "authenticated" });
    expect(window.localStorage.length).toBe(0);
    useAuthStore.getState().clear();
    expect(useAuthStore.getState()).toMatchObject({ accessToken: null, user: null, status: "anonymous" });
  });

  it("elige el panel según el rol", () => {
    expect(roleHome(base)).toBe("/panel/patrocinador");
    expect(roleHome({ ...base, role: "FEEDER", feeder_verified: true })).toBe("/panel/alimentador");
    expect(roleHome({ ...base, role: "FEEDER", feeder_verified: false })).toBe("/panel/patrocinador");
    expect(roleHome({ ...base, role: "ADMIN" })).toBe("/panel/admin");
  });

  it("solo considera alimentador a quien está verificado (o admin)", () => {
    expect(isVerifiedFeeder({ ...base, role: "FEEDER" })).toBe(false);
    expect(isVerifiedFeeder({ ...base, role: "FEEDER", feeder_verified: true })).toBe(true);
    expect(isVerifiedFeeder({ ...base, role: "ADMIN" })).toBe(true);
    expect(isVerifiedFeeder(null)).toBe(false);
  });
});
