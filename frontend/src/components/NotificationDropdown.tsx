import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlays";
import { notificationsApi } from "@/services";
import { cn, timeAgo } from "@/lib/utils";

export function NotificationDropdown() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const unread = useQuery({ queryKey: ["notifications", "unread"], queryFn: notificationsApi.unread, refetchInterval: 60_000 });
  const list = useQuery({ queryKey: ["notifications", "list"], queryFn: () => notificationsApi.list() });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const readAll = useMutation({ mutationFn: notificationsApi.readAll, onSuccess: invalidate });
  const count = unread.data?.count ?? 0;

  return (
    <DropdownMenu onOpenChange={(o) => o && list.refetch()}>
      <DropdownMenuTrigger
        className="relative flex size-10 items-center justify-center rounded-full text-ink hover:bg-surface-muted"
        aria-label={count ? `Notificaciones, ${count} sin leer` : "Notificaciones"}
      >
        <Bell className="size-5" />
        {count > 0 && (
          <span className="absolute right-1 top-1 flex min-w-4.5 items-center justify-center rounded-full bg-danger px-1 text-[0.65rem] font-extrabold leading-4.5 text-white">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between px-1 pt-1">
          <DropdownMenuLabel>Notificaciones</DropdownMenuLabel>
          {count > 0 && (
            <button
              className="mr-2 flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold text-success hover:bg-success-soft"
              onClick={(e) => {
                e.preventDefault();
                readAll.mutate();
              }}
            >
              <CheckCheck className="size-3.5" /> Marcar todo
            </button>
          )}
        </div>
        <DropdownMenuSeparator />
        <div className="max-h-96 overflow-y-auto p-1.5">
          {list.data?.results.length ? (
            list.data.results.map((n) => (
              <DropdownMenuItem
                key={n.id}
                className={cn("flex-col items-start gap-0.5", !n.read_at && "bg-primary/10")}
                onSelect={async () => {
                  if (!n.read_at) await notificationsApi.read(n.id).catch(() => undefined);
                  invalidate();
                  if (n.link) navigate(n.link);
                }}
              >
                <span className="font-bold">{n.title}</span>
                {n.body && <span className="line-clamp-2 text-xs font-normal text-muted">{n.body}</span>}
                <span className="text-[0.7rem] font-normal text-muted">{timeAgo(n.created_at)}</span>
              </DropdownMenuItem>
            ))
          ) : (
            <p className="px-3 py-8 text-center text-sm text-muted">
              {list.isLoading ? "Cargando…" : "Aún no tienes notificaciones."}
            </p>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
