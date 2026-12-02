import { useAuthStore } from "@/stores/auth";
import type { ApiErrorBody, AuthResponse } from "@/types/api";

export const API_BASE = "/api/v1";
const GUARD = { "X-Requested-With": "XMLHttpRequest" };

export class ApiError extends Error {
  status: number;
  body: ApiErrorBody;
  constructor(status: number, body: ApiErrorBody) {
    super(body.detail || defaultMessage(status));
    this.status = status;
    this.body = body;
  }

  /** Primer mensaje de error de un campo, útil para formularios. */
  fieldError(field: string): string | undefined {
    const v = this.body.errors?.[field];
    return Array.isArray(v) ? v[0] : v;
  }
}

function defaultMessage(status: number) {
  if (status === 0) return "Sin conexión. Revisa tu internet.";
  if (status === 401) return "Tu sesión expiró. Inicia sesión de nuevo.";
  if (status === 403) return "No tienes permiso para hacer esto.";
  if (status === 404) return "No encontramos lo que buscas.";
  if (status === 429) return "Demasiadas solicitudes. Espera un momento.";
  if (status >= 500) return "Algo salió mal en el servidor. Intenta más tarde.";
  return "No se pudo completar la solicitud.";
}

export interface RequestOptions {
  method?: string;
  json?: unknown;
  form?: FormData;
  headers?: Record<string, string>;
  /** Si es false no adjunta el token ni intenta renovar la sesión. */
  auth?: boolean;
  signal?: AbortSignal;
}

let refreshing: Promise<boolean> | null = null;

/** Renueva el access token con la cookie de refresh. Solo una renovación a la vez. */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh/`, {
          method: "POST",
          credentials: "include",
          headers: GUARD,
        });
        if (!res.ok) {
          useAuthStore.getState().clear();
          return false;
        }
        const data = (await res.json()) as AuthResponse;
        useAuthStore.getState().setSession(data.access, data.user);
        return true;
      } catch {
        useAuthStore.getState().clear();
        return false;
      } finally {
        // Quien ya tiene la promesa recibe el mismo resultado; las llamadas posteriores renuevan de nuevo.
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

async function parse(res: Response): Promise<unknown> {
  if (res.status === 204) return null;
  const type = res.headers.get("content-type") || "";
  if (type.includes("application/json")) return res.json();
  return null;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", json, form, headers = {}, auth = true, signal } = opts;
  const url = path.startsWith("http") || path.startsWith("/api") ? path : `${API_BASE}${path}`;

  // Mientras se restaura la sesión al abrir la app, esperamos para no pedir datos como anónimo.
  if (auth && useAuthStore.getState().status === "loading") await refreshSession();

  const doFetch = async () => {
    const token = auth ? useAuthStore.getState().accessToken : null;
    const h: Record<string, string> = { Accept: "application/json", ...headers };
    if (json !== undefined) h["Content-Type"] = "application/json";
    if (token) h.Authorization = `Bearer ${token}`;
    return fetch(url, {
      method,
      headers: h,
      body: form ?? (json !== undefined ? JSON.stringify(json) : undefined),
      credentials: "include",
      signal,
    });
  };

  let res: Response;
  try {
    res = await doFetch();
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, {});
  }

  if (res.status === 401 && auth && useAuthStore.getState().accessToken) {
    const ok = await refreshSession();
    if (ok) res = await doFetch();
  }

  const body = await parse(res);
  if (!res.ok) throw new ApiError(res.status, (body as ApiErrorBody) || {});
  return body as T;
}

export const authApi = {
  async login(email: string, password: string) {
    return api<AuthResponse>("/auth/login/", { method: "POST", json: { email, password }, headers: GUARD, auth: false });
  },
  async register(data: { email: string; password: string; display_name: string; accept_terms: boolean }) {
    return api<AuthResponse>("/auth/register/", { method: "POST", json: data, headers: GUARD, auth: false });
  },
  async logout() {
    await api("/auth/logout/", { method: "POST", headers: GUARD, auth: false }).catch(() => undefined);
    useAuthStore.getState().clear();
  },
};

/** Convierte una URL de paginación absoluta del backend en ruta relativa para el proxy. */
export function relativeUrl(next: string | null): string | null {
  if (!next) return null;
  try {
    const u = new URL(next, window.location.origin);
    return u.pathname + u.search;
  } catch {
    return next;
  }
}
