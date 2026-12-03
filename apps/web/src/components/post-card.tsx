import Link from "next/link";
import { Eye, Heart, ImageSquare } from "@phosphor-icons/react/dist/ssr";
import { BOARDS, plainTextExcerpt, type CommunityPost } from "@wavekb/domain";
import { Badge, cn } from "@wavekb/ui";
import { IdentityName, Nameplate } from "@/components/nameplate";

const dateFormatter = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "short", day: "numeric" });

export function PostCard({ post, withinBoard = false }: { post: CommunityPost; withinBoard?: boolean }) {
  const Title = withinBoard ? "h3" : "h2";
  const hasViews = !withinBoard || post.view_count != null;
  const hasLikes = !withinBoard || post.like_count != null;
  const counts = <>
    {hasViews ? <span className="inline-flex items-center gap-1.5"><Eye aria-hidden size={15} /><span className={withinBoard ? "sr-only" : undefined}>浏览</span><span className="tabular-nums">{(post.view_count ?? 0).toLocaleString("zh-CN")}</span></span> : null}
    {hasLikes ? <span className="inline-flex items-center gap-1.5"><Heart aria-hidden size={15} /><span className={withinBoard ? "sr-only" : undefined}>点赞</span><span className="tabular-nums">{(post.like_count ?? 0).toLocaleString("zh-CN")}</span></span> : null}
  </>;
  const metadata = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {withinBoard ? null : <Badge variant="neutral" size="sm">{BOARDS[post.board].title}</Badge>}
      {post.profiles?.public_uid ? <Link href={`/member/${post.profiles.public_uid}`} className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium hover:text-foreground hover:underline"><IdentityName profile={post.profiles} /><Nameplate uid={post.profiles.public_uid} style={post.profiles.nameplate_style} compact /></Link> : <span>{post.profiles?.display_name || "UID 未设置"}</span>}
      <time dateTime={post.created_at}>{dateFormatter.format(new Date(post.created_at))}</time>
      {post.post_images.length > 0 ? (
        <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums"><ImageSquare aria-hidden size={15} />{post.post_images.length} 张图</span>
      ) : null}
      {withinBoard ? counts : null}
    </div>
  );
  return (
    <article className={cn("group grid min-w-0", withinBoard ? "gap-2 py-4 [overflow-wrap:anywhere] md:py-5" : "surface-card surface-card-interactive gap-3 p-5 md:p-6")}>
      {withinBoard ? null : metadata}
      <Title className="type-heading text-lg [overflow-wrap:anywhere] md:text-xl">
        <Link href={`/community/post/${post.id}`} className="rounded-sm hover:underline focus-visible:underline group-hover:text-primary">
          {post.title}
        </Link>
      </Title>
      <p className="max-w-[72ch] text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere] md:text-base">
        {plainTextExcerpt(post.body)}
      </p>
      {withinBoard ? metadata : (
        <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-subtle pt-3 text-xs text-muted-foreground">
          {counts}
        </footer>
      )}
    </article>
  );
}
