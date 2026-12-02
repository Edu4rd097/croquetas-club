import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { HandHeart, MapPin, Share2, UserCheck, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { AnimalPlaceholder, DonationProgress, SpeciesIcon } from "@/components/animals";
import { DemoBadge } from "@/components/common";
import { FeederChip } from "@/components/people";
import { ReportButton } from "@/components/ReportDialog";
import { animalsApi } from "@/services";
import { useRequireAuth } from "@/hooks";
import { formatMoney } from "@/lib/money";
import { shareLink } from "@/lib/utils";
import type { AnimalDetail } from "@/types/api";

export function AnimalProfileHeader({ animal }: { animal: AnimalDetail }) {
  const qc = useQueryClient();
  const requireAuth = useRequireAuth();
  const [following, setFollowing] = useState(animal.is_following);
  const [followers, setFollowers] = useState(animal.followers_count);
  const [busy, setBusy] = useState(false);

  const toggleFollow = () =>
    requireAuth(async () => {
      setBusy(true);
      try {
        const r = await animalsApi.follow(animal.slug, !following);
        setFollowing(r.following);
        setFollowers(r.followers_count);
        toast.success(r.following ? `Ahora sigues a ${animal.name}` : `Dejaste de seguir a ${animal.name}`);
        qc.invalidateQueries({ queryKey: ["dashboard"] });
      } catch {
        toast.error("No se pudo actualizar.");
      } finally {
        setBusy(false);
      }
    });

  const share = async () => {
    const r = await shareLink(`${animal.name} en Croquetas Club`, window.location.href);
    if (r === "copied") toast.success("Enlace copiado");
  };

  return (
    <Card className="overflow-hidden">
      <div className="relative">
        {animal.cover ? (
          <img src={animal.cover} alt={`Foto de ${animal.name}`} className="aspect-[16/9] max-h-[26rem] w-full object-cover" />
        ) : (
          <AnimalPlaceholder species={animal.species} className="aspect-[16/9] max-h-[26rem] w-full" />
        )}
        <div className="absolute left-4 top-4 flex gap-2">
          <Badge className="bg-surface/95 shadow-sm">
            <SpeciesIcon species={animal.species} /> {animal.species_label}
          </Badge>
          {animal.status !== "ACTIVE" && <Badge variant="warning">{animal.status === "PAUSED" ? "En pausa" : "Oculto"}</Badge>}
        </div>
        <DemoBadge show={animal.is_demo} className="absolute right-4 top-4" />
      </div>
      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
            <h1 className="text-4xl font-semibold">{animal.name}</h1>
            <span className="pb-1 text-muted">
              {animal.sex_label} · {animal.approx_age}
            </span>
          </div>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <MapPin className="size-4" aria-hidden /> {animal.area}, {animal.city} <span className="text-xs">(zona aproximada)</span>
          </p>
          {animal.personality && <p className="text-ink/85"><strong>Personalidad:</strong> {animal.personality}</p>}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <FeederChip user={animal.feeder} />
            <span className="flex items-center gap-1 text-sm font-semibold text-muted">
              <Users className="size-4" aria-hidden /> {followers} seguidores · {animal.sponsors_count} padrinos
            </span>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button variant={following ? "secondary" : "outline"} onClick={toggleFollow} loading={busy} aria-pressed={following}>
              {following ? <UserCheck /> : <UserPlus />} {following ? "Siguiendo" : "Seguir"}
            </Button>
            <Button variant="ghost" onClick={share}>
              <Share2 /> Compartir
            </Button>
            {!animal.can_manage && <ReportButton targetType="ANIMAL" targetId={animal.id} />}
          </div>
        </div>
        <div className="space-y-4 rounded-[var(--cc-radius-lg)] bg-surface-muted p-5">
          <p className="text-sm font-bold text-muted">Su plato este mes</p>
          <DonationProgress raised={animal.raised_this_month} goal={animal.monthly_goal} progress={animal.progress} />
          <p className="text-sm text-muted">
            Total recibido desde que llegó: <strong className="text-ink">{formatMoney(animal.total_raised)}</strong>
            {animal.daily_ration && <> · Ración: {animal.daily_ration}</>}
          </p>
          {animal.status === "ACTIVE" ? (
            <Button asChild variant="success" size="lg" className="w-full">
              <Link to={`/ayudar/${animal.slug}`}>
                <HandHeart /> Ayudar a {animal.name}
              </Link>
            </Button>
          ) : (
            <p className="text-sm font-semibold text-warning">Este perfil no está recibiendo donaciones por ahora.</p>
          )}
          {animal.top_sponsors.length > 0 && (
            <p className="text-xs text-muted">
              Le apoyan: {animal.top_sponsors.map((s) => s.display_name).join(", ")}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
