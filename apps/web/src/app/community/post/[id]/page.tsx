import type { Metadata } from "next";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { BOARDS, plainTextExcerpt } from "@wavekb/domain";
import { PostReading } from "@/components/post-reading";
import { PostOwnerActions } from "@/components/post-owner-actions";
import { PostComments } from "@/components/post-comments";
import { PostEngagement } from "@/components/post-engagement";
import { PostViewTracker } from "@/components/post-view-tracker";
import { PublicStrategyChart } from "@/components/community/public-strategy-chart";
import { Pagination } from "@/components/pagination";
import { parsePage } from "@/lib/pagination";
import { boardPostPreviews } from "@/lib/community/post-previews";
import { ResearchMedia } from "@/components/research-media";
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
  const likeDisabledReason = user
    ? user.id === post.author_id
      ? "不能给自己的帖子点赞。"
      : actorProfile?.public_uid == null
        ? "完成 UID 激活后才能点赞。"
        : ""
    : "";

  const charts = chart?.symbol || strategy ? (
    <div className="grid min-w-0 gap-8">
      {chart?.symbol && (
        <section className="research-section" aria-labelledby="post-chart-title">
          <header className="research-section-heading">
            <h2 id="post-chart-title">TradingView 图表</h2>
            <span>{chart.symbol} · {chart.interval}</span>
          </header>
          <iframe title={`${chart.symbol} TradingView 图表`} src={tradingViewEmbedUrl(chart)} className="aspect-video min-h-[420px] w-full rounded-card border border-border bg-surface-subtle max-md:min-h-[300px]" loading="lazy" referrerPolicy="no-referrer" />
        </section>
      )}
      {strategy && (
        <section className="research-section" aria-label="公开策略图">
          <PublicStrategyChart key={marker ?? strategy.id} projection={strategy.projection}
            commentsPostId={post.id} activeMarkerKey={marker ?? undefined} />
        </section>
      )}
    </div>
  ) : null;

  return (
    <>
      <PostViewTracker postId={post.id} />
      <PostReading
        post={post}
        images={images.map((image, index) => ({ id: image.id, url: publicPostImageUrl(image.storage_path), alt: `${post.title}，图片 ${index + 1}`, caption: image.caption }))}
        charts={charts}
        media={hasResearchMedia ? <ResearchMedia references={post.external_references} /> : null}
        engagement={<PostEngagement postId={post.id} initialViews={post.view_count ?? 0} initialLikes={post.like_count ?? 0} initialLiked={Boolean(post.liked_by_me)} actorId={user?.id} disabledReason={likeDisabledReason || undefined} />}
        ownerActions={user?.id === post.author_id ? <PostOwnerActions post={post} userId={user.id} /> : null}
        timelineActorId={user?.id === post.author_id ? user.id : undefined}
      >
        <PostComments key={`${post.id}:${marker ?? "all"}:${page}`} postId={post.id} comments={comments.items}
          chartImages={user ? boardPostPreviews(post) : []}
          actorId={user?.id} actorProfile={actorProfile} activeMember={actorProfile?.public_uid != null}
          commentsEnabled={post.comments_enabled} markerKey={marker} page={page} />
        {page > 1 || comments.hasNext ? <Pagination page={page} hasNext={comments.hasNext} pathname={`/community/post/${encodeURIComponent(id)}`} query={marker ? { marker } : undefined} fragment="post-discussion" /> : null}
      </PostReading>
    </>
  );
}
