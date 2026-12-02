import { useEffect, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { ApiError, refreshSession } from "@/lib/api";
import { PwaUpdatePrompt } from "./pwa";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
});

function SessionRestorer() {
  useEffect(() => {
    // Restaura la sesión desde la cookie HttpOnly de refresh al abrir la app.
    void refreshSession();
  }, []);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionRestorer />
      {children}
      <PwaUpdatePrompt />
      <Toaster
        position="top-center"
        richColors
        closeButton
        toastOptions={{ style: { fontFamily: "var(--cc-font-sans)", borderRadius: "var(--cc-radius-md)" } }}
      />
    </QueryClientProvider>
  );
}
