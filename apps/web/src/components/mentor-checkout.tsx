"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle, Copy, LockKey, WarningCircle } from "@phosphor-icons/react";
import { formatMentorPrice, isActiveMentorUsdtMethod, type MentorOffer, type MentorPaymentMethod } from "@wavekb/domain";
import { Button, Field, FieldMessage, Input, Label } from "@wavekb/ui";
import { createClient } from "@/lib/supabase/client";
import { getMyMentorOfferQuote, isDefiniteMentorCheckoutFailure, submitManualMentorPayment, type MentorOfferQuote, type MembershipMentorQuote } from "@/lib/mentor/client-repository";
import { isPurchasableMentorOffer } from "@/lib/mentor/offer-eligibility";
import styles from "./checkout.module.css";
import { MentorPaymentSummary, useBuyerMentorClaims } from "@/components/mentor-payment-status";

const retiredRecipientMessage = "导师的收款地址已变更或停用。若已转账，请联系导师核对原转账，勿重复转账。";
const changedPinMessage = "付款核对标记已经变化，请刷新后核对。若已转账，请联系导师核对原转账，勿重复转账。";

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/authentication|jwt|auth/i.test(message)) return "登录状态已失效，请重新登录后再提交。";
  if (/offer_unavailable|mentor_unavailable/i.test(message)) return "这项辅导方案目前不可购买，请返回导师页刷新。";
  if (/offer_changed/i.test(message)) return "方案已更新，请联系导师核对已转账金额，勿重复转账。";
  if (/mentor_discount_free_checkout_unsupported/i.test(message)) return "当前优惠会产生零金额，暂不支持免费结算，请联系平台核实方案。";
  if (/payment_method_unavailable/i.test(message)) return retiredRecipientMessage;
  if (/checkout_pending_exists/i.test(message)) return "已有待处理订单，请继续核对原订单，不需要重新转账。";
  if (/account_ineligible/i.test(message)) return "请完成邮箱验证和站内 UID 激活后再提交。";
  if (/mentor_access_active/i.test(message)) return "你已拥有有效辅导权益，请在“我的辅导”继续现有会话。";
  if (/mentor_self_purchase/i.test(message)) return "不能购买自己的导师服务，请使用学员账户。";
  if (/network|fetch/i.test(message)) return "网络中断，暂时无法确认付款声明结果。";
  if (/^(无法保存付款核对标记|已有待核实的付款提交|付款核对标记已经变化)/.test(message)) return message;
  if (/request_conflict/i.test(message)) return "原付款请求的内容发生变化，请核对原订单，不要再次转账。";
  return "暂时无法确认付款声明结果，请查询原订单后再操作。";
}

type CheckoutProps = { actorId: string | null; mentorName: string; offers: MentorOffer[]; paymentMethods: MentorPaymentMethod[]; paymentMethodsError?: string; returnPath: string; initialOfferId?: string; courseId?: string };
type PaymentAttempt = { ownerId: string; mentorId: string; courseId?: string; startedAt: string; orderId?: string; requestId?: string; offerId?: string; paymentMethodId?: string; buyerNote?: string; expectedQuote?: MentorOfferQuote; recipientRetired?: boolean; transferPinRaw?: string };
type TransferPin = { id: string; ownerId: string; mentorId: string; courseId?: string; offerId: string; paymentMethodId: string; expectedQuote: MentorOfferQuote };
type StoredTransfer = { raw: string; pin: TransferPin | null };

function samePaymentAttempt(current: PaymentAttempt | null, expected?: PaymentAttempt) {
  if (!current || !expected || current.ownerId !== expected.ownerId || current.mentorId !== expected.mentorId || current.courseId !== expected.courseId) return false;
  if (expected.requestId) return current.requestId === expected.requestId;
  return !current.requestId && Boolean(expected.orderId) && current.orderId === expected.orderId && current.startedAt === expected.startedAt;
}

function storedPaymentAttemptMatches(stored: string | null, expected?: PaymentAttempt) {
  return Boolean(stored && expected && samePaymentAttempt(JSON.parse(stored) as PaymentAttempt | null, expected));
}

function expectedQuote(quote: MentorOfferQuote): MentorOfferQuote {
  return { price_cents: quote.price_cents, currency: quote.currency, duration_days: quote.duration_days, weekly_questions: quote.weekly_questions };
}

function readTransferPin(raw: string, ownerId: string | null, mentorId: string): TransferPin | null {
  try {
    const value = JSON.parse(raw) as Partial<TransferPin> | null;
    const quote = value?.expectedQuote;
    if (!value || typeof value.id !== "string" || !value.id || value.ownerId !== ownerId || value.mentorId !== mentorId || !value.offerId || typeof value.offerId !== "string"
      || !value.paymentMethodId || typeof value.paymentMethodId !== "string" || !quote || quote.currency !== "USDT"
      || !Number.isSafeInteger(quote.price_cents) || quote.price_cents <= 0
      || !Number.isInteger(quote.duration_days) || quote.duration_days < 1 || quote.duration_days > 366
      || !Number.isInteger(quote.weekly_questions) || quote.weekly_questions < 1 || quote.weekly_questions > 100) return null;
    return value as TransferPin;
  } catch {
    return null;
  }
}

function transferPinMatches(key: string, raw: string) {
  try { return localStorage.getItem(key) === raw; }
  catch { return false; }
}

// Browsing current offers must not depend on an earlier payment being resolved.
// This view deliberately contains no payment destination, quote or write action.
export function MentorOfferComparison({ offers, selectedOfferId, onSelect, blockedReason }: { offers: MentorOffer[]; selectedOfferId: string; onSelect: (offerId: string) => void; blockedReason: string }) {
  const activeOffers = offers.filter((offer) => offer.active !== false);
  return <section className="grid gap-4 rounded-xl border bg-surface p-5 md:p-6" aria-label="辅导方案比较">
    <details>
      <summary className="min-h-11 cursor-pointer py-2 text-lg font-semibold">查看与比较辅导方案</summary>
      <p className="my-3 text-sm leading-6 text-muted-foreground">此处显示目录原价，不是新的付款报价，切换不会创建或修改订单。</p>
      <p role="note" className="mb-3 rounded-lg bg-muted p-3 text-sm leading-6">{blockedReason}核对完成前不展示收款信息，也不能发起新的付款声明。请勿重复转账。</p>
      {activeOffers.length ? <fieldset className="grid gap-3"><legend className="text-sm font-semibold">服务方案（仅比较）</legend>{activeOffers.map((offer) => <label key={offer.id} className={`grid min-h-11 cursor-pointer gap-2 rounded-xl border p-4 ${selectedOfferId === offer.id ? "border-primary ring-2 ring-primary/15" : "hover:border-primary/45"}`}><span className="flex flex-wrap items-start gap-3"><input type="radio" name="mentor-offer-comparison" value={offer.id} checked={selectedOfferId === offer.id} onChange={() => onSelect(offer.id)} className="mt-1 accent-primary" /><span className="min-w-0 flex-1 basis-40"><strong className="block">{offer.name}</strong><span className="mt-1 block text-sm leading-6 text-muted-foreground">{offer.description || `有效期 ${offer.duration_days} 天，每周可提问 ${offer.weekly_questions} 次。`}</span></span><strong className="ml-7 break-words tabular-nums sm:ml-0">目录原价 {formatMentorPrice(offer.price_cents, offer.currency)}</strong></span><span className="ml-7 text-xs text-muted-foreground">有效期 {offer.duration_days} 天，每周 {offer.weekly_questions} 次</span></label>)}</fieldset> : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">这位导师暂未开放可购买方案；原付款记录仍保留，请继续核对。</p>}
    </details>
  </section>;
}

export function MentorCheckout(props: CheckoutProps) {
  return <MentorCheckoutForm key={`${props.actorId}:${props.returnPath}:${props.initialOfferId || ""}:${props.courseId || ""}`} {...props} />;
}

function MentorCheckoutForm({ actorId, mentorName, offers, paymentMethods, paymentMethodsError, returnPath, initialOfferId, courseId }: CheckoutProps) {
  const router = useRouter();
  const activeOffers = useMemo(() => offers.filter(isPurchasableMentorOffer), [offers]);
  const availableMethods = useMemo(() => paymentMethods.filter(isActiveMentorUsdtMethod), [paymentMethods]);
  const [chosenOfferId, setOfferId] = useState(activeOffers.find((offer) => offer.id === initialOfferId)?.id ?? activeOffers[0]?.id ?? "");
  const [chosenMethodId, setMethodId] = useState(availableMethods[0]?.id || "");
  const [buyerNote, setBuyerNote] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "submitted">("idle");
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const mentorId = returnPath.split("/").filter(Boolean).at(-1) || "";
  const claims = useBuyerMentorClaims(actorId, mentorId);
  const refreshClaims = claims.refresh;
  const attemptKey = `wavekb:mentor-payment-attempt:${actorId}:${mentorId}`;
  const transferKey = `wavekb:mentor-transfer-pin:${actorId}:${mentorId}`;
  const [attempt, setAttempt] = useState<PaymentAttempt | null>(null);
  const [transfer, setTransfer] = useState<StoredTransfer | null | undefined>(undefined);
  const [transferProblem, setTransferProblem] = useState("");
  const [localChecked, setLocalChecked] = useState(false);
  const submissionLock = useRef(false);
  const submittedAfterRevision = useRef<number | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const pendingClaims = claims.claims.filter((claim) => claim.status === "submitted");
  const [quoteResult, setQuoteResult] = useState<{ offerId: string; quote?: MembershipMentorQuote; error?: string } | null>(null);
  const [identityBlocked, setIdentityBlocked] = useState(false);
  const [quoteRevision, setQuoteRevision] = useState(0);
  const pin = transfer?.pin;
  const offerId = pin?.offerId ?? chosenOfferId;
  const methodId = pin?.paymentMethodId ?? chosenMethodId;
  const selectedMethod = availableMethods.find((method) => method.id === methodId) ?? null;
  const selectedOffer = activeOffers.find((offer) => offer.id === offerId);
  const quote = !identityBlocked && quoteResult?.offerId === offerId ? quoteResult.quote : undefined;
  const quoteError = quoteResult?.offerId === offerId ? quoteResult.error : undefined;
  const pinUnavailable = pin && (!selectedMethod || !selectedOffer || pin.courseId !== courseId);
  const pinQuoteChanged = pin && quote && JSON.stringify(expectedQuote(pin.expectedQuote)) !== JSON.stringify(expectedQuote(quote));
  const verifiedTransfer = pin && quote && !pinUnavailable && !pinQuoteChanged && !transferProblem ? pin : null;

  const clearKnownTransfer = useCallback((raw: string | undefined) => {
    if (raw && localStorage.getItem(transferKey) === raw) {
      localStorage.removeItem(transferKey);
      setTransfer((current) => current?.raw === raw ? null : current);
    }
  }, [transferKey]);

  const clearOwnedAttempt = useCallback((expected?: PaymentAttempt | null, releaseTransfer = false) => {
    if (!expected || !storedPaymentAttemptMatches(localStorage.getItem(attemptKey), expected)) return false;
    if (releaseTransfer) clearKnownTransfer(expected.transferPinRaw);
    localStorage.removeItem(attemptKey);
    setAttempt((current) => samePaymentAttempt(current, expected) ? null : current);
    return true;
  }, [attemptKey, clearKnownTransfer]);

  useEffect(() => {
    if (!actorId || !offerId) return;
    let cancelled = false;
    void getMyMentorOfferQuote(createClient(), actorId, offerId).then((value) => {
      if (!cancelled) setQuoteResult({ offerId, quote: value });
    }).catch((cause) => {
      if (!cancelled) setQuoteResult({ offerId, error: friendlyError(cause) });
    });
    return () => { cancelled = true; };
  }, [actorId, offerId, quoteRevision]);

  useEffect(() => {
    const client = createClient();
    const listener = client.auth.onAuthStateChange?.((_event, session) => {
      const blocked = session?.user.id !== actorId;
      setIdentityBlocked(blocked);
      setQuoteResult(null);
      if (!blocked) setQuoteRevision((revision) => revision + 1);
    });
    return () => listener?.data.subscription.unsubscribe();
  }, [actorId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(transferKey);
        const restored = raw === null ? null : readTransferPin(raw, actorId, mentorId);
        setTransfer(raw === null ? null : { raw, pin: restored });
      } catch {
        setTransferProblem("无法读取付款核对标记，请联系导师核实原转账，勿重复付款。");
        setTransfer(null);
      }
    }, 0);
    const onStorage = (event: StorageEvent) => {
      if (event.key === transferKey || event.key === null) setTransferProblem(changedPinMessage);
    };
    window.addEventListener("storage", onStorage);
    return () => { window.clearTimeout(timer); window.removeEventListener("storage", onStorage); };
  }, [actorId, mentorId, transferKey]);

  useEffect(() => {
    const restoreCheckpoint = () => {
      try {
        const stored = localStorage.getItem(attemptKey);
        if (stored) {
          const value = JSON.parse(stored) as PaymentAttempt;
          if (value.ownerId !== actorId || value.mentorId !== mentorId || typeof value.startedAt !== "string" || (value.orderId !== undefined && typeof value.orderId !== "string")) throw new Error("invalid payment checkpoint");
          if (value.requestId && (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.requestId) || typeof value.offerId !== "string" || typeof value.paymentMethodId !== "string" || typeof value.buyerNote !== "string" || !value.expectedQuote)) throw new Error("invalid payment request");
          setAttempt(value);
          setUncertain(true);
          setError(value.recipientRetired ? retiredRecipientMessage : "已恢复上次待核实的付款提交；请先查询状态，不要重复转账或提交。");
        }
      } catch {
        setUncertain(true);
        setError("无法读取付款核对标记，请联系导师核实上次提交，勿重复付款。");
      }
      setLocalChecked(true);
    };
    const timer = window.setTimeout(restoreCheckpoint, 0);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== attemptKey) return;
      if (event.newValue) restoreCheckpoint();
      else { setAttempt(null); setUncertain(false); void refreshClaims(); }
    };
    window.addEventListener("storage", onStorage);
    return () => { window.clearTimeout(timer); window.removeEventListener("storage", onStorage); };
  }, [actorId, mentorId, attemptKey, refreshClaims]);

  useEffect(() => {
    if (!attempt?.orderId || claims.loading || claims.error || !claims.claims.some((claim) => claim.order_id === attempt.orderId)) return;
    const timer = window.setTimeout(() => {
      try {
        if (clearOwnedAttempt(attempt, true)) setUncertain(false);
      } catch { /* Keep the checkpoint if local cleanup cannot be confirmed. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [attempt, claims.loading, claims.error, claims.claims, clearOwnedAttempt]);

  useEffect(() => {
    if (status !== "submitted" || submittedAfterRevision.current === null || claims.loading || claims.error || claims.revision <= submittedAfterRevision.current || pendingClaims.length || claims.pendingOrders.length) return;
    submittedAfterRevision.current = null;
    submissionLock.current = false;
    setStatus("idle");
  }, [status, claims.loading, claims.error, claims.revision, pendingClaims.length, claims.pendingOrders.length]);

  const previousPending = useRef<string[]>([]);
  useEffect(() => {
    if (claims.loading || claims.error) return;
    if (claims.claims.some((claim) => claim.status === "confirmed" && previousPending.current.includes(claim.id))) router.refresh();
    previousPending.current = pendingClaims.map((claim) => claim.id);
  }, [claims.claims, claims.loading, claims.error, router, pendingClaims]);

  function revealTransfer() {
    if (!actorId || !mentorId || !selectedOffer || !selectedMethod || !quote || transfer !== null || transferProblem) return;
    try {
      if (localStorage.getItem(transferKey) !== null || localStorage.getItem(attemptKey) !== null) {
        setTransferProblem(changedPinMessage);
        return;
      }
      const opened: TransferPin = { id: crypto.randomUUID(), ownerId: actorId, mentorId, courseId, offerId, paymentMethodId: selectedMethod.id, expectedQuote: expectedQuote(quote) };
      const raw = JSON.stringify(opened);
      localStorage.setItem(transferKey, raw);
      if (localStorage.getItem(transferKey) !== raw) {
        setTransferProblem(changedPinMessage);
        return;
      }
      setTransfer({ raw, pin: opened });
      setError("");
    } catch {
      setError("无法保存付款核对标记。请恢复浏览器存储后，再查看导师收款地址。");
    }
  }

  async function copyAccount() {
    if (!selectedMethod || !verifiedTransfer || !transfer) return;
    try {
      const auth = await createClient().auth.getUser();
      if (auth.error || auth.data.user?.id !== actorId) { setIdentityBlocked(true); throw new Error("authentication_required"); }
    } catch {
      setCopyStatus("无法核实登录状态，请重新登录后查看收款信息。");
      return;
    }
    try {
      if (!transferPinMatches(transferKey, transfer.raw) || localStorage.getItem(attemptKey) !== null) throw new Error(changedPinMessage);
    } catch {
      setTransferProblem(changedPinMessage);
      return;
    }
    try {
      await navigator.clipboard.writeText(selectedMethod.account_value);
      setCopyStatus("收款信息已复制。");
    } catch {
      setCopyStatus("浏览器未允许复制，请手动选择账号。");
    }
  }

  async function submitAttempt(retry?: PaymentAttempt) {
    if (!actorId || !mentorId || submissionLock.current) return;
    submissionLock.current = true;
    setStatus("submitting");
    setError("");
    let requestStarted = false;
    let existingCheckpoint = false;
    let checkpoint: PaymentAttempt | undefined;
    try {
      const client = createClient();
      const auth = await client.auth.getUser();
      if (!auth.data.user || auth.data.user.id !== actorId) throw new Error("authentication_required");
      if (!retry && (!verifiedTransfer || !transfer || !transferPinMatches(transferKey, transfer.raw))) {
        setTransferProblem(changedPinMessage);
        throw new Error(changedPinMessage);
      }
      const stored = localStorage.getItem(attemptKey);
      if (stored && !retry) {
        existingCheckpoint = true;
        const existing = JSON.parse(stored) as PaymentAttempt;
        if (existing.ownerId === actorId && existing.mentorId === mentorId) setAttempt(existing);
        throw new Error("已有待核实的付款提交，可能来自另一标签页。请先核对原订单。");
      }
      if (retry && !storedPaymentAttemptMatches(stored, retry)) throw new Error("付款核对标记已经变化，请刷新后核对原订单。");
      if (retry) checkpoint = retry;
      else if (verifiedTransfer && transfer) {
        checkpoint = { ownerId: actorId, mentorId, courseId: verifiedTransfer.courseId, buyerNote, startedAt: new Date().toISOString(), requestId: crypto.randomUUID(),
          offerId: verifiedTransfer.offerId, paymentMethodId: verifiedTransfer.paymentMethodId,
          expectedQuote: verifiedTransfer.expectedQuote, transferPinRaw: transfer.raw };
      } else throw new Error(changedPinMessage);
      try { localStorage.setItem(attemptKey, JSON.stringify(checkpoint)); } catch { throw new Error("无法保存付款核对标记，尚未发起订单请求。请修复浏览器存储后再核对。"); }
      setAttempt(checkpoint);
      requestStarted = true;
      const receipt = await submitManualMentorPayment(client, { offerId: checkpoint.offerId!, paymentMethodId: checkpoint.paymentMethodId!, buyerNote: checkpoint.buyerNote!, requestId: checkpoint.requestId!, expectedQuote: checkpoint.expectedQuote!,
        course: checkpoint.courseId ? { id: checkpoint.courseId, mentorId: checkpoint.mentorId } : undefined });
      const confirmedAttempt = { ...checkpoint, orderId: receipt.orderId };
      try {
        if (clearOwnedAttempt(confirmedAttempt, true)) {
          submittedAfterRevision.current = claims.revision;
          setUncertain(false);
          setStatus("submitted");
        } else {
          setTransferProblem(changedPinMessage);
          setStatus("idle");
        }
      } catch {
        // Keep the owner and its receipt available for authoritative claim recovery.
        setAttempt((current) => samePaymentAttempt(current, confirmedAttempt) ? confirmedAttempt : current);
        setStatus("idle");
      }
      await claims.refresh();
    } catch (submitError) {
      if (requestStarted && checkpoint && submitError instanceof Error && submitError.message === "payment_method_unavailable") {
        const retired = { ...checkpoint, recipientRetired: true };
        try {
          if (!storedPaymentAttemptMatches(localStorage.getItem(attemptKey), checkpoint)) {
            setTransferProblem(changedPinMessage);
            setStatus("idle");
            await claims.refresh();
            return;
          }
          localStorage.setItem(attemptKey, JSON.stringify(retired));
        } catch { /* Keep the active tab blocked if storage is unavailable. */ }
        setAttempt((current) => samePaymentAttempt(current, retired) ? retired : current);
        setError(retiredRecipientMessage);
        setUncertain(true);
        setStatus("idle");
        await claims.refresh();
        return;
      }
      const unknown = existingCheckpoint || Boolean(retry) && !requestStarted || requestStarted && !isDefiniteMentorCheckoutFailure(submitError);
      setError(`${friendlyError(submitError)}${unknown ? " 请核对原请求，不要重复转账；重试只核对同一次付款。" : " 尚未创建新的付款声明，可核对后重新提交。"}`);
      setUncertain(unknown);
      if (!unknown) {
        try {
          if (!clearOwnedAttempt(checkpoint) && requestStarted) setTransferProblem(changedPinMessage);
        } catch { /* The owned marker can be rechecked after storage recovers. */ }
      }
      if (submitError instanceof Error && submitError.message === "academy_course_offer_unavailable") {
        setTransferProblem("该导师已不可选，请返回课程重新选择。若已转账，请联系导师核对原付款，勿重复转账。");
      }
      setStatus("idle");
      await claims.refresh();
    } finally {
      submissionLock.current = false;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verifiedTransfer || !localChecked || claims.loading || claims.error || pendingClaims.length || claims.pendingOrders.length || uncertain || attempt) return;
    await submitAttempt();
  }

  function orderResolved(orderId: string) {
    if (attempt?.orderId !== orderId) return;
    try { if (clearOwnedAttempt(attempt, true)) setUncertain(false); } catch { /* Preserve the checkpoint until cleanup succeeds. */ }
  }

  function restartUnpaidAttempt() {
    if (submissionLock.current || !window.confirm("确认你未转账？已转账请联系导师核对，勿重复转账。")) return;
    try {
      const storedAttempt = localStorage.getItem(attemptKey);
      const matchesAttempt = attempt?.recipientRetired ? storedPaymentAttemptMatches(storedAttempt, attempt) : storedAttempt === null;
      if (!matchesAttempt || localStorage.getItem(transferKey) !== (transfer?.raw ?? null)) {
        setTransferProblem(changedPinMessage);
        return;
      }
      if (storedAttempt !== null && !clearOwnedAttempt(attempt)) {
        setTransferProblem(changedPinMessage);
        return;
      }
      if (transfer) localStorage.removeItem(transferKey);
      if (attempt?.recipientRetired) {
        // The server rejected the currently rendered method. Fetch the latest
        // catalog before an unpaid buyer can reveal another destination.
        window.location.reload();
        return;
      }
      setTransfer(null);
      setAttempt(null);
      setUncertain(false);
      setError("");
      setCopyStatus("");
      if (!selectedMethod) setMethodId(availableMethods[0]?.id ?? "");
      if (!selectedOffer) setOfferId(activeOffers.find((offer) => offer.id === initialOfferId)?.id ?? activeOffers[0]?.id ?? "");
    } catch {
      setError("无法清除付款核对标记，请联系导师核实原付款。");
    }
  }

  if (!actorId) {
    const selectedQuery = new URLSearchParams();
    if (initialOfferId && activeOffers.some((offer) => offer.id === initialOfferId)) selectedQuery.set("offer", initialOfferId);
    if (courseId) selectedQuery.set("course", courseId);
    const loginReturnPath = selectedQuery.size ? `${returnPath}?${selectedQuery}` : returnPath;
    return <section className="grid gap-4 rounded-xl border bg-surface p-5"><div><h2 className="text-xl font-semibold">登录后查看付款信息</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">登录用于把订单、付款声明和后续辅导权益绑定到同一账户。</p></div><Button asChild className="min-h-11 w-fit"><Link href={`/login?next=${encodeURIComponent(loginReturnPath)}`}>登录账户</Link></Button></section>;
  }
  if (claims.loading || !localChecked || transfer === undefined) return <p role="status" className="text-sm text-muted-foreground">正在查询付款声明状态…</p>;
  if (attempt?.recipientRetired) return <div className="grid gap-4">
    <section className="grid gap-3 rounded-xl border bg-surface p-5">
      <p role="alert" className="text-sm text-destructive">{transferProblem || error || retiredRecipientMessage}</p>
      <Button type="button" variant="secondary" className="min-h-11 w-fit" disabled={Boolean(transferProblem || claims.error || pendingClaims.length || claims.pendingOrders.length)}
        onClick={restartUnpaidAttempt}>确认未转账，重新查看地址</Button>
    </section>
    <MentorPaymentSummary claims={claims.claims} pendingOrders={claims.pendingOrders} error={claims.error} refresh={claims.refresh} onOrderResolved={orderResolved} />
  </div>;
  if (pendingClaims.length || claims.pendingOrders.length || claims.error || uncertain) return <div className="grid gap-4">
    {uncertain ? <section className="grid gap-3 rounded-xl border bg-surface p-5"><p role="alert" className="text-sm text-destructive">{error}</p>{attempt?.requestId && attempt.offerId && attempt.paymentMethodId ? <><p className="text-sm text-muted-foreground">付款声明采用同一请求编号核对；网络恢复后重试不会创建重复订单或要求再次转账。</p><Button type="button" variant="secondary" className="min-h-11 w-fit" disabled={status === "submitting" || Boolean(claims.error)} onClick={() => void submitAttempt(attempt)}>{status === "submitting" ? "正在核对原请求" : "核对并重试原付款声明"}</Button></> : <p className="text-sm text-muted-foreground">如有原订单，请在下方补交声明；没有记录的旧提交请联系导师核实，不要再次转账。</p>}</section> : null}
    <MentorPaymentSummary claims={claims.claims} pendingOrders={claims.pendingOrders} error={claims.error} refresh={claims.refresh} onOrderResolved={orderResolved} />
    <MentorOfferComparison offers={activeOffers} selectedOfferId={chosenOfferId} onSelect={setOfferId} blockedReason={claims.error ? "付款状态暂时无法核实，请先重新查询。" : uncertain ? "上次付款请求的结果尚未核实，请先核对原请求。" : "你已有待核对付款，请继续处理原订单。"} />
  </div>;
  if (paymentMethodsError) return <MentorPaymentSummary claims={claims.claims} pendingOrders={claims.pendingOrders} error={claims.error} refresh={claims.refresh} onOrderResolved={orderResolved} />;
  if (transferProblem || (transfer && !pin) || pinUnavailable || pinQuoteChanged) return <section className="grid gap-3 rounded-xl border bg-surface p-5">
    <p role="alert" className="text-sm text-destructive">
      {transferProblem || error || (pinQuoteChanged ? "上次查看的金额或方案条款已变更。若已转账，请联系导师核对，勿重复转账。"
        : pinUnavailable && !selectedMethod ? retiredRecipientMessage
        : "无法核实上次查看的方案或收款信息。若已转账，请联系导师核对，勿重复转账。")}
    </p>
    {!transferProblem ? <Button type="button" variant="secondary" className="min-h-11 w-fit"
      onClick={restartUnpaidAttempt}>确认未转账，重新选择方案或网络</Button> : null}
  </section>;
  if (!activeOffers.length) return <section className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">这位导师暂未开放可购买方案。</section>;
  if (!availableMethods.length) return <section className="rounded-xl border border-dashed p-6"><h2 className="font-semibold">暂未开放下单</h2><p className="mt-1 text-sm text-muted-foreground">该导师暂时没有可用的收款方式，请稍后再来。</p></section>;
  if (status === "submitted") return <section className="grid gap-4 rounded-xl border border-primary/30 bg-primary/8 p-6"><CheckCircle aria-hidden size={30} weight="duotone" className="text-primary" /><div><h2 className="text-xl font-semibold">付款声明已提交</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">声明不代表已到账。导师核实收款后才发放权益并创建专属会话，确认前请勿重复转账。</p></div><Button asChild variant="secondary" className="min-h-11 w-fit"><Link href="/tutoring">查看我的辅导</Link></Button></section>;

  return (
    <form className={styles.columns} onSubmit={submit}>
      <div className={styles.options}>
        <header>
          <h2 className="text-xl font-semibold">选择辅导方案</h2>
          <p className="text-sm leading-6 text-muted-foreground">付款由你直接转给{mentorName}。平台只记录声明，导师确认后才发放权益。</p>
        </header>
        <fieldset className="grid gap-3" disabled={Boolean(pin) || status === "submitting"}>
          <legend className="sr-only">服务方案</legend>
          {activeOffers.map(offer => (
            <label key={offer.id} className={styles.offer}>
              <input type="radio" name="mentor-offer" value={offer.id} checked={offerId === offer.id}
                onChange={() => { if (offer.id !== offerId) setQuoteResult(null); setOfferId(offer.id); }} className="accent-primary" />
              <span className={styles.offerInfo}>
                <span>
                  <strong>{offer.name}</strong>
                  <span className="text-sm tabular-nums text-muted-foreground">原价 {formatMentorPrice(offer.price_cents, offer.currency)}</span>
                </span>
                <span className="text-sm">有效期 {offer.duration_days} 天，每周 {offer.weekly_questions} 次</span>
                {offer.description && <span className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{offer.description}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      </div>
      <section aria-label="导师付款" className={styles.summary}>
        <header>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <LockKey aria-hidden size={20} weight="duotone" className="shrink-0 text-primary" />
            {pin ? "核对转账信息" : "确认辅导费用"}
          </h2>
          <p className="text-sm text-muted-foreground">{mentorName} · {selectedOffer?.name}</p>
        </header>
        <section aria-label="服务端付款报价" aria-live="polite" className="grid gap-1 border-y py-3 text-sm">
          {quote ? <>
            <p>本次应付<strong className={styles.amount}>{formatMentorPrice(quote.price_cents, quote.currency)}</strong></p>
            {quote.discount_bps > 0 && <p className="text-muted-foreground">原价 {formatMentorPrice(quote.base_price_cents, quote.currency)} · 有效会员优惠 {quote.discount_bps / 100}%（{(10000 - quote.discount_bps) / 1000} 折）</p>}
            <p className="text-xs leading-5 text-muted-foreground">以当前核实的权益报价转账，订单创建后金额固定。</p>
          </> : <p role={quoteError ? "alert" : "status"}>{quoteError || "正在核实服务器报价，请勿按原价先行转账。"}</p>}
        </section>
        <fieldset className="grid gap-3">
          <legend className="text-sm font-semibold">导师 USDT 收款网络</legend>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-2">
            {availableMethods.map((method) => (
              <label key={method.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-3 py-2 text-sm hover:border-primary focus-within:ring-2 focus-within:ring-ring has-[:checked]:border-primary has-[:checked]:bg-primary-selected">
                <input type="radio" name="mentor-payment-method" value={method.id} checked={methodId === method.id}
                  disabled={Boolean(pin) || status === "submitting"}
                  onChange={() => { setMethodId(method.id); setCopyStatus(""); }} className="accent-primary" />
                <strong>USDT {method.network}</strong>
              </label>
            ))}
          </div>
          {selectedMethod && verifiedTransfer ? <div className="grid gap-2" data-mentor-recipient="">
            <p className="text-sm text-muted-foreground">{selectedMethod.network === "TRC20" ? "TRON" : "BNB Smart Chain"} 收款地址</p>
            <p className="break-all rounded-lg bg-muted p-3 font-mono text-sm">{selectedMethod.account_value}</p>
            <p className="text-xs text-muted-foreground">请使用当前浏览器提交付款声明，便于核对本次地址和金额。</p>
            <Button type="button" variant="secondary" size="small" className="min-h-11 w-fit" onClick={copyAccount}><Copy aria-hidden size={16} />复制收款地址</Button>
            {copyStatus ? <p role="status" className="text-xs text-muted-foreground">{copyStatus}</p> : null}
          </div> : null}
        </fieldset>
        {verifiedTransfer && <Field><Label htmlFor="mentor-payment-note">付款备注或转账编号（可选）</Label><Input className="min-h-11" id="mentor-payment-note" value={buyerNote} onChange={(event) => setBuyerNote(event.target.value)} maxLength={1000} placeholder="填写便于导师核对的转账信息" /></Field>}
        {verifiedTransfer && <div className="flex items-start gap-2 rounded-lg bg-muted p-3 text-xs leading-5 text-muted-foreground"><WarningCircle aria-hidden size={17} className="mt-0.5 shrink-0 text-primary" /><span>请先完成转账，再点击“我已付款”。点击后只会提交待核对声明，不代表平台已经确认到账。</span></div>}
        {error ? <FieldMessage role="alert" className="rounded-lg border border-destructive/35 bg-destructive/10 p-3">{error}</FieldMessage> : null}
        {pin ? (
          <Button type="button" variant="secondary" disabled={status === "submitting"}
            onClick={restartUnpaidAttempt}>确认未转账，重新选择方案或网络</Button>
        ) : (
          <Button type="button" size="large" disabled={!quote || !selectedOffer || !selectedMethod}
            onClick={revealTransfer}>查看收款地址</Button>
        )}
        <Button type="submit" variant={verifiedTransfer ? "primary" : "ghost"} size={verifiedTransfer ? "large" : "small"}
          disabled={status === "submitting" || !verifiedTransfer}>
          {status === "submitting" ? "正在提交付款声明" : "我已付款，通知导师"}
        </Button>
      </section>
    </form>
  );
}
