import type { ReactNode } from "react";
import { BadgeCheck, Dog, Heart, type LucideIcon, PawPrint, Shield, Sparkles } from "lucide-react";
import { Avatar, Card } from "@/components/ui/primitives";
import { cn, formatDate } from "@/lib/utils";
import type { BadgeItem, PublicUser } from "@/types/api";

export function ProfileAvatar({ user, className }: { user: Pick<PublicUser, "display_name" | "avatar">; className?: string }) {
  return <Avatar src={user.avatar} name={user.display_name} className={className} />;
}

export function FeederChip({ user }: { user: PublicUser }) {
  return (
    <span className="inline-flex items-center gap-2">
      <ProfileAvatar user={user} className="size-8" />
      <span className="text-sm font-bold">{user.display_name}</span>
      {user.feeder_verified && <BadgeCheck className="size-4 text-success" aria-label="Alimentador verificado" />}
    </span>
  );
}

const BADGE_ICONS: Record<string, LucideIcon> = { PawPrint, Dog, Shield, Heart, Sparkles };

export function SponsorBadge({ badge }: { badge: BadgeItem }) {
  const Icon = BADGE_ICONS[badge.icon] ?? PawPrint;
  return (
    <Card
      className={cn(
        "flex flex-col items-center gap-2 p-4 text-center transition-opacity",
        badge.earned ? "border-success/30" : "opacity-60 grayscale",
      )}
      aria-label={`${badge.name}: ${badge.earned ? "obtenida" : "bloqueada"}`}
    >
      <span
        className={cn(
          "flex size-14 items-center justify-center rounded-full",
          badge.earned ? "bg-mint text-deep" : "bg-sand/70 text-muted",
        )}
      >
        <Icon className="size-7" aria-hidden />
      </span>
      <span className="font-display text-base font-semibold leading-tight">{badge.name}</span>
      <span className="text-xs text-muted">{badge.description}</span>
      <span className={cn("text-xs font-bold", badge.earned ? "text-success" : "text-muted")}>
        {badge.earned ? `Obtenida ${formatDate(badge.awarded_at)}` : "Por desbloquear"}
      </span>
    </Card>
  );
}

export function StatisticsCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "success" | "primary" | "warning";
}) {
  const tones = {
    default: "bg-sand/60 text-ink",
    success: "bg-success-soft text-success",
    primary: "bg-primary/20 text-primary-fg",
    warning: "bg-warning-soft text-warning",
  };
  return (
    <Card className="flex items-start gap-4 p-5">
      {Icon && (
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-[var(--cc-radius-md)]", tones[tone])}>
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-sm font-semibold text-muted">{label}</p>
        <p className="font-display text-2xl font-semibold leading-tight text-ink">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
    </Card>
  );
}
