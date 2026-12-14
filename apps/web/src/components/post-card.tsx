import Link from "next/link";
import { ChatCircle, Eye, Heart, ImageSquare } from "@phosphor-icons/react/dist/ssr";
import { BOARDS, plainTextExcerpt, type CommunityPost } from "@wavekb/domain";
import { Badge } from "@wavekb/ui";
import { AvatarFrame, IdentityName, Nameplate } from "@/components/nameplate";
import { PostCardPreview, type PostPreview } from "./post-card-preview";
import { parseEditableStructuredPost } from "@/lib/community/research-catalog";
import { postCount, prices } from "@/lib/knowledge/wave-example";
import { WavePlot } from "./wave-plot";
import styles from "./post-card.module.css";

const dateFormatter = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "short", day: "numeric", timeZone: "Asia/Shanghai" });
type PreviewPost = Pick<CommunityPost, "id" | "board" | "title" | "created_at" | "body" | "status" | "post_images">;

export function ResearchSummary({ post, compact = false }: { post: Pick<CommunityPost, "body" | "board">; compact?: boolean }) {
  // Only display explicitly authored fields, never guessed symbol or timeframe defaults.
  const draft = parseEditableStructuredPost(post.body, post.board);
  const limit = compact ? 52 : 150;
  if (!draft) {
    const count = post.board === "question_answers" ? postCount(post.body) : null;
    const excerpt = count ? post.body.split("\n").slice(1).join("\n").trim() : post.body;
    // Remove only the sync job's trailing attribution from summaries, never the post itself.
    const body = post.board === "video_sharing"
      ? excerpt.replace(/(?:^|\n\n)本帖由作者授权同步自 YouTube。原视频：https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}\s*$/, "").trim() || "YouTube 同步视频"
      : excerpt;
    return (
      <div className={styles.summary}>
        {count && <strong>同图标浪 · A {prices[count.a]} → B {prices[count.b]} → C 36</strong>}
        {body && <p>{plainTextExcerpt(body, limit)}</p>}
      </div>
    );
  }
  const context = [draft.instrument, draft.timeframe].filter(Boolean).join(" · ");
  const rows = [
    ["首选", draft.primaryCount], ["备选", draft.alternateCount],
    [post.board === "case_submission" ? "失效条件" : post.board === "review_answers" ? "走势与偏差" : "适用边界", draft.invalidation],
    ["想讨论", draft.question],
  ].filter(([, value]) => value);
  const fallback = draft.evidence || draft.notes || draft.application || draft.confirmation;
  const idea = compact
    ? draft.question || draft.primaryCount || draft.thesis || draft.alternateCount || draft.invalidation || fallback
    : draft.thesis || (!rows.length ? fallback : "");
  return (
    <div className={styles.summary}>
      {context && <strong>{context}</strong>}
      {idea && <p>{plainTextExcerpt(idea, compact ? 48 : 120)}</p>}
      {!compact && rows.length > 0 && (
        <dl className={styles.points}>
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{plainTextExcerpt(value, 80)}</dd></div>
          ))}
        </dl>
      )}
      {!idea && !context && !rows.length && <p>{plainTextExcerpt(post.body, limit)}</p>}
    </div>
  );
}

function Author({ post, avatar = false }: { post: CommunityPost; avatar?: boolean }) {
  const profile = post.profiles;
  if (!profile?.public_uid) return <span>{profile?.display_name || "UID 未设置"}</span>;
  return (
    <Link href={`/member/${profile.public_uid}`} prefetch={false} className={styles.author}>
      {avatar && <AvatarFrame profile={profile} size="small" />}
      <IdentityName profile={profile} />
      <Nameplate uid={profile.public_uid} style={profile.nameplate_style} compact />
    </Link>
  );
}

function Counts({ post, withinBoard = false }: { post: CommunityPost; withinBoard?: boolean }) {
  return (
    <>
      {(!withinBoard || post.view_count != null) && (
        <span className={styles.metric}><Eye aria-hidden size={15} /><span className={withinBoard ? "sr-only" : undefined}>浏览</span>{(post.view_count ?? 0).toLocaleString("zh-CN")}</span>
      )}
      {(!withinBoard || post.like_count != null) && (
        <span className={styles.metric}><Heart aria-hidden size={15} /><span className={withinBoard ? "sr-only" : undefined}>点赞</span>{(post.like_count ?? 0).toLocaleString("zh-CN")}</span>
      )}
    </>
  );
}

function PictureCount({ post }: { post: PreviewPost }) {
  return post.post_images.length ? <span className={styles.metric}><ImageSquare aria-hidden size={15} />{post.post_images.length} 张图</span> : null;
}

type PostCardProps = (
  | { compact: true; post: PreviewPost; withinBoard?: never; profileEntry?: never }
  | { compact?: false; post: CommunityPost; withinBoard?: boolean; profileEntry?: boolean }
) & { previews?: PostPreview[] };

export function PostCard({ post, compact, withinBoard, profileEntry, previews = [] }: PostCardProps) {
  const href = `/community/post/${post.id}`;
  const date = <time dateTime={post.created_at}>{dateFormatter.format(new Date(post.created_at))}</time>;
  if (profileEntry) {
    return (
      <article className={styles.profileEntry}>
        <div className={styles.details}>
          <Badge variant="neutral" size="sm">{BOARDS[post.board].title}</Badge>
          {date}
          <PictureCount post={post} />
          {post.profiles?.public_uid ? <Nameplate uid={post.profiles.public_uid} style={post.profiles.nameplate_style} compact /> : null}
        </div>
        <h3 className="type-heading text-lg md:text-xl">
          <Link href={href} prefetch={false}>{post.title}</Link>
        </h3>
        <ResearchSummary post={post} />
        <footer className={styles.details}>
          <Counts post={post} />
          <Link href={href + "#post-discussion"} prefetch={false} className={styles.discuss}>
            <ChatCircle aria-hidden size={17} />{post.comments_enabled ? "参与讨论" : "查看讨论"}
          </Link>
        </footer>
      </article>
    );
  }
  if (compact || withinBoard) {
    const count = post.board === "question_answers" ? postCount(post.body) : null;
    return (
      <article className={compact ? styles.compact : styles.entry}>
        <Link href={href} prefetch={false} aria-label={post.title} className={styles.story}>
          <div className={styles.copy}>
            {compact && <div className={styles.details}><span>{BOARDS[post.board].title}</span>{date}</div>}
            <h3 className="type-heading">{post.title}</h3>
            <ResearchSummary post={post} compact={compact} />
          </div>
          {post.status === "published" && (previews.length ? (
            <PostCardPreview key={previews.map(({ url }) => url).join("|")} images={previews} compact={compact} />
          ) : count ? (
            <div className={styles.wave}><WavePlot count={count} /></div>
          ) : null)}
        </Link>
        {!compact && (
          <footer className={styles.meta}>
            <div className={styles.details}><Author post={post} avatar />{date}</div>
            <div className={styles.details}>
              <PictureCount post={post} />
              <Counts post={post} withinBoard />
              <Link href={href + "#post-discussion"} prefetch={false} className={styles.discuss}>
                <ChatCircle aria-hidden size={16} />{post.comments_enabled ? "参与讨论" : "查看讨论"}
              </Link>
            </div>
          </footer>
        )}
      </article>
    );
  }

  return (
    <article className="group grid min-w-0 surface-card surface-card-interactive gap-3 p-5 md:p-6">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <Badge variant="neutral" size="sm">{BOARDS[post.board].title}</Badge>
        <Author post={post} />
        {date}
        <PictureCount post={post} />
      </div>
      <h2 className="type-heading text-lg [overflow-wrap:anywhere] md:text-xl">
        <Link href={href} className="rounded-sm hover:underline focus-visible:underline group-hover:text-primary">
          {post.title}
        </Link>
      </h2>
      <p className="max-w-[72ch] text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere] md:text-base">{plainTextExcerpt(post.body)}</p>
      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-subtle pt-3 text-xs text-muted-foreground">
        <Counts post={post} />
      </footer>
    </article>
  );
}
