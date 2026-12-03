import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BOARD_SLUGS, BOARDS, COMMUNITY_NAV_BOARD_SLUGS, isBoardSlug } from "@wavekb/domain";
import { Button, PageHeader } from "@wavekb/ui";
import { EmptyBoard } from "@/components/empty-board";
import { HomeGlyph } from "@/components/home-glyph";
import { PostCard } from "@/components/post-card";
import { Pagination } from "@/components/pagination";
import { parsePage } from "@/lib/pagination";
import { publicSupabaseConfig } from "@/lib/env";
import { listPosts } from "@/lib/community/server-repository";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import styles from "./board.module.css";

type PageProps = { params: Promise<{ board: string }>; searchParams?: Promise<{ page?: string | string[] }> };

const boardGlyphs = {
  case_submission: "analysis",
  idea_sharing: "discussion",
  video_sharing: "replay",
  question_answers: "question",
} as const;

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
  const configured = publicSupabaseConfig().configured;
  const boardPath = `/community/${board}`;
  const pastEnd = configured && page > 1 && posts.length === 0;

  return (
    <main className="mx-auto grid max-w-6xl gap-4 px-4 py-8 md:gap-7 md:px-6 md:py-12">
      <PageHeader
        title={BOARDS[board].title}
        description={BOARDS[board].description}
        actions={configured && (posts.length > 0 || pastEnd) ? (
          <Button asChild><Link href={`${boardPath}/new`}><HomeGlyph kind="discussion" size={18} />发帖</Link></Button>
        ) : undefined}
      />
      <div className={styles.workspace}>
        <nav className="grid min-w-0 self-start gap-1.5 border-b border-border pb-3 lg:border-e lg:border-b-0 lg:pe-5 lg:pb-0" aria-labelledby="board-navigation-title">
          <h2 id="board-navigation-title" className="sr-only text-sm font-medium text-muted-foreground lg:not-sr-only lg:px-2">社区板块</h2>
          <ul className={styles.boardLinks}>
            {COMMUNITY_NAV_BOARD_SLUGS.map((slug) => (
              <li key={slug} className="min-w-0">
                <Link
                  href={`/community/${slug}`}
                  aria-current={slug === board ? "page" : undefined}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-control px-2 py-1.5 text-center text-sm font-medium transition-colors [overflow-wrap:anywhere] lg:justify-start lg:text-left ${slug === board ? "bg-primary-selected text-primary underline underline-offset-4" : "text-muted-foreground hover:bg-surface hover:text-foreground"}`}
                >
                  <HomeGlyph kind={boardGlyphs[slug]} size={18} className="shrink-0" />
                  <span className="min-w-0">{BOARDS[slug].title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <section className="grid min-w-0 gap-2" aria-labelledby="board-feed-title">
          <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
            <h2 id="board-feed-title" className="type-heading">最新帖子</h2>
            {result && result.total > 0 ? <p className="tabular-nums text-muted-foreground">{result.total.toLocaleString("zh-CN")} 篇帖子</p> : null}
          </header>
          {posts.length ? (
            <ol role="list" className={styles.feed} aria-label={`${BOARDS[board].title}的帖子`}>
              {posts.map((post) => (
                <li key={post.id} className="min-w-0">
                  <PostCard post={post} withinBoard />
                </li>
              ))}
            </ol>
          ) : <EmptyBoard board={board} configured={configured} pastEnd={pastEnd} />}
          {result && posts.length > 0 && (page > 1 || result.hasNext) ? (
            <Pagination page={page} hasNext={result.hasNext} pathname={boardPath} />
          ) : null}
        </section>
      </div>
    </main>
  );
}
