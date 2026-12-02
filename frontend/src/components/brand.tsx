import { cn } from "@/lib/utils";

/** Marca: un plato con una croqueta y dos orejas (perro y gato). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-9", className)} aria-hidden>
      <rect width="64" height="64" rx="18" fill="#F49B45" />
      {/* oreja de gato */}
      <path d="M17 26 L21 12 L29 22 Z" fill="#513D32" />
      {/* oreja de perro */}
      <path d="M47 21 C53 19 56 26 52 33 L45 28 Z" fill="#513D32" />
      <circle cx="32" cy="31" r="15" fill="#FFF8ED" />
      <circle cx="26.5" cy="29" r="2.2" fill="#513D32" />
      <circle cx="37.5" cy="29" r="2.2" fill="#513D32" />
      <path d="M29 35 Q32 38 35 35" stroke="#513D32" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      {/* plato */}
      <path d="M12 46 H52 C50 53 44 56 32 56 C20 56 14 53 12 46 Z" fill="#438B68" />
      <circle cx="26" cy="45" r="2.5" fill="#F2D7B5" />
      <circle cx="32" cy="44" r="2.5" fill="#F2D7B5" />
      <circle cx="38" cy="45" r="2.5" fill="#F2D7B5" />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="font-display text-xl font-semibold leading-none tracking-tight text-ink">
          Croquetas<span className="text-primary"> Club</span>
        </span>
      )}
    </span>
  );
}
