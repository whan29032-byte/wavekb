"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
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

export function PostComments({ postId, comments, actorId, actorProfile, commentsEnabled, activeMember, markerKey = null, page = 1 }: {
  postId: string;
  comments: PostComment[];
  actorId?: string;
  actorProfile?: PublicProfile | null;
  commentsEnabled: boolean;
  activeMember: boolean;
  markerKey?: string | null;
  page?: number;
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
  const [files, setFiles] = useState<File[]>([]);
  const previews = useMemo(() => files.map((file) => ({ file, url: URL.createObjectURL(file) })), [files]);
  useEffect(() => () => previews.forEach((preview) => URL.revokeObjectURL(preview.url)), [previews]);

  const persistedIds = new Set(comments.map((comment) => comment.id));
  const items = [...comments, ...added.filter((comment) => !persistedIds.has(comment.id))];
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
    if (!actorId) return;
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
    const selected = Array.from(event.target.files ?? []).slice(0, 4);
    const invalid = selected.find((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024);
    if (invalid) {
      setError("评论图片只支持 JPG、PNG 或 WebP，且每张不超过 5MB。");
      event.target.value = "";
      return;
    }
    setError("");
    setFiles(selected);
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
            return (
              <article key={comment.id} id={`comment-${comment.id}`} className={`grid min-w-0 gap-2 py-4 [overflow-wrap:anywhere] ${comment.parent_id ? "ms-2 border-s border-border ps-3 md:ms-5 md:ps-4" : ""}`}>
                <header className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex min-w-0 items-center gap-2">
                    {comment.profiles ? <AvatarFrame profile={comment.profiles} size="small" /> : null}
                    {comment.profiles?.public_uid ? <Link href={`/member/${comment.profiles.public_uid}`} className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-medium hover:underline"><IdentityName profile={comment.profiles} /><Nameplate uid={comment.profiles.public_uid} style={comment.profiles.nameplate_style} compact /></Link> : <span>{comment.profiles?.display_name || "UID 未设置"}</span>}
                  </span>
                  <time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString("zh-CN")}</time>
                  {markerKey === null && comment.marker_key && (
                    <Link href={`/community/post/${encodeURIComponent(postId)}?marker=${encodeURIComponent(comment.marker_key)}#comments-title`}
                      className="font-semibold text-primary hover:underline">查看对应成交</Link>
                  )}
                </header>
                <p className="whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{comment.body}</p>
                {comment.images?.length ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {comment.images.map((image) => {
                      const url = publicPostImageUrl(image.storage_path);
                      return url ? <a key={image.id} href={url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface-subtle"><img src={url} alt="评论图片" className="aspect-square w-full object-cover" loading="lazy" /></a> : null;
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
          <Field>
            <Label htmlFor="commentBody">发表评论</Label>
            <Textarea ref={composer} id="commentBody" name="body" required minLength={1} maxLength={2000} placeholder="写下可核验的观点或问题" className="scroll-mt-24" aria-describedby={composerDescription || undefined} />
          </Field>
          <Field>
            <Label htmlFor="commentImages">图片（可选，最多 4 张）</Label>
            <input id="commentImages" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={pending} onChange={selectFiles} className="block w-full min-w-0 rounded-[var(--radius-control)] border border-border-strong bg-surface px-3 py-2 text-sm file:mr-3 file:rounded-[var(--radius-control)] file:border-0 file:bg-surface-subtle file:px-3 file:py-1.5 file:text-sm file:font-medium" />
          </Field>
          {previews.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {previews.map((preview) => (
                <div key={preview.url} className="relative overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface-subtle">
                  <img src={preview.url} alt={preview.file.name} className="aspect-square w-full object-cover" />
                  <button type="button" className="absolute top-1 right-1 rounded-md bg-background/90 px-2 py-1 text-xs font-semibold text-destructive" onClick={() => setFiles((current) => current.filter((file) => file !== preview.file))}>移除</button>
                </div>
              ))}
            </div>
          ) : null}
          {error ? <FieldMessage id="comment-error" role="alert">{error}</FieldMessage> : null}
          <Button className="w-fit" type="submit" disabled={!hydrated || pending}>{pending ? "正在发布" : replyTo ? "发布回复" : "发表评论"}</Button>
        </form>
      ) : null}
      {error && !canComment ? <FieldMessage role="alert">{error}</FieldMessage> : null}
    </section>
  );
}
