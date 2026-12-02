import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  Compass,
  Download,
  HandHeart,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Map,
  Newspaper,
  type LucideIcon,
  Scale,
  Settings,
  ShieldCheck,
  UserRound,
  Utensils,
} from "lucide-react";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { Avatar } from "@/components/ui/primitives";
import { NotificationDropdown } from "@/components/NotificationDropdown";
import { authApi } from "@/lib/api";
import { useInstallPrompt } from "@/hooks";
import { cn } from "@/lib/utils";
import { isVerifiedFeeder, roleHome, useAuthStore } from "@/stores/auth";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

export const PUBLIC_NAV: NavItem[] = [
  { to: "/", label: "Inicio", icon: Home, end: true },
  { to: "/explorar", label: "Explorar", icon: Compass },
  { to: "/feed", label: "Feed", icon: Newspaper },
  { to: "/mapa", label: "Mapa", icon: Map },
  { to: "/transparencia", label: "Transparencia", icon: Scale },
];

function usePanelNav(): NavItem[] {
  const user = useAuthStore((s) => s.user);
  if (!user) return [];
  const items: NavItem[] = [{ to: "/panel/patrocinador", label: "Mi panel", icon: LayoutDashboard }];
  if (isVerifiedFeeder(user)) items.push({ to: "/panel/alimentador", label: "Alimentador", icon: Utensils });
  if (user.role === "ADMIN") items.push({ to: "/panel/admin", label: "Administración", icon: ShieldCheck });
  items.push({ to: "/configuracion", label: "Configuración", icon: Settings });
  return items;
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex items-center gap-3 rounded-full px-4 py-2.5 text-[0.95rem] font-bold transition-colors [&_svg]:size-5",
    isActive ? "bg-primary/20 text-ink" : "text-muted hover:bg-surface-muted hover:text-ink",
  );

/** Barra lateral en escritorio (lg+). */
export function ResponsiveSidebar() {
  const panel = usePanelNav();
  const { canInstall, install } = useInstallPrompt();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r border-line bg-surface/70 px-4 py-5 lg:flex">
      <Link to="/" className="px-2" aria-label="Croquetas Club, inicio">
        <Logo />
      </Link>
      <nav aria-label="Principal" className="flex flex-col gap-1">
        {PUBLIC_NAV.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end} className={linkClass}>
            <i.icon aria-hidden /> {i.label}
          </NavLink>
        ))}
      </nav>
      {panel.length > 0 && (
        <nav aria-label="Mi cuenta" className="flex flex-col gap-1">
          <p className="px-4 text-xs font-extrabold uppercase tracking-widest text-muted">Mi cuenta</p>
          {panel.map((i) => (
            <NavLink key={i.to} to={i.to} className={linkClass}>
              <i.icon aria-hidden /> {i.label}
            </NavLink>
          ))}
        </nav>
      )}
      <div className="mt-auto space-y-2">
        <Button asChild className="w-full" size="lg">
          <Link to="/ayudar">
            <HandHeart /> Ayudar ahora
          </Link>
        </Button>
        {canInstall && (
          <Button variant="outline" className="w-full" onClick={install}>
            <Download /> Instalar app
          </Button>
        )}
      </div>
    </aside>
  );
}

/** Navegación inferior en móvil. */
export function MobileNavigation() {
  const user = useAuthStore((s) => s.user);
  const items: NavItem[] = [
    { to: "/", label: "Inicio", icon: Home, end: true },
    { to: "/explorar", label: "Explorar", icon: Compass },
    { to: "/ayudar", label: "Ayudar", icon: HandHeart },
    { to: "/feed", label: "Feed", icon: Newspaper },
    user
      ? { to: roleHome(user), label: "Panel", icon: LayoutDashboard }
      : { to: "/entrar", label: "Entrar", icon: LogIn },
  ];
  return (
    <nav
      aria-label="Navegación móvil"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid h-[var(--mobile-nav-h)] max-w-md grid-cols-5">
        {items.map((i) => (
          <li key={i.to + i.label}>
            <NavLink
              to={i.to}
              end={i.end}
              className={({ isActive }) =>
                cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-[0.7rem] font-bold",
                  isActive ? "text-ink" : "text-muted",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                      isActive && "bg-primary/25",
                      i.to === "/ayudar" && "bg-primary text-primary-fg",
                    )}
                  >
                    <i.icon className="size-5" aria-hidden />
                  </span>
                  {i.label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function UserMenu() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const panel = usePanelNav();
  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
          <Link to="/entrar">Entrar</Link>
        </Button>
        <Button asChild size="sm">
          <Link to="/registro">Crear cuenta</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1">
      <NotificationDropdown />
      <DropdownMenu>
        <DropdownMenuTrigger className="rounded-full" aria-label="Menú de usuario">
          <Avatar name={user.display_name} src={user.profile?.avatar} className="size-9 ring-2 ring-sand" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="normal-case tracking-normal">
            <span className="block text-sm font-bold text-ink">{user.display_name}</span>
            <span className="block text-xs font-semibold text-muted">{user.email}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {panel.map((i) => (
            <DropdownMenuItem key={i.to} onSelect={() => navigate(i.to)}>
              <i.icon /> {i.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={async () => {
              await authApi.logout();
              navigate("/");
            }}
          >
            <LogOut /> Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function TopBar({ showNav = false }: { showNav?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-cream/90 backdrop-blur">
      <div className="mx-auto flex h-[var(--header-h)] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" aria-label="Croquetas Club, inicio" className={cn(!showNav && "lg:hidden")}>
          <Logo />
        </Link>
        {showNav && (
          <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
            {PUBLIC_NAV.slice(1).map((i) => (
              <NavLink
                key={i.to}
                to={i.to}
                className={({ isActive }) =>
                  cn("rounded-full px-4 py-2 text-sm font-bold", isActive ? "bg-primary/20" : "text-muted hover:text-ink")
                }
              >
                {i.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-2">
          {showNav && (
            <Button asChild size="sm" variant="success" className="hidden md:inline-flex">
              <Link to="/ayudar">
                <HandHeart /> Ayudar ahora
              </Link>
            </Button>
          )}
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface/60 pb-[calc(var(--mobile-nav-h)+1.5rem)] pt-10 lg:pb-10">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:grid-cols-3 sm:px-6">
        <div className="space-y-3">
          <Logo />
          <p className="text-sm text-muted">
            Financiamos exclusivamente la alimentación de perros y gatos en situación de calle. No somos refugio,
            clínica ni centro de adopción.
          </p>
        </div>
        <nav aria-label="Plataforma" className="flex flex-col gap-2 text-sm font-semibold">
          <Link to="/explorar" className="hover:underline">Explorar animalitos</Link>
          <Link to="/transparencia" className="hover:underline">Transparencia</Link>
          <Link to="/configuracion?tab=alimentador" className="hover:underline">Quiero ser alimentador</Link>
        </nav>
        <nav aria-label="Legal" className="flex flex-col gap-2 text-sm font-semibold">
          <Link to="/legal/privacidad" className="hover:underline">Aviso de privacidad</Link>
          <Link to="/legal/terminos" className="hover:underline">Términos y condiciones</Link>
          <Link to="/legal/donaciones" className="hover:underline">Política de donaciones y reembolsos</Link>
        </nav>
      </div>
      <p className="mx-auto mt-8 max-w-6xl px-4 text-xs text-muted sm:px-6">
        © {new Date().getFullYear()} Croquetas Club · Hecho en México con <UserRound className="inline size-3" aria-hidden /> y croquetas.
      </p>
    </footer>
  );
}
