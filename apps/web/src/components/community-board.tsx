import Link from "next/link";
import { ArrowUpRight, CaretDown, PencilSimpleLine, X } from "@phosphor-icons/react/dist/ssr";
import { BOARDS, COMMUNITY_NAV_BOARD_SLUGS, type BoardSlug, type CommunityPost } from "@wavekb/domain";
import { Button, PageHeader } from "@wavekb/ui";
import { EmptyBoard } from "./empty-board";
import { HomeGlyph } from "./home-glyph";
import { Pagination } from "./pagination";
import { PostCard } from "./post-card";
import type { PostPreview } from "./post-card-preview";
import layout from "@/app/community/[board]/board.module.css";
import styles from "./community-board.module.css";

const destinations = {
  case_submission: { glyph: "analysis", hint: "贴一张图，比较两种标浪方案。" },
  idea_sharing: { glyph: "discussion", hint: "聊聊你对某条规则或走势的理解。" },
  video_sharing: { glyph: "replay", hint: "回看当时的判断和后来的实际走势。" },
  question_answers: { glyph: "question", hint: "指出数浪时卡住的地方，请大家解答。" },
} as const;

function BoardPicker({ board }: { board: BoardSlug }) {
  return (
    <>
      <Button type="button" variant="secondary" popoverTarget="board-destinations">
        选择板块<CaretDown aria-hidden size={15} />
      </Button>
      <div id="board-destinations" popover="auto" className={styles.picker} role="region" aria-labelledby="board-picker-title">
        <header className="flex items-center justify-between gap-2">
          <h2 className="type-editorial text-2xl" id="board-picker-title">选择发帖板块</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="关闭选板" popoverTarget="board-destinations" popoverTargetAction="hide">
            <X aria-hidden size={20} />
          </Button>
        </header>
        {COMMUNITY_NAV_BOARD_SLUGS.map((slug) => (
          <Link key={slug} href={`/community/${slug}/new`} prefetch={false} className={styles.destination}>
            <HomeGlyph kind={destinations[slug].glyph} size={24} className="text-primary" />
            <span className="grid min-w-0 gap-1">
              <span className="flex flex-wrap items-center gap-x-2">
                <strong>{BOARDS[slug].title}</strong>
                {slug === board && <span className="text-xs font-medium text-primary">当前板块</span>}
              </span>
              <span className="text-sm leading-relaxed text-muted-foreground">{destinations[slug].hint}</span>
            </span>
            <ArrowUpRight aria-hidden size={18} />
          </Link>
        ))}
      </div>
    </>
  );
}

function BoardNavigation({ board }: { board: BoardSlug }) {
  return (
    <nav className={styles.navigation} aria-labelledby="board-navigation-title">
      <h2 id="board-navigation-title" className="sr-only text-sm text-muted-foreground lg:not-sr-only lg:px-3">社区板块</h2>
      <ul className={layout.boardLinks}>
        {COMMUNITY_NAV_BOARD_SLUGS.map((slug) => (
          <li key={slug} className="min-w-0">
            <Link href={`/community/${slug}`} aria-current={slug === board ? "page" : undefined} className={styles.tab}>
              <HomeGlyph kind={destinations[slug].glyph} size={19} className="shrink-0" />
              <span className="min-w-0">{BOARDS[slug].title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

type BoardProps = {
  board: BoardSlug;
  configured: boolean;
  entries: { post: CommunityPost; previews: PostPreview[] }[];
  total: number;
  page: number;
  hasNext: boolean;
};

export function CommunityBoard({ board, entries, total, page, hasNext, configured }: BoardProps) {
  const boardPath = `/community/${board}`;
  const pastEnd = configured && page > 1 && !entries.length;
  return (
    <main className="mx-auto grid max-w-6xl min-w-0 gap-4 px-4 py-6 md:gap-7 md:px-6 md:py-10">
      <PageHeader
        title={BOARDS[board].title}
        description={BOARDS[board].description}
        className="pb-4 md:pb-6"
        actions={configured && <>
          {(entries.length > 0 || pastEnd) && (
            <Button asChild>
              <Link href={`${boardPath}/new`} prefetch={false}><PencilSimpleLine aria-hidden size={18} />发帖</Link>
            </Button>
          )}
          <BoardPicker board={board} />
        </>}
      />
      <div className={layout.workspace}>
        <BoardNavigation board={board} />
        <section className="grid min-w-0 content-start gap-3" aria-labelledby="board-feed-title">
          <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 id="board-feed-title" className="type-heading text-lg">最新帖子</h2>
            {total > 0 && <p className="text-sm tabular-nums text-muted-foreground">{total.toLocaleString("zh-CN")} 篇帖子</p>}
          </header>
          {entries.length ? (
            <ol role="list" className={layout.feed} aria-label={`${BOARDS[board].title}的帖子`}>
              {entries.map(({ post, previews }) => (
                <li key={post.id} className="min-w-0">
                  <PostCard post={post} withinBoard previews={previews} />
                </li>
              ))}
            </ol>
          ) : <EmptyBoard board={board} configured={configured} pastEnd={pastEnd} />}
          {entries.length > 0 && (page > 1 || hasNext) && (
            <Pagination page={page} hasNext={hasNext} pathname={boardPath} />
          )}
        </section>
      </div>
    </main>
  );
}
