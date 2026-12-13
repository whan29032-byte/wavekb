import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BOARD_SLUGS, isBoardSlug } from "@wavekb/domain";
import { CommunityBoard } from "@/components/community-board";
import { boardPostPreviews } from "@/lib/community/post-previews";
import { getCurrentUser } from "@/lib/auth/dal";
import { parsePage } from "@/lib/pagination";
import { publicSupabaseConfig } from "@/lib/env";
import { listPosts } from "@/lib/community/server-repository";
import { publicPageMetadata } from "@/lib/public-page-metadata";

type PageProps = { params: Promise<{ board: string }>; searchParams?: Promise<{ page?: string | string[] }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return BOARD_SLUGS.map((board) => ({ board }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { board } = await params;
  return publicPageMetadata("community", board);
}

export default async function BoardPage({ params, searchParams }: PageProps) {
  const { board } = await params;
  if (!isBoardSlug(board)) notFound();
  const page = parsePage((await searchParams)?.page);
  const result = await listPosts(board, 20, page).catch((error: unknown) => {
    // PostgREST can reject an offset past the end instead of returning an empty page.
    if (page > 1 && error && typeof error === "object" && "code" in error && error.code === "PGRST103") return null;
    throw error;
  });
  const posts = result?.items ?? [];
  const showPreviews = posts.some((post) => post.post_images.length)
    && Boolean(await getCurrentUser().catch(() => null));
  return (
    <CommunityBoard
      board={board}
      page={page}
      configured={publicSupabaseConfig().configured}
      total={result?.total ?? 0}
      hasNext={result?.hasNext ?? false}
      entries={posts.map((post) => ({ post, previews: showPreviews ? boardPostPreviews(post) : [] }))}
    />
  );
}
