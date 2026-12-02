import { useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/common";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlays";
import { Select } from "@/components/ui/primitives";
import { PostList } from "@/features/feed/PostList";
import { useAuthStore } from "@/stores/auth";
import { useDocumentTitle } from "@/hooks";

export default function FeedPage() {
  useDocumentTitle("Feed");
  const user = useAuthStore((s) => s.user);
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "siguiendo" && user ? "siguiendo" : "todos";
  const species = params.get("species") || "";
  const update = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Feed" title="Lo último de la calle" description="Fotos, videos e historias publicadas por las personas alimentadoras." />
      <Tabs value={tab} onValueChange={(v) => update("tab", v === "todos" ? "" : v)}>
        <div className="flex flex-col gap-3 sm:flex-row">
          <TabsList className="sm:max-w-xs">
            <TabsTrigger value="todos">Todos</TabsTrigger>
            <TabsTrigger value="siguiendo" disabled={!user} title={user ? undefined : "Inicia sesión para ver a quién sigues"}>
              Siguiendo
            </TabsTrigger>
          </TabsList>
          <Select aria-label="Especie" value={species} onChange={(e) => update("species", e.target.value)} className="sm:w-44">
            <option value="">Perros y gatos</option>
            <option value="DOG">Solo perros</option>
            <option value="CAT">Solo gatos</option>
          </Select>
        </div>
        <TabsContent value="todos">
          <PostList species={species} />
        </TabsContent>
        <TabsContent value="siguiendo">
          <PostList following species={species} emptyText="Aún no sigues a ningún animalito con publicaciones." />
        </TabsContent>
      </Tabs>
    </div>
  );
}
