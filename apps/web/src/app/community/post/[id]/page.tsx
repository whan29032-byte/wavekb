import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { notFound, redirect } from "next/navigation";
import { BOARDS, plainTextExcerpt } from "@wavekb/domain";
import { Button } from "@wavekb/ui";
import { HomeGlyph } from "@/components/home-glyph";
import { PostOwnerActions } from "@/components/post-owner-actions";
import { PostComments } from "@/components/post-comments";
import { PostEngagement } from "@/components/post-engagement";
import { PostViewTracker } from "@/components/post-view-tracker";
import { PublicStrategyChart } from "@/components/community/public-strategy-chart";
import { Pagination } from "@/components/pagination";
import { parsePage } from "@/lib/pagination";
import { ResearchAuthor } from "@/components/research-author";
import { ResearchBody } from "@/components/research-body";
import { ResearchLightbox } from "@/components/research-lightbox";
import { ResearchMedia } from "@/components/research-media";
import { ResearchTimeline } from "@/components/research-timeline";
import { normalizeResearchMediaList } from "@/lib/community/external-media";
import { getPost, listPostComments } from "@/lib/community/server-repository";
import { publicStrategyForPost } from "@/lib/community/public-strategy";
import { publicPostImageUrl } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/dal";
import { getMyProfile } from "@/lib/member/server-repository";
import { tradingViewEmbedUrl, type TradingViewPackage } from "@/lib/workbench/tradingview";
import { publicMetadata } from "@/lib/seo";

type PageProps = { params: Promise<{ id: string }>; searchParams?: Promise<{ page?: string | string[]; marker?: string | string[] }> };

export const dynamic = "force-dynamic";
const getPostForRoute = cache(getPost);

export async function generateMetadata({ params }: Pick<PageProps, "params">): Promise<Metadata> {
  const { id } = await params;
  const post = await getPostForRoute(id);
  if (!post || post.status === "hidden") {
    return { title: "帖子不可用", robots: { index: false, follow: false } };
  }
  return publicMetadata({
    title: post.title,
    description: plainTextExcerpt(post.body, 160) || `${BOARDS[post.board].title}公开帖子。`,
    path: `/community/post/${encodeURIComponent(id)}`,
    type: "article",
  });
}

export default async function PostPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const page = parsePage(query?.page);
  const [post, user] = await Promise.all([getPostForRoute(id), getCurrentUser()]);
  const strategy = post ? await publicStrategyForPost(post) : null;
  if (!user && !strategy) {
    const next = `/community/post/${encodeURIComponent(id)}${page > 1 ? `?page=${page}` : ""}`;
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  if (!post || post.status === "hidden") notFound();
  const marker = typeof query?.marker === "string" && strategy?.projection.markers.some(({ marker_key }) => marker_key === query.marker)
    ? query.marker : null;
  const [actorProfile, comments] = await Promise.all([
    user ? getMyProfile(user.id).catch(() => null) : null,
    listPostComments(id, page, marker),
  ]);
  const images = [...post.post_images].sort((a, b) => a.sort_order - b.sort_order);
  const chart = post.chart_package?.provider === "tradingview" ? post.chart_package as TradingViewPackage : null;
  const hasResearchMedia = normalizeResearchMediaList(post.external_references).length > 0;
  const hasEvidence = Boolean(chart?.symbol || strategy || images.length || hasResearchMedia);
  const boardPath = `/community/${post.board}`;
  const likeDisabledReason = user
    ? user.id === post.author_id
      ? "不能给自己的帖子点赞。"
      : actorProfile?.public_uid == null
        ? "完成 UID 激活后才能点赞。"
        : ""
    : "";

  return (
    <main className="mx-auto grid max-w-7xl gap-7 px-4 py-6 md:gap-10 md:px-6 md:py-9">
      <PostViewTracker postId={post.id} />
      <article className="grid min-w-0 gap-6 md:gap-9">
        <header className="mx-auto grid w-full max-w-4xl min-w-0 gap-3 border-b border-border pb-4 md:gap-4 md:pb-5">
          <Link href={boardPath} className="flex min-h-11 w-fit max-w-full items-center gap-2 rounded-sm text-sm text-muted-foreground hover:text-foreground hover:underline [overflow-wrap:anywhere]">
            <ArrowLeft aria-hidden size={17} className="shrink-0" />返回{BOARDS[post.board].title}
          </Link>
          <h1 className="type-editorial max-w-[20ic] text-title text-balance [overflow-wrap:anywhere]">{post.title}</h1>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-5 gap-y-2">
            <ResearchAuthor profile={post.profiles} createdAt={post.created_at} updatedAt={post.updated_at} />
            <nav aria-label="帖子导航" className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-sm text-primary">
              {hasEvidence ? <a href="#post-evidence" tabIndex={0} className="flex min-h-11 items-center gap-1.5 rounded-sm underline-offset-4 hover:underline"><HomeGlyph kind="analysis" size={18} className="shrink-0" />查看证据</a> : null}
              <a href="#post-discussion" tabIndex={0} className="flex min-h-11 items-center gap-1.5 rounded-sm underline-offset-4 hover:underline"><HomeGlyph kind="discussion" size={18} className="shrink-0" />查看评论</a>
            </nav>
          </div>
        </header>
        <section className="mx-auto w-full max-w-4xl min-w-0" aria-label="正文观点">
          <div className="max-w-[min(72ch,40ic)] [overflow-wrap:anywhere]"><ResearchBody body={post.body} /></div>
        </section>
        {hasEvidence ? (
          <section id="post-evidence" tabIndex={-1} className="grid min-w-0 scroll-mt-24 gap-8 md:gap-12" aria-label="研究证据">
            {chart?.symbol ? (
              <section className="research-section" aria-labelledby="post-chart-title">
                <header className="research-section-heading">
                  <h2 id="post-chart-title">TradingView 图表</h2>
                  <span>{chart.symbol} · {chart.interval}</span>
                </header>
                <iframe title={`${chart.symbol} TradingView 图表`} src={tradingViewEmbedUrl(chart)} className="aspect-video min-h-[420px] w-full rounded-card border border-border bg-surface-subtle max-md:min-h-[300px]" loading="lazy" referrerPolicy="no-referrer" />
              </section>
            ) : null}
            {strategy ? <section className="research-section" aria-label="公开策略图">
              <PublicStrategyChart key={marker ?? strategy.id} projection={strategy.projection}
                commentsPostId={post.id} activeMarkerKey={marker ?? undefined} />
            </section> : null}
            {images.length ? (
              <section className="research-section" aria-labelledby="post-images-title">
                <header className="research-section-heading">
                  <h2 id="post-images-title">研究图表</h2>
                  <span>点击图表可放大和查看原图。</span>
                </header>
                <ResearchLightbox assets={images.map((image, index) => ({ id: image.id, url: publicPostImageUrl(image.storage_path), alt: `${post.title}，图片 ${index + 1}`, caption: image.caption }))} />
              </section>
            ) : null}
            {hasResearchMedia ? <div className="mx-auto w-full max-w-4xl"><ResearchMedia references={post.external_references} /></div> : null}
          </section>
        ) : null}
        <div className="mx-auto grid w-full max-w-4xl min-w-0 gap-6 md:gap-8">
          <ResearchTimeline postId={post.id} createdAt={post.created_at} nodes={post.timeline_nodes} author={post.profiles} actorId={user?.id === post.author_id ? user.id : undefined} />
          <PostEngagement postId={post.id} initialViews={post.view_count ?? 0} initialLikes={post.like_count ?? 0} initialLiked={Boolean(post.liked_by_me)} actorId={user?.id} disabledReason={likeDisabledReason || undefined} />
          {user?.id === post.author_id ? <PostOwnerActions post={post} userId={user.id} /> : null}
        </div>
      </article>
      <div id="post-discussion" tabIndex={-1} className="mx-auto grid w-full max-w-4xl min-w-0 scroll-mt-24 gap-5 border-t border-border pt-5 md:pt-7">
        <PostComments key={`${post.id}:${marker ?? "all"}:${page}`} postId={post.id} comments={comments.items}
          actorId={user?.id} actorProfile={actorProfile} activeMember={actorProfile?.public_uid != null}
          commentsEnabled={post.comments_enabled} markerKey={marker} page={page} />
        {page > 1 || comments.hasNext ? <Pagination page={page} hasNext={comments.hasNext} pathname={`/community/post/${encodeURIComponent(id)}`} query={marker ? { marker } : undefined} fragment="post-discussion" /> : null}
      </div>
      <div className="mx-auto flex w-full max-w-4xl border-t border-border pt-5">
        <Button asChild variant="ghost" className="max-w-full gap-2 whitespace-normal">
          <Link href={boardPath} prefetch={false}>继续浏览{BOARDS[post.board].title}<ArrowRight aria-hidden size={17} /></Link>
        </Button>
      </div>
    </main>
  );
}
