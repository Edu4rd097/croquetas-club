import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ErrorState, ListSkeleton } from "@/components/common";
import { donationsApi } from "@/services";

/** Enlace de las notificaciones de renovación: reabre el checkout si el pago sigue pendiente. */
export default function PendingPaymentPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["payment", id], queryFn: () => donationsApi.payment(Number(id)) });

  useEffect(() => {
    const p = q.data;
    if (!p) return;
    if (p.status === "PENDING" && p.checkout_url) {
      const url = new URL(p.checkout_url, window.location.origin);
      if (url.origin === window.location.origin) navigate(url.pathname + url.search, { replace: true });
      else window.location.assign(p.checkout_url);
    } else {
      navigate(`/checkout/resultado/${p.id}`, { replace: true });
    }
  }, [q.data, navigate]);

  if (q.isError) return <ErrorState error={q.error} />;
  return <ListSkeleton rows={3} />;
}
