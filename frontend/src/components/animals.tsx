import { Link } from "react-router-dom";
import { Cat, Dog, Heart, MapPin, Users } from "lucide-react";
import { Badge, Card, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/common";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { AnimalCard as AnimalCardT, Species } from "@/types/api";

export function SpeciesIcon({ species, className }: { species: Species; className?: string }) {
  const Icon = species === "DOG" ? Dog : Cat;
  return <Icon className={className} aria-hidden />;
}

export function AnimalPlaceholder({ species, className }: { species: Species; className?: string }) {
  return (
    <div className={cn("flex items-center justify-center bg-sand/70 text-ink/40", className)}>
      <SpeciesIcon species={species} className="size-16" />
    </div>
  );
}

export function DonationProgress({
  raised,
  goal,
  progress,
  compact = false,
}: {
  raised: string;
  goal: string;
  progress: number;
  compact?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-extrabold text-success">{formatMoney(raised, { compact })}</span>
        <span className="text-muted">
          de {formatMoney(goal, { compact })} {compact ? "este mes" : "de meta mensual"}
        </span>
      </div>
      <Progress value={progress} label={`Meta de alimentación del mes: ${progress}%`} />
    </div>
  );
}

export function AnimalCard({ animal }: { animal: AnimalCardT }) {
  return (
    <Card className="group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <Link to={`/animales/${animal.slug}`} className="relative block" aria-label={`Ver perfil de ${animal.name}`}>
        {animal.cover ? (
          <img
            src={animal.cover}
            alt={`${animal.name}, ${animal.species_label.toLowerCase()}`}
            loading="lazy"
            className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <AnimalPlaceholder species={animal.species} className="aspect-[4/3] w-full" />
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <Badge className="bg-surface/95 shadow-sm">
            <SpeciesIcon species={animal.species} /> {animal.species_label}
          </Badge>
          {animal.sponsors_count < 5 && <Badge variant="primary">Necesita padrinos</Badge>}
        </div>
        <DemoBadge show={animal.is_demo} className="absolute right-3 top-3" />
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xl font-semibold">
              <Link to={`/animales/${animal.slug}`} className="hover:text-primary-fg hover:underline">
                {animal.name}
              </Link>
            </h3>
            <span className="text-xs font-semibold text-muted">{animal.approx_age}</span>
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
            <MapPin className="size-3.5" aria-hidden /> {animal.area}, {animal.city}
          </p>
        </div>
        <p className="line-clamp-2 text-sm leading-relaxed text-ink/85">{animal.short_story}</p>
        <div className="mt-auto space-y-3">
          <DonationProgress raised={animal.raised_this_month} goal={animal.monthly_goal} progress={animal.progress} compact />
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-3 text-xs font-semibold text-muted">
              <span className="flex items-center gap-1" title="Seguidores">
                <Users className="size-3.5" aria-hidden /> {animal.followers_count}
              </span>
              <span className="flex items-center gap-1" title="Padrinos">
                <Heart className="size-3.5" aria-hidden /> {animal.sponsors_count}
              </span>
            </span>
            <Button asChild size="sm">
              <Link to={`/ayudar/${animal.slug}`}>Patrocinar</Link>
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
