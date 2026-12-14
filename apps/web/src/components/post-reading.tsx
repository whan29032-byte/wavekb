import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { BOARDS, type CommunityPost } from "@wavekb/domain";
import { Button } from "@wavekb/ui";
import { postCount } from "@/lib/knowledge/wave-example";
import { HomeGlyph } from "./home-glyph";
import { ResearchAuthor } from "./research-author";
import { ResearchBody } from "./research-body";
import { ResearchLightbox, type ResearchImageAsset } from "./research-lightbox";
import { ResearchTimeline } from "./research-timeline";
import { WaveComparison } from "./wave-comparison";
import styles from "./post-reading.module.css";

type PostReadingProps = {
  post: Pick<CommunityPost, "id" | "title" | "board" | "profiles" | "created_at" | "updated_at" | "body" | "timeline_nodes">;
  images: ResearchImageAsset[];
  charts?: ReactNode;
  media?: ReactNode;
  engagement: ReactNode;
  ownerActions?: ReactNode;
  timelineActorId?: string;
  children: ReactNode;
};

export function PostReading({ post, images, charts, media, engagement, ownerActions, timelineActorId, children }: PostReadingProps) {
  const boardPath = `/community/${post.board}`;
  const board = BOARDS[post.board].title;
  const count = post.board === "question_answers" ? postCount(post.body) : null;
  const hasFigure = Boolean(images.length || charts);
  const hasUpdates = post.timeline_nodes.length > 0;

  return (
    <main className={styles.reader}>
      <article className={styles.article} aria-labelledby="post-title" data-indexed={hasFigure || Boolean(media) || hasUpdates || undefined}>
        <header className={styles.header}>
          <Link href={boardPath} className={styles.back}><ArrowLeft aria-hidden size={17} />返回{board}</Link>
          <h1 id="post-title" tabIndex={-1} className="type-editorial text-title">{post.title}</h1>
          <div className={styles.byline}>
            <ResearchAuthor profile={post.profiles} createdAt={post.created_at} updatedAt={post.updated_at} />
            <div className={styles.engagement}>{engagement}</div>
          </div>
        </header>
        <nav aria-label="帖子导航" className={styles.shortcuts}>
          <span className={styles.indexTitle}>本文目录</span>
          {(hasFigure || Boolean(media)) && <a href="#post-evidence"><HomeGlyph kind="analysis" size={18} />查看证据</a>}
          {(hasFigure || Boolean(media) || hasUpdates) && <a href="#post-body"><HomeGlyph kind="source" size={18} />阅读正文</a>}
          {hasUpdates && <a href="#post-review"><HomeGlyph kind="replay" size={18} />观点追踪</a>}
          <a href="#post-discussion"><HomeGlyph kind="discussion" size={18} />查看评论</a>
          <a className={styles.return} href="#post-title">回到标题 ↑</a>
        </nav>

        <div className={styles.content}>
          {hasFigure && (
            <section id="post-evidence" tabIndex={-1} className={styles.evidence} aria-label="研究证据">
              {images.length ? (
                <section aria-labelledby="post-images-title">
                  <h2 id="post-images-title" className="sr-only">研究图表</h2>
                  <ResearchLightbox assets={images} className={styles.gallery} />
                  <p className={styles.hint}>点击图片可放大或查看原图。</p>
                </section>
              ) : charts}
            </section>
          )}

          <section id="post-body" className={styles.body} tabIndex={-1} aria-label="正文观点">
            <ResearchBody body={post.body} />
          </section>
          {count && (
            <section className={styles.comparison} aria-labelledby="post-comparison">
              <h2 className="type-heading text-lg" id="post-comparison">同图不同数浪 · 教学示意图</h2>
              <WaveComparison author={count} />
            </section>
          )}
          {images.length > 0 && charts}
          {media && <div id={!hasFigure ? "post-evidence" : undefined} tabIndex={-1} className={styles.column}>{media}</div>}
          {ownerActions && <div className={styles.column}>{ownerActions}</div>}
          {(hasUpdates || timelineActorId) && (
            <div id="post-review" className={styles.column} tabIndex={-1}>
              <ResearchTimeline postId={post.id} createdAt={post.created_at} nodes={post.timeline_nodes} author={post.profiles} actorId={timelineActorId} />
            </div>
          )}
        </div>
      </article>
      <div id="post-discussion" tabIndex={-1} className={styles.discussion}>{children}</div>
      <div className={styles.end}>
        <Button asChild variant="ghost">
          <Link href={boardPath} prefetch={false}>继续浏览{board}<ArrowRight aria-hidden size={17} /></Link>
        </Button>
      </div>
    </main>
  );
}
