"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { ImageSquare } from "@phosphor-icons/react";
import { useCallback, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import type { PostComment, PublicProfile } from "@wavekb/domain";
import { HomeGlyph } from "@/components/home-glyph";
import { AvatarFrame, IdentityName, Nameplate } from "@/components/nameplate";
import { Button, Field, FieldMessage, Label, Textarea } from "@wavekb/ui";
import { trackAnalytics } from "@/lib/analytics/client";
import { authContinuationPath } from "@/lib/auth/return-path";
import { addPostComment, deletePostComment } from "@/lib/community/client-repository";
import { publicPostImageUrl } from "@/lib/env";
import { paginationHref } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/client";
import { ChartComment, ChartCommentText, type ChartCommentImage, type ChartView } from "./chart-comment";

function CommentImagePreview({ file }: { file: File }) {
  const show = useCallback((element: HTMLImageElement | null) => {
    if (!element) return;
    const url = URL.createObjectURL(file);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={show} alt={file.name} className="aspect-video w-full rounded-control border border-border bg-surface-subtle object-contain" />;
}

export function PostComments({ postId, comments, actorId, actorProfile, commentsEnabled, activeMember, markerKey = null, page = 1, chartImages }: {
  postId: string;
  comments: PostComment[];
  actorId?: string;
  actorProfile?: PublicProfile | null;
  commentsEnabled: boolean;
  activeMember: boolean;
  markerKey?: string | null;
  page?: number;
  chartImages?: ChartCommentImage[];
}) {
  const [added, setAdded] = useState<PostComment[]>([]);
  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const replyTrigger = useRef<HTMLButtonElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [chartView, setChartView] = useState<ChartView | null>(null);
  const [files, setFiles] = useState<File[]>([]);

  const persistedIds = new Set(comments.map((comment) => comment.id));
  const items = [...comments, ...added.filter((comment) => !persistedIds.has(comment.id))];
  const visibleParents = new Map(items.filter((item) => item.post_id === postId && item.status === "visible" && !item.parent_id)
    .map((item) => [item.id, item]));
  const canComment = commentsEnabled && activeMember && Boolean(actorId);
  const postPath = `/community/post/${encodeURIComponent(postId)}`;
  const markerQuery = markerKey ? { marker: markerKey } : undefined;
  const discussionPath = `${paginationHref(postPath, page, markerQuery)}#post-discussion`;
  const composerDescription = [replyTo && "comment-reply-context", error && "comment-error"].filter(Boolean).join(" ");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canComment || !actorId || pending) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = String(form.get("body") ?? "").trim();
    const parentId = replyTo?.parent_id ? replyTo.parent_id : replyTo?.id ?? null;
    setPending(true);
    setError("");
    try {
      const created = await addPostComment(createClient(), {
        postId,
        userId: actorId,
        parentId,
        body,
        files,
        ...(parentId === null && markerKey !== null ? { markerKey } : {}),
      });
      trackAnalytics("comment_published", "community");
      setAdded((current) => [...current, {
        ...created,
        profiles: actorProfile ?? null,
      }]);
      formElement.reset();
      setChartView(null);
      setFiles([]);
      setReplyTo(null);
      replyTrigger.current = null;
      setPending(false);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "评论发布失败，请重试。");
      setPending(false);
    }
  }

  async function remove(commentId: string) {
    if (!actorId || pending || !window.confirm("确定删除这条评论吗？删除后无法撤销。")) return;
    setPending(true);
    setError("");
    try {
      await deletePostComment(createClient(), commentId);
      window.location.reload();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "评论删除失败，请重试。");
      setPending(false);
    }
  }

  function selectFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!selected.length) return;
    if (selected.length + files.length > 4) {
      setError(`每条评论最多 4 张图片。已保留 ${files.length} 张，本次选择的图片未添加。`);
      return;
    }
    const invalid = selected.find((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024);
    if (invalid) {
      setError("评论图片只支持 JPG、PNG 或 WebP，且每张不超过 5MB。");
      return;
    }
    setError("");
    setFiles((current) => [...current, ...selected]);
  }

  return (
    <section className="grid min-w-0 gap-4" aria-labelledby="comments-title">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="comments-title" tabIndex={-1} className="scroll-mt-24 text-heading font-semibold">{markerKey ? "这笔成交的讨论" : "评论"}</h2>
          <span className="text-sm tabular-nums text-muted-foreground">本页 {items.length} 条</span>
          {markerKey ? <Link href={`${postPath}#comments-title`}
            className="text-sm text-primary hover:underline">查看全部评论</Link> : null}
        </div>
        {canComment ? <Button asChild variant="secondary"><a href="#commentBody" tabIndex={0}><HomeGlyph kind="discussion" size={18} />参与讨论</a></Button> : commentsEnabled ? (
          <Button asChild variant="secondary" className="w-fit max-w-full whitespace-normal text-center">
            <Link href={authContinuationPath(actorId ? "/activate-uid" : "/login", discussionPath)}>{actorId ? "激活 UID 后发表评论" : "登录后发表评论"}</Link>
          </Button>
        ) : null}
      </header>
      {items.length ? (
        <div className="grid min-w-0 divide-y divide-border border-y border-border">
          {items.map((comment) => {
            const canDelete = Boolean(actorId) && actorId === comment.author_id;
            const parent = comment.parent_id ? visibleParents.get(comment.parent_id) : undefined;
            return (
              <article key={comment.id} id={`comment-${comment.id}`} className={`grid min-w-0 scroll-mt-24 gap-3 py-5 [overflow-wrap:anywhere] target:bg-surface-subtle ${comment.parent_id ? "ms-2 border-s-2 border-border ps-3 md:ms-6 md:ps-5" : ""}`}>
                <header className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  <span className="flex min-w-0 items-center gap-2">
                    {comment.profiles ? <AvatarFrame profile={comment.profiles} size="small" /> : null}
                    {comment.profiles?.public_uid ? <Link href={`/member/${comment.profiles.public_uid}`} className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium hover:underline"><IdentityName profile={comment.profiles} /><Nameplate uid={comment.profiles.public_uid} style={comment.profiles.nameplate_style} compact /></Link> : <span>{comment.profiles?.display_name || "UID 未设置"}</span>}
                  </span>
                  <time className="tabular-nums" dateTime={comment.created_at} suppressHydrationWarning>{new Date(comment.created_at).toLocaleString("zh-CN", { dateStyle: "medium", timeStyle: "short" })}</time>
                  {markerKey === null && comment.marker_key && (
                    <Link href={`/community/post/${encodeURIComponent(postId)}?marker=${encodeURIComponent(comment.marker_key)}#comments-title`}
                      className="font-semibold text-primary hover:underline">查看对应成交</Link>
                  )}
                </header>
                {parent && <a href={`#comment-${parent.id}`} className="inline-flex min-h-8 w-fit max-w-full items-center text-sm text-primary hover:underline">
                  回复 {parent.profiles?.display_name || "原评论"} ↗
                </a>}
                <p className="min-w-0 whitespace-pre-wrap text-base leading-7 [overflow-wrap:anywhere]">
                  {canComment && chartImages?.length && comment.post_id === postId && comment.status === "visible" && comment.body.includes("【数浪图 ") ? (
                    <ChartCommentText comment={comment} images={chartImages} pending={pending} compare={(view) => {
                      setChartView(view);
                      document.getElementById("chart-comment-toggle")?.focus();
                    }} />
                  ) : comment.body}
                </p>
                {comment.images?.length ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {comment.images.map((image, index) => {
                      const url = publicPostImageUrl(image.storage_path);
                      return url ? <a key={image.id} href={url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-control border border-border bg-surface-subtle"><img src={url} alt={`评论图片 ${index + 1}，在新窗口查看原图`} className="aspect-video w-full object-contain" loading="lazy" /></a> : null;
                    })}
                  </div>
                ) : null}
                {canComment || canDelete ? (
                  <footer className="flex flex-wrap gap-2">
                    {canComment ? <Button type="button" variant="ghost" disabled={pending} onClick={(event) => {
                      replyTrigger.current = event.currentTarget;
                      setReplyTo(comment);
                      composer.current?.focus();
                    }}>回复</Button> : null}
                    {canDelete ? <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive-surface hover:text-destructive" disabled={pending} onClick={() => void remove(comment.id)}>删除</Button> : null}
                  </footer>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="grid justify-items-start gap-3 border-y border-border py-4 text-sm text-muted-foreground">
          <p>{page > 1 ? "这一页没有评论。" : "还没有评论。"}</p>
          {page > 1 ? <Button asChild variant="secondary"><Link href={`${paginationHref(postPath, 1, markerQuery)}#post-discussion`}>返回评论首页</Link></Button> : null}
        </div>
      )}
      {!commentsEnabled ? <p className="text-sm text-muted-foreground">作者已关闭这篇帖子的评论。</p> : canComment ? (
        <form className="grid min-w-0 gap-4" onSubmit={submit}>
          {replyTo ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-subtle px-3 py-2 text-sm">
              <p id="comment-reply-context" role="status" className="[overflow-wrap:anywhere]">回复 {replyTo.profiles?.display_name || "该评论"}</p>
              <Button type="button" variant="ghost" onClick={() => {
                setReplyTo(null);
                replyTrigger.current?.focus();
                replyTrigger.current = null;
              }}>取消回复</Button>
            </div>
          ) : null}
          {chartImages?.length ? (
            <ChartComment key={`${postId}:${actorId}:${added.length}`} postId={postId} images={chartImages}
              comments={items} composer={composer} pending={pending} view={chartView} setView={setChartView} />
          ) : null}
          <Field>
            <Label htmlFor="commentBody">发表评论</Label>
            <Textarea ref={composer} id="commentBody" name="body" required minLength={1} maxLength={2000} placeholder={replyTo ? "写下你的回复…" : "说说你怎么数，或指出图中有疑问的位置…"} className="scroll-mt-24" aria-describedby={composerDescription || undefined} />
          </Field>
          {files.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {files.map((file, index) => (
                <div key={index} className="grid min-w-0 gap-1">
                  <CommentImagePreview file={file} />
                  <Button type="button" variant="ghost" disabled={pending} aria-label={`移除图片 ${index + 1}`} onClick={() => {
                    setFiles((current) => current.filter((_, i) => i !== index));
                    setError("");
                  }}>移除</Button>
                </div>
              ))}
            </div>
          ) : null}
          {error ? <FieldMessage id="comment-error" role="alert">{error}</FieldMessage> : null}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <Label htmlFor="commentImages" className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-control px-1 text-primary hover:underline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring has-disabled:cursor-not-allowed">
                <ImageSquare aria-hidden size={20} className="shrink-0" />
                图片<span className="sr-only">（可选，最多 4 张）</span>
                <input id="commentImages" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={pending || files.length === 4}
                  aria-describedby="comment-image-limit" onChange={selectFiles} className="sr-only" />
              </Label>
              <span role="status" id="comment-image-limit" className="text-sm tabular-nums text-muted-foreground">已选 {files.length}/4 张，每张不超过 5 MB</span>
            </div>
            <Button type="submit" disabled={!hydrated || pending}>{pending ? "正在发布" : replyTo ? "发布回复" : "发表评论"}</Button>
          </div>
        </form>
      ) : null}
      {error && !canComment ? <FieldMessage role="alert">{error}</FieldMessage> : null}
    </section>
  );
}
