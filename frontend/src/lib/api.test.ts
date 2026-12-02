import { api, ApiError, refreshSession } from "./api";
import { useAuthStore } from "@/stores/auth";

const user = { id: 1, email: "a@b.mx", display_name: "Ana", role: "SPONSOR" };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("api client", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    useAuthStore.setState({ accessToken: "old", user: user as never, status: "authenticated" });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("adjunta el token y renueva la sesión una vez ante un 401", async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { detail: "expired" }))
      .mockResolvedValueOnce(json(200, { access: "new", user }))
      .mockResolvedValueOnce(json(200, { ok: true }));

    await expect(api("/users/me/")).resolves.toEqual({ ok: true });

    const [firstUrl, firstInit] = fetchMock.mock.calls[0];
    expect(firstUrl).toBe("/api/v1/users/me/");
    expect(firstInit.headers.Authorization).toBe("Bearer old");
    const [refreshUrl, refreshInit] = fetchMock.mock.calls[1];
    expect(refreshUrl).toBe("/api/v1/auth/refresh/");
    expect(refreshInit.credentials).toBe("include");
    expect(refreshInit.headers["X-Requested-With"]).toBe("XMLHttpRequest");
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe("Bearer new");
    expect(useAuthStore.getState().accessToken).toBe("new");
  });

  it("cierra la sesión si el refresh falla", async () => {
    fetchMock.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, { detail: "Sesión expirada." }));
    await expect(api("/users/me/")).rejects.toBeInstanceOf(ApiError);
    expect(useAuthStore.getState().status).toBe("anonymous");
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it("comparte una sola renovación entre llamadas simultáneas", async () => {
    fetchMock.mockResolvedValue(json(200, { access: "n", user }));
    await Promise.all([refreshSession(), refreshSession(), refreshSession()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("expone errores de campo del backend", async () => {
    fetchMock.mockResolvedValueOnce(json(400, { detail: "Monto inválido", errors: { amount: ["Mínimo $10"] } }));
    const err = (await api("/donations/", { method: "POST", json: {} }).catch((e) => e)) as ApiError;
    expect(err.status).toBe(400);
    expect(err.message).toBe("Monto inválido");
    expect(err.fieldError("amount")).toBe("Mínimo $10");
  });

  it("traduce fallos de red a un error legible", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const err = (await api("/stats/", { auth: false }).catch((e) => e)) as ApiError;
    expect(err.status).toBe(0);
    expect(err.message).toMatch(/Sin conexión/);
  });
});
