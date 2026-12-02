import { create } from "zustand";
import type { Me } from "@/types/api";

type Status = "loading" | "authenticated" | "anonymous";

interface AuthState {
  /** El access token vive solo en memoria; el refresh es una cookie HttpOnly. */
  accessToken: string | null;
  user: Me | null;
  status: Status;
  setSession: (access: string, user: Me) => void;
  setUser: (user: Me) => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  status: "loading",
  setSession: (accessToken, user) => set({ accessToken, user, status: "authenticated" }),
  setUser: (user) => set({ user }),
  clear: () => set({ accessToken: null, user: null, status: "anonymous" }),
}));

export const roleHome = (user: Me | null): string => {
  if (!user) return "/";
  if (user.role === "ADMIN") return "/panel/admin";
  if (user.role === "FEEDER" && user.feeder_verified) return "/panel/alimentador";
  return "/panel/patrocinador";
};

export const isVerifiedFeeder = (user: Me | null) =>
  !!user && ((user.role === "FEEDER" && user.feeder_verified) || user.role === "ADMIN");
