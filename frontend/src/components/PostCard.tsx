import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, MessageCircle, Send, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, Input } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/common";
import { ProfileAvatar } from "@/components/people";
import { ReportButton } from "@/components/ReportDialog";
import { feedApi } from "@/services";
import { useRequireAuth } from "@/hooks";
import { ApiError } from "@/lib/api";
import { cn, shareLink, timeAgo } from "@/lib/utils";
import type { Post } from "@/types/api";

function Comments({ post, onCount }: { post: Post; onCount: (delta: number) => void }) {
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const requireAuth = useRequireAuth();
  const { data, isLoading } = useQuery({ queryKey: ["comments", post.id], queryFn: () => feedApi.comments(post.id) });
  const add = useMutation({
    mutationFn: () => feedApi.comment(post.id, body.trim()),
    onSuccess: () => {
      setBody("");
      onCount(1);
      qc.invalidateQueries({ queryKey: ["comments", post.id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "No se pudo comentar."),
  });
  const remove = useMutation({
    mutationFn: (id: number) => feedApi.deleteComment(id),
    onSuccess: () => {
      onCount(-1);
      qc.invalidateQueries({ queryKey: ["comments", post.id] });
    },
  });

  return (
    <div className="space-y-3 border-t border-line px-5 py-4">
      {isLoading ? (
        <p className="text-sm text-muted">Cargando comentarios…</p>
      ) : data && data.length > 0 ? (
        <ul className="space-y-3">
          {data.map((c) => (
            <li key={c.id} className="flex gap-2.5">
              <ProfileAvatar user={c.author} className="size-8" />
              <div className="min-w-0 flex-1 rounded-[var(--cc-radius-md)] bg-surface-muted px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{c.author.display_name}</span>
                  <span className="text-xs text-muted">{timeAgo(c.created_at)}</span>
                </div>
                <p className="text-sm">{c.body}</p>
              </div>
              {c.can_delete && (
                <button
                  className="self-center rounded-full p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                  aria-label="Borrar comentario"
                  onClick={() => remove.mutate(c.id)}
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Sé la primera persona en comentar.</p>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim()) requireAuth(() => add.mutate());
        }}
      >
        <Input
          aria-label="Escribe un comentario"
          placeholder="Escribe algo bonito…"
          maxLength={500}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="h-10"
        />
        <Button type="submit" size="icon" aria-label="Enviar comentario" loading={add.isPending} disabled={!body.trim()}>
          {!add.isPending && <Send />}
        </Button>
      </form>
    </div>
  );
}

export function PostCard({ post, onDeleted }: { post: Post; onDeleted?: (id: number) => void }) {
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likes_count);
  const [commentsCount, setCommentsCount] = useState(post.comments_count);
  const [showComments, setShowComments] = useState(false);
  const requireAuth = useRequireAuth();

  const toggleLike = () =>
    requireAuth(async () => {
      const next = !liked;
      setLiked(next);
      setLikes((n) => n + (next ? 1 : -1));
      try {
        const r = await feedApi.like(post.id, next);
        setLiked(r.liked);
        setLikes(r.likes_count);
      } catch {
        setLiked(!next);
        setLikes((n) => n + (next ? -1 : 1));
        toast.error("No se pudo registrar tu like.");
      }
    });

  const share = async () => {
    const url = `${window.location.origin}/animales/${post.animal.slug}`;
    const r = await shareLink(`${post.animal.name} en Croquetas Club`, url);
    if (r === "copied") toast.success("Enlace copiado");
    if (r === "failed") toast.error("No se pudo compartir.");
  };

  const remove = async () => {
    if (!window.confirm("¿Borrar esta publicación?")) return;
    try {
      await feedApi.remove(post.id);
      toast.success("Publicación borrada");
      onDeleted?.(post.id);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "No se pudo borrar.");
    }
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 p-4">
        <Link to={`/animales/${post.animal.slug}`} className="shrink-0">
          {post.animal.cover ? (
            <img src={post.animal.cover} alt="" className="size-11 rounded-full object-cover ring-2 ring-sand" />
          ) : (
            <span className="flex size-11 items-center justify-center rounded-full bg-sand font-bold">{post.animal.name[0]}</span>
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/animales/${post.animal.slug}`} className="font-bold hover:underline">
            {post.animal.name}
          </Link>
          <p className="truncate text-xs text-muted">
            por {post.author.display_name} · {timeAgo(post.created_at)}
          </p>
        </div>
        <DemoBadge show={post.is_demo} />
      </div>
      <p className="whitespace-pre-line px-4 pb-3 leading-relaxed">{post.body}</p>
      {post.media.length > 0 && (
        <div className={cn("grid gap-0.5 bg-sand/40", post.media.length > 1 && "grid-cols-2")}>
          {post.media.map((m) =>
            m.kind === "VIDEO" ? (
              <video key={m.id} src={m.url} controls preload="metadata" playsInline className="max-h-[32rem] w-full bg-deep object-contain" />
            ) : (
              <img key={m.id} src={m.url} alt={`Foto de ${post.animal.name}`} loading="lazy" className="max-h-[32rem] w-full object-cover" />
            ),
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1 px-2 py-2">
        <Button variant="ghost" size="sm" onClick={toggleLike} aria-pressed={liked} aria-label={liked ? "Quitar me gusta" : "Me gusta"}>
          <Heart className={cn(liked && "fill-danger text-danger")} /> {likes}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setShowComments((v) => !v)} aria-expanded={showComments}>
          <MessageCircle /> {commentsCount}
        </Button>
        <Button variant="ghost" size="sm" onClick={share}>
          <Share2 /> Compartir
        </Button>
        <div className="ml-auto flex items-center">
          {post.can_manage ? (
            <Button variant="ghost" size="sm" onClick={remove}>
              <Trash2 /> Borrar
            </Button>
          ) : (
            <ReportButton targetType="POST" targetId={post.id} />
          )}
        </div>
      </div>
      {showComments && <Comments post={post} onCount={(d) => setCommentsCount((n) => n + d)} />}
    </Card>
  );
}
