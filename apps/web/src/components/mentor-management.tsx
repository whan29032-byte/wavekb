"use client";

/* eslint-disable @next/next/no-img-element -- Mentor cover previews include local Blob and dynamic Supabase URLs. */

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, ChatsCircle, PencilSimple, Plus, Trash, X } from "@phosphor-icons/react";
import { formatMentorPrice, type MentorOffer, type MentorPaymentClaim, type MentorSettings, type MentorStudent } from "@wavekb/domain";
import { Button, Field, FieldMessage, Input, Label, Textarea } from "@wavekb/ui";
import { createClient } from "@/lib/supabase/client";
import { reviewMentorPaymentClaim, saveMentorOffer, saveMentorPaymentMethod } from "@/lib/mentor/client-repository";
import { COURSE_COVER_FALLBACK, courseCoverSrc, removeMentorOfferCoverWithClient, replaceMentorOfferCoverWithClient, validateCourseCoverFile } from "@/lib/mentor/course-images";
import { MentorUsdtAddressForms } from "./mentor-usdt-address-form";

const serviceLabels: Record<MentorStudent["access_status"], string> = { active: "辅导中", expired: "已到期", completion_requested: "待学员确认结束", completed: "已完成", disputed: "结束有异议", revoked: "已撤销", refunded: "已退款" };

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/permission|row-level|claim_access_denied|jwt|auth/i.test(message)) return "当前账号没有权限执行这项操作。";
  if (/claim_already_reviewed/i.test(message)) return "这条付款声明已经处理，请刷新页面。";
  return message || "操作没有完成，请稍后重试。";
}

type ManagedClaim = MentorPaymentClaim & { thread_id?: string | null };

export function MentorManagement({ initialSettings, initialStudents, initialClaims }: { initialSettings: MentorSettings; initialStudents: MentorStudent[]; initialClaims: ManagedClaim[] }) {
  const [offers, setOffers] = useState(initialSettings.offers);
  const [claims, setClaims] = useState(initialClaims);
  const [editingOffer, setEditingOffer] = useState<MentorOffer | null>(null);
  const [offerPending, setOfferPending] = useState(false);
  const [reviewingClaim, setReviewingClaim] = useState<string | null>(null);
  const [offerStatus, setOfferStatus] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [claimError, setClaimError] = useState("");
  const mentorId = initialSettings.profile.id;
  const previewSrc = coverPreview || (editingOffer?.image_url ? courseCoverSrc(editingOffer.image_url, mentorId, editingOffer.id) : "");

  useEffect(() => () => { if (coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview); }, [coverPreview]);

  function beginEditOffer(offer: MentorOffer | null) {
    setEditingOffer(offer);
    setCoverFile(null);
    setCoverPreview("");
    setOfferStatus("");
  }

  function selectCover(file: File | null) {
    if (!file) return;
    try {
      validateCourseCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
      setCoverFile(file);
      setOfferStatus("课程封面已选择，保存方案后上传。");
    } catch (error) {
      setCoverFile(null);
      setCoverPreview("");
      setOfferStatus(friendlyError(error));
    }
  }

  async function removeCover() {
    if (!editingOffer?.image_url || !window.confirm("移除这门课程的封面？课程将改用默认封面。")) return;
    setOfferPending(true);
    setOfferStatus("正在移除课程封面…");
    try {
      const result = await removeMentorOfferCoverWithClient(createClient(), mentorId, editingOffer.id, editingOffer.image_url);
      const updated = { ...editingOffer, image_url: null };
      setEditingOffer(updated);
      setOffers((current) => current.map((offer) => offer.id === updated.id ? updated : offer));
      setCoverFile(null);
      setCoverPreview("");
      setOfferStatus(result.cleanupWarning || "课程封面已移除，将显示默认封面。");
    } catch (error) {
      setOfferStatus(friendlyError(error));
    } finally {
      setOfferPending(false);
    }
  }

  async function submitOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setOfferPending(true);
    setOfferStatus("");
    const data = new FormData(form);
    const openedCover = editingOffer?.image_url ?? null;
    let saved: MentorOffer | undefined;
    try {
      const client = createClient();
      saved = await saveMentorOffer(client, {
        id: editingOffer?.id,
        mentorId,
        name: String(data.get("name") || ""),
        description: String(data.get("description") || ""),
        price: Number(data.get("price")),
        durationDays: Number(data.get("durationDays")),
        weeklyQuestions: Number(data.get("weeklyQuestions")),
        active: data.get("active") === "on",
        sortOrder: Number(data.get("sortOrder")),
      });
      if (coverFile) {
        if ((saved.image_url ?? null) !== openedCover) {
          updateOfferList(saved);
          setEditingOffer(saved);
          setCoverFile(null);
          setCoverPreview("");
          setOfferStatus("方案已保存。其他编辑已更新封面，请重新选择图片。");
          return;
        }
        const cover = await replaceMentorOfferCoverWithClient(client, {
          mentorId,
          offerId: saved.id,
          currentImageUrl: openedCover,
          file: coverFile,
          onProgress: (progress) => setOfferStatus(progress === "uploading" ? "正在上传课程封面…" : progress === "saving" ? "正在保存课程封面…" : progress === "cleaning" ? "正在清理旧课程封面…" : "课程封面已上传。"),
        });
        saved = { ...saved, image_url: cover.imageUrl };
        setOfferStatus(cover.cleanupWarning || "服务方案和课程封面已保存。");
      } else {
        setOfferStatus("服务方案已保存。");
      }
      updateOfferList(saved);
      setEditingOffer(null);
      setCoverFile(null);
      setCoverPreview("");
      form.reset();
    } catch (error) {
      if (saved) {
        updateOfferList(saved);
        setEditingOffer(saved);
      }
      setOfferStatus(saved ? `方案已保存。 ${friendlyError(error)}` : friendlyError(error));
    } finally {
      setOfferPending(false);
    }
  }

  function updateOfferList(saved: MentorOffer) {
    setOffers((current) => [...current.filter((offer) => offer.id !== saved.id), saved]
      .sort((a, b) => (a.sort_order ?? 100) - (b.sort_order ?? 100)));
  }

  async function reviewClaim(claim: MentorPaymentClaim, confirm: boolean) {
    const action = confirm ? "确认已收到这笔款项并发放辅导权益" : "拒绝这条付款声明";
    if (!window.confirm(`${action}？`)) return;
    setReviewingClaim(claim.claim_id);
    setClaimError("");
    try {
      const threadId = await reviewMentorPaymentClaim(createClient(), claim.claim_id, confirm);
      setClaims((current) => current.map((item) => item.claim_id === claim.claim_id ? { ...item, status: confirm ? "confirmed" : "rejected", thread_id: threadId } : item));
    } catch (error) {
      setClaimError(friendlyError(error));
    } finally {
      setReviewingClaim(null);
    }
  }

  return (
    <div className="grid gap-8">
      <section className="grid gap-5" aria-labelledby="mentor-claims-title"><header><h2 id="mentor-claims-title" className="text-2xl font-semibold">待核对付款</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">只在实际到账后确认。确认会立即创建权益和专属会话，不能仅凭付款备注判断。</p></header>{claimError ? <FieldMessage role="alert">{claimError}</FieldMessage> : null}{claims.length ? <div className="grid gap-3">{claims.map((claim) => { const threadId = claim.thread_id; return <article key={claim.claim_id} className="grid gap-4 rounded-xl border bg-surface p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong>{claim.display_name}</strong>{claim.public_uid ? <Link href={`/member/${claim.public_uid}`} className="text-xs text-primary hover:underline">UID {claim.public_uid}</Link> : null}<span className={`rounded-md px-2 py-1 text-xs font-medium ${claim.status === "submitted" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{claim.status === "submitted" ? "等待核对" : claim.status === "confirmed" ? "已确认" : claim.status === "rejected" ? "已拒绝" : "已取消"}</span></div><p className="mt-2 text-sm"><strong>{claim.offer_name}</strong><span className="ml-2 tabular-nums text-muted-foreground">{formatMentorPrice(claim.amount_cents, claim.currency)}</span></p><p className="mt-1 text-xs text-muted-foreground">{claim.payment_label || "未标记收款方式"}，提交于 {new Date(claim.submitted_at).toLocaleString("zh-CN")}</p>{claim.buyer_note ? <p className="mt-3 rounded-lg bg-muted p-3 text-sm leading-6">付款备注：{claim.buyer_note}</p> : null}</div><div className="flex flex-wrap gap-2">{claim.status === "submitted" ? <><Button type="button" variant="danger" size="small" disabled={reviewingClaim !== null} onClick={() => reviewClaim(claim, false)}><X aria-hidden size={16} />拒绝</Button><Button type="button" size="small" disabled={reviewingClaim !== null} onClick={() => reviewClaim(claim, true)}><Check aria-hidden size={16} />确认到账</Button></> : threadId ? <Button asChild size="small" variant="secondary"><Link href={`/tutoring/${threadId}`}>打开会话</Link></Button> : null}</div></article>; })}</div> : <div className="rounded-xl border border-dashed bg-surface p-6 text-sm text-muted-foreground">目前没有付款声明。</div>}</section>

      <section className="grid gap-5" aria-labelledby="mentor-students-title"><header><h2 id="mentor-students-title" className="text-2xl font-semibold">我的学员</h2><p className="mt-1 text-sm text-muted-foreground">这里只有当前导师账号的会话，不会因为管理员身份扩展到其他导师。</p></header>{initialStudents.length ? <div className="grid gap-3 sm:grid-cols-2">{initialStudents.map((student) => <Link key={student.thread_id} href={`/tutoring/${student.thread_id}`} className="grid gap-2 rounded-xl border bg-surface p-4 hover:border-primary/45"><div className="flex items-center justify-between gap-3"><strong className="truncate">{student.display_name}</strong><span className={`rounded-md px-2 py-1 text-xs ${student.access_status === "active" || student.access_status === "completion_requested" ? "bg-primary/10 text-primary" : student.access_status === "disputed" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}>{serviceLabels[student.access_status]}</span></div><p className="truncate text-sm text-muted-foreground">{student.last_message || "还没有消息"}</p><span className="flex items-center gap-2 text-xs font-medium text-primary"><ChatsCircle aria-hidden size={16} />打开辅导会话</span></Link>)}</div> : <div className="rounded-xl border border-dashed bg-surface p-6 text-sm text-muted-foreground">确认第一笔付款并发放权益后，学员会出现在这里。</div>}</section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="grid content-start gap-5 rounded-xl border bg-surface p-5 md:p-6" aria-labelledby="mentor-offers-title">
          <header><h2 id="mentor-offers-title" className="text-xl font-semibold">服务方案</h2><p className="mt-1 text-sm text-muted-foreground">停用方案会从课程目录隐藏。历史订单仍可查询。</p></header>
          {offers.length ? <div className="grid gap-2">{offers.map((offer) => <article key={offer.id} className="flex items-center justify-between gap-4 rounded-lg bg-muted p-3"><div className="min-w-0"><strong className="block truncate text-sm">{offer.name}</strong><span className="text-xs text-muted-foreground">{formatMentorPrice(offer.price_cents, offer.currency)}，{offer.duration_days} 天，每周 {offer.weekly_questions} 次，{offer.active ? "已上架" : "已停用"}</span></div><Button type="button" variant="ghost" size="icon" aria-label={`编辑 ${offer.name}`} disabled={offerPending} onClick={() => beginEditOffer(offer)}><PencilSimple aria-hidden size={17} /></Button></article>)}</div> : null}
          <form key={editingOffer?.id || "new-offer"} onSubmit={submitOffer}>
            <fieldset disabled={offerPending} className="grid min-w-0 gap-4 border-t pt-5">
              <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">{editingOffer ? "编辑方案" : "添加方案"}</h3>{editingOffer ? <Button type="button" variant="ghost" size="small" onClick={() => beginEditOffer(null)}>取消编辑</Button> : null}</div>
              <Field><Label htmlFor="mentor-offer-name">服务名称</Label><Input id="mentor-offer-name" name="name" defaultValue={editingOffer?.name || ""} minLength={2} maxLength={80} required placeholder="30 天结构陪跑" /></Field>
              <Field><Label htmlFor="mentor-offer-description">方案说明</Label><Textarea id="mentor-offer-description" name="description" defaultValue={editingOffer?.description || ""} rows={3} maxLength={5000} /></Field>
              <Field>
                <Label htmlFor="mentor-offer-cover">课程封面</Label>
                <Input id="mentor-offer-cover" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="mentor-offer-cover-help" onChange={(event) => {
                  selectCover(event.currentTarget.files?.[0] ?? null);
                  event.currentTarget.value = "";
                }} />
                <p id="mentor-offer-cover-help" className="text-xs leading-5 text-muted-foreground">JPEG、PNG 或 WebP，最大 5 MiB。保存方案时上传封面。</p>
                {previewSrc ? <img key={previewSrc} src={previewSrc} alt="课程封面预览" className="aspect-video w-full rounded-lg border bg-muted object-cover" referrerPolicy="no-referrer" onError={(event) => {
                  if (event.currentTarget.getAttribute("src") !== COURSE_COVER_FALLBACK) event.currentTarget.src = COURSE_COVER_FALLBACK;
                }} /> : null}
                {editingOffer?.image_url ? <Button type="button" variant="danger" size="small" className="w-fit" onClick={() => void removeCover()}>
                  <Trash aria-hidden size={16} />移除课程封面
                </Button> : null}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field><Label htmlFor="mentor-offer-price">价格（USDT）</Label><Input id="mentor-offer-price" name="price" type="number" min={0} step="0.01" defaultValue={editingOffer ? editingOffer.price_cents / 100 : ""} required /></Field>
                <Field><Label htmlFor="mentor-offer-days">有效天数</Label><Input id="mentor-offer-days" name="durationDays" type="number" min={1} max={366} defaultValue={editingOffer?.duration_days || 30} required /></Field>
                <Field><Label htmlFor="mentor-offer-weekly">每周次数</Label><Input id="mentor-offer-weekly" name="weeklyQuestions" type="number" min={1} max={100} defaultValue={editingOffer?.weekly_questions || 3} required /></Field>
                <Field>
                  <Label htmlFor="mentor-offer-sort">目录排序</Label>
                  <Input id="mentor-offer-sort" name="sortOrder" type="number" min={-2147483648} max={2147483647} defaultValue={editingOffer?.sort_order ?? 100} aria-describedby="mentor-offer-sort-help" required />
                  <p id="mentor-offer-sort-help" className="text-xs text-muted-foreground">数值越小，同一导师的课程越靠前。</p>
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium"><input name="active" type="checkbox" defaultChecked={editingOffer?.active ?? true} className="accent-primary" />在公开目录上架</label>
              <Button type="submit" disabled={offerPending} className="w-fit"><Plus aria-hidden size={17} />{offerPending ? "正在保存" : editingOffer ? "保存方案" : "添加方案"}</Button>
            </fieldset>
            {offerStatus ? <p role="status" className="mt-3 text-sm text-muted-foreground">{offerStatus}</p> : null}
          </form>
        </section>

        <section className="grid content-start gap-5 rounded-xl border bg-surface p-5 md:p-6" aria-labelledby="mentor-payments-title">
          <header>
            <h2 id="mentor-payments-title" className="text-xl font-semibold">USDT 收款地址</h2>
            <p className="mt-1 text-sm text-muted-foreground">请填写你自己的收款地址。更换或停用地址后，已有订单和付款声明仍保留原收款信息。</p>
          </header>
          <MentorUsdtAddressForms mentorId={mentorId} methods={initialSettings.payment_methods}
            saveAddress={(input) => saveMentorPaymentMethod(createClient(), input)} />
        </section>
      </div>
    </div>
  );
}
