import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Newspaper } from "lucide-react";
import { PostCard } from "@/components/PostCard";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common";
import { Button } from "@/components/ui/button";
import { feedApi } from "@/services";

export function usePostFeed(opts: { animal?: string; following?: boolean; species?: string }) {
  return useInfiniteQuery({
    queryKey: ["feed", opts],
    queryFn: ({ pageParam }) => feedApi.page({ ...opts, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next,
  });
}

export function PostList({
  animal,
  following,
  species,
  emptyText = "Todavía no hay publicaciones.",
}: {
  animal?: string;
  following?: boolean;
  species?: string;
  emptyText?: string;
}) {
  const qc = useQueryClient();
  const q = usePostFeed({ animal, following, species });
  if (q.isLoading) return <ListSkeleton rows={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const posts = q.data?.pages.flatMap((p) => p.results) ?? [];
  if (!posts.length) return <EmptyState icon={Newspaper} title={emptyText} />;
  return (
    <div className="space-y-5">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} onDeleted={() => qc.invalidateQueries({ queryKey: ["feed"] })} />
      ))}
      {q.hasNextPage && (
        <div className="flex justify-center">
          <Button variant="outline" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            Cargar más
          </Button>
        </div>
      )}
    </div>
  );
}
