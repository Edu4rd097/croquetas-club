import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { DemoBadge, ErrorState, ListSkeleton } from "@/components/common";
import { donationsApi } from "@/services";
import { formatMoney } from "@/lib/money";
import { useDocumentTitle } from "@/hooks";

/** El resultado se lee del servidor; el cliente nunca decide si un pago fue exitoso. */
export default function PaymentResultPage() {
  useDocumentTitle("Resultado del pago");
  const { id } = useParams();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["payment", id],
    queryFn: () => donationsApi.payment(Number(id)),
    refetchInterval: (query) => (query.state.data?.status === "PENDING" ? 3000 : false),
  });
  const status = q.data?.status;
  useEffect(() => {
    if (status && status !== "PENDING") qc.invalidateQueries({ queryKey: ["dashboard"] });
  }, [status, qc]);

  if (q.isLoading) return <ListSkeleton rows={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data!;
  const target = p.animal_slug ? `/animales/${p.animal_slug}` : "/transparencia";

  return (
    <div className="mx-auto max-w-md py-8">
      <Card className="flex flex-col items-center gap-4 p-8 text-center">
        {p.status === "APPROVED" ? (
          <>
            <CheckCircle2 className="size-16 text-success" aria-hidden />
            <h1 className="text-3xl font-semibold">¡Gracias por llenar su plato!</h1>
            <p className="text-ink/80">
              Recibimos <strong>{formatMoney(p.amount)}</strong> para <strong>{p.target_label}</strong>
              {p.interval && (p.interval === "WEEKLY" ? ", cada semana" : ", cada mes")}. Ya aparece en Transparencia.
            </p>
          </>
        ) : p.status === "PENDING" ? (
          <>
            <Clock className="size-16 animate-pulse text-warning" aria-hidden />
            <h1 className="text-3xl font-semibold">Estamos esperando a la pasarela</h1>
            <p className="text-ink/80">En cuanto la pasarela confirme tu pago lo verás aquí. Puedes cerrar esta página sin problema.</p>
          </>
        ) : (
          <>
            <XCircle className="size-16 text-danger" aria-hidden />
            <h1 className="text-3xl font-semibold">El pago no se completó</h1>
            <p className="text-ink/80">Estado: {p.status_label}. No se realizó ningún cargo.</p>
          </>
        )}
        <DemoBadge show={p.provider === "simulated"} />
        <div className="flex w-full flex-col gap-2 pt-2">
          {p.status === "APPROVED" ? (
            <>
              <Button asChild variant="success"><Link to={target}>Ver {p.animal_slug ? "su perfil" : "transparencia"}</Link></Button>
              <Button asChild variant="outline"><Link to="/panel/patrocinador">Ir a mi panel</Link></Button>
            </>
          ) : p.status === "PENDING" ? (
            <Button variant="outline" onClick={() => q.refetch()} loading={q.isFetching}>Consultar de nuevo</Button>
          ) : (
            <Button asChild><Link to={p.animal_slug ? `/ayudar/${p.animal_slug}` : "/ayudar"}>Intentar de nuevo</Link></Button>
          )}
        </div>
      </Card>
    </div>
  );
}
