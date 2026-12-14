"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, FieldMessage, Input, Label } from "@wavekb/ui";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { membershipCommerceRepository } from "@/lib/membership/commerce-client-repository";
import { MembershipWalletCheckoutError, membershipWalletRepository } from "@/lib/membership/wallet-client-repository";
import { clearWalletAttempt, readWalletAttempt, walletAttemptKey, writeWalletAttempt, type WalletAttempt } from "@/lib/membership/wallet-recovery";
import { membershipWalletError, parseWalletQuote, walletAmountDecimal, walletExpectedQuote, walletNetworkLabel, walletRouteLabel, walletTransferHash, type MyMembershipWallet, type WalletOrder, type WalletPurchaseGrant, type WalletRouteId, type WalletVerification } from "@/lib/membership/wallet-types";
import type { CommercePlan, MembershipPrice } from "@/lib/membership/commerce-types";
import { membershipDate } from "@/components/membership-center";
import { effectiveMembershipLabel, membershipDiscount } from "@/components/membership-plans-catalog";
import { MembershipPlanSelector } from "@/components/membership-plan-selector";
import { annualAmount, annualMembershipChoices, type AnnualMembershipTier } from "@/components/membership-plan-card";
import { AcademyPaymentRail } from "@/components/academy-payment-rail";
import styles from "./checkout.module.css";

function unresolvedOrder(mine: MyMembershipWallet, order: WalletOrder, now: number) {
  return (["pending", "review"].includes(order.status) && Date.parse(order.expires_at) > now)
    || (!["paid", "revoked"].includes(order.status) && mine.verifications.some((proof) =>
      proof.order_id === order.id && ["queued", "leased", "waiting"].includes(proof.status)));
}
function unresolved(mine: MyMembershipWallet, now = Date.now()) {
  return mine.orders.some((order) => unresolvedOrder(mine, order, now));
}
function attemptReceipt(mine: MyMembershipWallet, attempt: WalletAttempt): boolean {
  if (attempt.kind === "checkout") {
    const order = mine.orders.find((entry) => entry.request_id === attempt.requestId);
    if (!order) return false;
    if (order.buyer_id !== attempt.ownerId || order.route_id !== attempt.routeId || JSON.stringify(parseWalletQuote(order)) !== JSON.stringify(attempt.expectedQuote)) throw new Error("membership_wallet_checkpoint_changed");
    return true;
  }
  return mine.verifications.some((proof) => proof.order_id === attempt.orderId && proof.tx_hash === attempt.txHash);
}

export function MembershipWallet({ actorId, initial, initialPlans = [], initialPlanKey, initialError = "" }: { actorId: string; initial: MyMembershipWallet | null; initialPlans?: CommercePlan[]; initialPlanKey?: AnnualMembershipTier; initialError?: string }) {
  const router = useRouter();
  const [mine, setMine] = useState(initial); const [plans, setPlans] = useState(initialPlans); const [error, setError] = useState(initialError); const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false); const [attempt, setAttempt] = useState<WalletAttempt | null>(null); const [checked, setChecked] = useState(false); const [identityChanged, setIdentityChanged] = useState(false);
  const revision = useRef(0); const lock = useRef(false); const paidIds = useRef(new Set(initial?.orders.filter((order) => order.status === "paid").map((order) => order.id)));
  useEffect(() => {
    let active = true;
    const invalidate = () => { ++revision.current; };
    const restore = () => { try { setAttempt(readWalletAttempt(actorId)); setChecked(true); } catch (failure) { setChecked(false); setError(membershipWalletError(failure)); } };
    restore();
    const { data } = createClient().auth.onAuthStateChange((_event, session) => {
      if (active && session?.user.id !== actorId) { ++revision.current; lock.current = false; setMine(null); setPlans([]); setAttempt(null); setPending(false); setChecked(false); setIdentityChanged(true); }
    });
    const storage = (event: StorageEvent) => { if (event.key !== walletAttemptKey(actorId) && event.key !== null) return; ++revision.current; lock.current = false; setPending(false); restore(); setMessage("其他标签页的原请求已变化，请先核对原订单。不会另建付款。"); };
    window.addEventListener("storage", storage);
    return () => { active = false; invalidate(); data.subscription.unsubscribe(); window.removeEventListener("storage", storage); };
  }, [actorId]);

  async function authenticate(current: number) {
    const result = await createClient().auth.getUser();
    if (current !== revision.current) throw new Error("authentication_required");
    if (result.error || result.data.user?.id !== actorId) { ++revision.current; lock.current = false; setMine(null); setPlans([]); setAttempt(null); setPending(false); setIdentityChanged(true); throw new Error("authentication_required"); }
  }
  async function read(current: number, prices = false) {
    await authenticate(current); const client = createClient();
    const [snapshot, commerce] = await Promise.all([membershipWalletRepository(client, actorId).mine(), prices ? membershipCommerceRepository(client, actorId).mine() : Promise.resolve(null)]);
    await authenticate(current); setMine(snapshot); if (commerce) setPlans(commerce.catalog.plans);
    if (snapshot.orders.some((order) => order.status === "paid" && !paidIds.current.has(order.id))) { paidIds.current = new Set(snapshot.orders.filter((order) => order.status === "paid").map((order) => order.id)); router.refresh(); }
    return { snapshot, plans: commerce?.catalog.plans ?? plans };
  }
  function settleCheckpoint(snapshot: MyMembershipWallet, original: WalletAttempt | null) {
    if (original && attemptReceipt(snapshot, original)) { clearWalletAttempt(original); setAttempt(null); setChecked(true); return true; } return false;
  }
  async function refresh(silent = false) {
    if (lock.current || identityChanged) return; lock.current = true; if (!silent) setPending(true); const current = revision.current;
    try { const result = await read(current, !silent); const original = readWalletAttempt(actorId); settleCheckpoint(result.snapshot, original); setChecked(true); setError(""); if (!silent) setMessage(original ? "原请求已核对，请查看下方原订单或使用原请求继续。" : "已核对本人订单；提交哈希不代表付款成功。"); }
    catch (failure) { if (current === revision.current) { setMine(null); setChecked(false); setError(membershipWalletError(failure)); } }
    finally { if (current === revision.current) { lock.current = false; if (!silent) setPending(false); } }
  }
  const watching = Boolean(mine?.orders.some((order) => ["pending", "expired"].includes(order.status)) || mine?.verifications.some((proof) => ["queued", "leased", "waiting"].includes(proof.status) && mine.orders.some((order) => order.id === proof.order_id && !["paid", "revoked"].includes(order.status))));
  const poll = useEffectEvent(() => { if (document.visibilityState === "visible" && document.hasFocus()) void refresh(true); });
  useEffect(() => {
    if (!watching || identityChanged) return;
    // Poll only existing owner invoices. Never create a checkout or submit a hash.
    const timer = window.setInterval(poll, 15000);
    return () => window.clearInterval(timer);
  }, [watching, identityChanged]);

  async function operate(input?: { plan: CommercePlan; price: MembershipPrice; routeId: WalletRouteId } | { order: WalletOrder; txHash: string }) {
    if (lock.current || identityChanged || !checked) return; lock.current = true; setPending(true); setError(""); setMessage(""); const current = revision.current;
    let original: WalletAttempt | null = null; let persisted = false;
    try {
      const fresh = await read(current, true); original = readWalletAttempt(actorId); persisted = Boolean(original);
      if (settleCheckpoint(fresh.snapshot, original)) { setMessage("已获得原请求回执，无需再次转账。请以下方订单和实际权益为准。"); return; }
      if (!original && input && "plan" in input) {
        if (unresolved(fresh.snapshot)) throw new Error("membership_pending_order_exists");
        const plan = fresh.plans.find((entry) => entry.key === input.plan.key); const price = plan?.prices.find((entry) => entry.id === input.price.id); const route = fresh.snapshot.catalog.routes.find((entry) => entry.id === input.routeId);
        const shownRoute = mine?.catalog.routes.find((entry) => entry.id === input.routeId);
        if (!fresh.snapshot.catalog.purchase_available || !route?.enabled || !route.recipient || !plan || !price || !shownRoute) throw new Error("membership_wallet_unavailable");
        const quote = walletExpectedQuote(plan, price, route); if (JSON.stringify(quote) !== JSON.stringify(walletExpectedQuote(input.plan, input.price, shownRoute))) throw new Error("membership_quote_changed");
        original = { kind: "checkout", ownerId: actorId, requestId: crypto.randomUUID(), routeId: route.id, expectedQuote: quote };
      } else if (!original && input && "order" in input) {
        const order = fresh.snapshot.orders.find((entry) => entry.id === input.order.id);
        if (!order || !["pending", "expired", "review"].includes(order.status)) throw new Error("membership_wallet_order_not_payable");
        original = { kind: "transfer", ownerId: actorId, orderId: order.id, chain: order.chain, txHash: walletTransferHash(order.chain, input.txHash) };
      }
      if (!original) return; writeWalletAttempt(original); persisted = true; setAttempt(original); await authenticate(current);
      if (JSON.stringify(readWalletAttempt(actorId)) !== JSON.stringify(original)) throw new Error("membership_wallet_checkpoint_changed");
      const repository = membershipWalletRepository(createClient(), actorId);
      if (original.kind === "checkout") await repository.create({ priceId: original.expectedQuote.price_id, routeId: original.routeId, requestId: original.requestId, expectedQuote: original.expectedQuote });
      else await repository.submitTransfer({ orderId: original.orderId, chain: original.chain, txHash: original.txHash });
      await authenticate(current); const confirmed = await read(current);
      if (!settleCheckpoint(confirmed.snapshot, original)) throw new Error("membership_wallet_response_invalid");
      setMessage(original.kind === "checkout" ? "付款订单已生成，请严格使用该订单的网络、币种、收款地址和完整金额。" : "交易哈希已提交核验。无需再次转账；确认成功后服务端自动开通 VIP。");
    } catch (failure) {
      if (current !== revision.current) return;
      let recovered = false;
      if (original && persisted) {
        try { const confirmed = await read(current); recovered = settleCheckpoint(confirmed.snapshot, original);
          const code = failure instanceof Error ? failure.message : "";
          if (!recovered && original.kind === "checkout" && failure instanceof MembershipWalletCheckoutError && failure.status === 409
            && (code === "membership_wallet_quote_changed" || code === "membership_price_unavailable")) {
            clearWalletAttempt(original);
            setAttempt(null);
            setError(code === "membership_wallet_quote_changed" ? membershipWalletError(failure) : "");
            setMessage(code === "membership_price_unavailable"
              ? "原方案已下架或报价不可用，已核实原请求没有订单。请刷新后核对新报价，再主动创建；不会自动创建另一笔付款。"
              : "服务器明确拒绝旧报价，已核实原请求没有订单。请核对新报价后主动创建；不会自动创建另一笔付款。");
            return;
          }
        } catch { /* Keep the exact request when no authoritative receipt exists. */ }
      }
      if (current !== revision.current) return; setError(recovered ? "" : membershipWalletError(failure)); if (/checkpoint|storage|SecurityError|QuotaExceededError/.test(String(failure))) setChecked(false);
      if (recovered) setMessage("原请求回执已恢复，请查看原订单；没有重复发起付款或转账。");
      else if (original && persisted) setMessage("结果仍不确定，原请求已保留。请先核对订单，再使用原请求继续；不要重复转账。");
      else if (original) setMessage("原请求未能安全持久化，尚未发起付款或提交哈希。请核对已有订单后重试，不会继续创建新付款。");
    } finally { if (current === revision.current) { lock.current = false; setPending(false); } }
  }
  if (identityChanged) return <section id="membership-orders" className="grid scroll-mt-20 gap-3 rounded-xl border bg-surface p-5"><p role="alert">账号已变化，旧钱包订单与收款信息已清除。</p><a href="/membership" className="inline-flex min-h-11 w-fit items-center rounded-lg border px-4 text-primary">重新核对当前账号</a></section>;
  return <MembershipWalletSummary mine={mine} plans={plans} initialPlanKey={initialPlanKey} error={error} message={message} pending={pending} blocked={!checked || Boolean(attempt)} hasAttempt={Boolean(attempt)} onRefresh={() => void refresh()} onRecover={() => void operate()} onCreate={(plan, price, routeId) => void operate({ plan, price, routeId })} onSubmit={(order, txHash) => void operate({ order, txHash })} />;
}

export function walletOrderLabel(order: WalletOrder, verification?: WalletVerification, now: number | null = null) {
  if (order.status === "paid") return "付款已确认"; if (order.status === "review" || verification?.status === "review") return "需要人工核对"; if (order.status === "revoked") return "已撤销";
  if (verification?.status === "waiting") return "等待链上确认"; if (verification && ["queued", "leased"].includes(verification.status)) return "正在核验转账";
  return order.status === "expired" || now !== null && Date.parse(order.expires_at) <= now ? "报价已过期" : "等待付款";
}
const grantStatus = { active: "生效中", scheduled: "尚未生效", expired: "已到期", disabled: "方案已停用", revoked: "已撤销" };

function WalletInvoice({ order, grant, verification, pending, blocked, preview, now, onSubmit }: { order: WalletOrder; grant?: WalletPurchaseGrant; verification?: WalletVerification; pending: boolean; blocked: boolean; preview: boolean; now: number | null; onSubmit: (order: WalletOrder, hash: string) => void }) {
  const [hash, setHash] = useState(""); const [error, setError] = useState(""); const [copyStatus, setCopyStatus] = useState(""); const id = `wallet-hash-${order.id}`;
  const expired = order.status === "expired" || now !== null && Date.parse(order.expires_at) <= now; const payable = now !== null && order.status === "pending" && !expired && !verification;
  const terminal = ["paid", "revoked"].includes(order.status);
  const checking = !terminal && order.status !== "review" && verification && ["queued", "leased", "waiting"].includes(verification.status);
  const [editingId, setEditingId] = useState<string | null>(null);
  const correcting = checking && editingId === verification.id;
  async function copy(kind: "recipient" | "amount") { try { await navigator.clipboard.writeText(kind === "recipient" ? order.recipient : order.amount_decimal); setCopyStatus(kind === "recipient" ? "收款地址已复制，请再次核对网络。" : "完整 6 位金额已复制，不含钱包手续费。"); } catch { setCopyStatus("无法复制，请手动核对并复制完整内容。"); } }
  const details = (
    <dl className={styles.invoice}>
      <div>
        <dt>网络与币种（必须一致）</dt>
        <dd className="font-semibold">{walletNetworkLabel(order.chain)} · {order.asset}</dd>
      </div>
      <div>
        <dt>转账期限（北京时间）</dt>
        <dd><time dateTime={order.expires_at}>{membershipDate(order.expires_at)}</time> · 创建后 30 分钟</dd>
      </div>
      <div>
        <dt>实际到账金额（完整 6 位）</dt>
        <dd className={styles.value}>
          <span className={styles.amount} data-wallet-amount>{order.amount_decimal} {order.asset}</span>
          {payable ? <Button type="button" variant="secondary" disabled={preview || pending || blocked} onClick={() => void copy("amount")}>复制完整金额</Button> : null}
        </dd>
        <dd className="text-xs leading-5 text-muted-foreground">基价 {walletAmountDecimal(order.base_amount_units, order.token_decimals)} {order.asset}，含订单唯一尾数，附加最多 0.009999。不能省略尾数，钱包网络手续费另付。</dd>
      </div>
      <div>
        <dt>本订单冻结的收款地址</dt>
        <dd className={styles.value}>
          <span className="rounded-lg bg-muted/40 px-3 py-2 font-mono leading-6" data-wallet-recipient>{preview ? "虚拟测试地址 · 不可转账" : order.recipient}</span>
          {payable ? <Button type="button" variant="secondary" disabled={preview || pending || blocked} onClick={() => void copy("recipient")}>复制收款地址</Button> : null}
        </dd>
      </div>
    </dl>
  );
  return <article className="@container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-card border bg-surface p-4 [overflow-wrap:anywhere] md:p-6" aria-labelledby={`wallet-order-${order.id}`}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 id={`wallet-order-${order.id}`} className="text-lg font-semibold">{order.title_snapshot} · {order.term_months === 1 ? "月度" : "年度"}</h3><span aria-live="polite" className="rounded-lg bg-primary-selected px-3 py-1 text-sm font-semibold text-academy-text">{walletOrderLabel(order, verification, now)}</span></div>
    <p className="break-all text-xs leading-5 text-muted-foreground">订单 {order.id}</p>
    {order.status === "paid" && (
      <div className="grid gap-1 text-sm leading-6">
        {grant ? <>
          <strong className="text-lg">{grant.title} · {grantStatus[grant.status]}</strong>
          <p>本单权益（北京时间）</p>
          <p>{membershipDate(grant.starts_at)} — {membershipDate(grant.ends_at)}</p>
        </> : <p>已确认到账。暂未读取到本单生效记录，请核对下方实际会员权益。</p>}
      </div>
    )}
    {terminal || checking ? (
      <details>
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-academy-accent">查看本单转账明细</summary>
        {details}
        {terminal && verification && <p className="mt-2 break-all font-mono text-xs">交易哈希　{verification.tx_hash}</p>}
      </details>
    ) : details}
    {payable ? <p className="text-sm leading-6">请在期限内通过同链同币完成转账，确保收款地址实际收到上述完整金额。不要向其他网络发送资产。</p> : null}
    {payable && copyStatus ? <p role="status" className="text-sm text-muted-foreground">{copyStatus}</p> : null}
    {!terminal && (order.status === "review" || verification?.status === "review") ? <p className="rounded-lg border bg-muted/40 p-4 text-sm leading-6">金额不足、超付、币种 / 网络不符或迟到的付款需要人工核对，不会自动退款或自动开通。请保留交易哈希，不要再次转账。</p> : null}
    {terminal && verification?.status === "review" ? <p className="text-sm leading-6 text-muted-foreground">此订单的额外哈希需人工核对，不更改既有付款状态，不重复授予 VIP，不自动退款。</p> : null}
    {expired && order.status !== "paid" ? <p className="text-sm leading-6 text-muted-foreground">此付款报价已经过期，请勿继续转账。若已在期限内转账，仍可提交原交易哈希；链上确认晚到不等于重新付款。真正迟到的到账将进入人工核对。</p> : null}
    {verification && !terminal ? (
      <div className="grid gap-2 rounded-lg bg-muted/40 p-4 text-sm leading-6">
        {checking ? <><strong>已提交交易哈希，无需再次操作。</strong><p>保持页面打开并停留在此页，系统每 15 秒核对一次。请勿重复转账。</p></> : <p>已提交的交易哈希</p>}
        <code className="break-all text-xs">{verification.tx_hash}</code>
      </div>
    ) : null}
    {checking ? (
      <Button type="button" variant="secondary" className="min-h-11 w-fit" aria-expanded={Boolean(correcting)} disabled={pending || blocked}
        onClick={() => { setEditingId(correcting ? null : verification.id); setHash(""); setError(""); }}>
        {correcting ? "取消修正" : "交易哈希填错了？"}
      </Button>
    ) : null}
    {(!checking || correcting) && ["pending", "expired", "review"].includes(order.status) && (!verification || verification.status !== "settled") ? <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); setError(""); try { const value = walletTransferHash(order.chain, hash); onSubmit(order, value); } catch (failure) { setError(membershipWalletError(failure)); event.currentTarget.querySelector<HTMLInputElement>("input")?.focus(); } }}><Field><Label htmlFor={id}>{verification ? "核对后的正确交易哈希" : "已转账的交易哈希"}</Label><Input id={id} className="min-h-11 font-mono" value={hash} onChange={(event) => { setHash(event.target.value); setError(""); }} autoComplete="off" spellCheck={false} maxLength={66} required disabled={pending || blocked || preview} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : `${id}-hint`} /><p id={`${id}-hint`} className="text-xs leading-5 text-muted-foreground">填写该网络完整交易哈希。提交仅进入核验队列，不代表已付款或已开通。若原哈希填错，可核对后提交正确哈希，不要另行转账。</p></Field>{error ? <FieldMessage id={`${id}-error`} role="alert">{error}</FieldMessage> : null}<Button type="submit" className="min-h-11 w-fit" disabled={pending || blocked || preview}>{pending ? "正在核对…" : verification ? "提交修正哈希核验" : "提交交易哈希核验"}</Button></form> : null}
  </article>;
}

export function MembershipWalletSummary({ mine, plans, initialPlanKey, error = "", message = "", pending = false, blocked = false, hasAttempt = false, preview = false, onRefresh, onRecover, onCreate, onSubmit }: { mine: MyMembershipWallet | null; plans: CommercePlan[]; initialPlanKey?: AnnualMembershipTier; error?: string; message?: string; pending?: boolean; blocked?: boolean; hasAttempt?: boolean; preview?: boolean; onRefresh: () => void; onRecover: () => void; onCreate: (plan: CommercePlan, price: MembershipPrice, routeId: WalletRouteId) => void; onSubmit: (order: WalletOrder, hash: string) => void }) {
  const [routeId, setRouteId] = useState("");
  const [selectedPriceId, setPriceId] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { const update = () => setNow(Date.now()); update(); const timer = window.setInterval(update, 1000); return () => window.clearInterval(timer); }, []);
  const annual = annualMembershipChoices(plans);
  const selected = selectedPriceId === null
    ? annual.find(({ plan }) => plan.key === initialPlanKey)
    : annual.find(({ price }) => price.id === selectedPriceId);
  const { plan, price } = selected ?? {};
  const route = mine?.catalog.routes.find((entry) => entry.id === routeId);
  const choices = mine?.catalog.routes.filter((entry) => ["tron-usdt", "bsc-usdt"].includes(entry.id) && entry.asset === "USDT" && entry.enabled && entry.recipient !== null) ?? [];
  const hasUnresolved = Boolean(mine && unresolved(mine, now ?? 0));
  const acceptsCheckout = Boolean(mine?.catalog.purchase_available && !hasUnresolved);
  const canCreate = Boolean(acceptsCheckout && route?.enabled && route.recipient && plan && price && acknowledged && !blocked && !pending);
  // Keep a newly confirmed order in place while the buyer is reading the receipt.
  const [previouslyPaid] = useState(() => new Set(mine?.orders.filter((order) => order.status === "paid").map((order) => order.id)));
  const ordersFirst = hasUnresolved || mine?.orders.some((order) => order.status === "paid" && (!initialPlanKey || !previouslyPaid.has(order.id)));
  const first = mine?.orders.find((order) => unresolvedOrder(mine, order, now ?? 0)) ?? mine?.orders[0];
  const orderView = (order: WalletOrder) => (
    <WalletInvoice key={order.id} order={order}
      grant={mine?.purchase_grants.find((grant) => grant.order_id === order.id)}
      verification={mine?.verifications.find((entry) => entry.order_id === order.id)}
      pending={pending} blocked={blocked} preview={preview} now={now} onSubmit={onSubmit} />
  );
  const creating = useRef(false);
  const orderList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!creating.current || pending) return;
    creating.current = false;
    if (hasUnresolved) {
      orderList.current?.focus({ preventScroll: true });
      orderList.current?.scrollIntoView?.({ block: "start" });
    }
  }, [pending, hasUnresolved]);
  const orders = !mine ? <div id="membership-orders" tabIndex={-1} className="grid scroll-mt-[calc(var(--site-header-height)+1rem)] gap-3">
      <p className="rounded-xl border border-dashed p-5 text-sm leading-6 text-muted-foreground">未能读取本人钱包支付记录，请点击核对后重试。未知状态不视为已开通，也不显示付款地址。</p>
      <Button type="button" variant="secondary" className="min-h-11 w-fit" disabled={pending} onClick={onRefresh}>{pending ? "正在核对…" : "核对钱包订单"}</Button>
    </div> : (
    <div ref={orderList} id="membership-orders" tabIndex={-1} className="grid grid-cols-[minmax(0,1fr)] scroll-mt-[calc(var(--site-header-height)+1rem)] gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">我的钱包付款订单</h3>
          <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={onRefresh}>{pending ? "正在核对…" : "核对钱包订单"}</Button>
        </div>
        {first ? orderView(first) : <p className="text-sm text-muted-foreground">暂无钱包付款订单，尚未发起任何转账。</p>}
        <div className="grid gap-2 rounded-card border-s-2 border-primary bg-surface-subtle p-5"><h3 className="font-semibold">当前实际会员权益</h3><p>{effectiveMembershipLabel(mine.effective)}</p><p className="text-sm text-muted-foreground">平台 AI 每日 {mine.effective.ai_daily_limit} 次 · {membershipDiscount(mine.effective.mentor_discount_bps)}</p></div>
        {mine.orders.filter((order) => order.id !== first?.id).map(orderView)}
        {!preview ? <Link href="#membership-history" className="academy-section-link min-h-11 w-fit max-w-full">查看既有购买与授权记录</Link> : null}
      </div>
  );
  const upgrade = <p className="text-sm leading-6 text-muted-foreground">升级到 SVIP 时，不按 VIP 剩余时长抵扣或折算。SVIP 自链上确认起独立计时，原 VIP 记录保留。</p>;
  return <section aria-labelledby="membership-wallet-title" className="grid gap-6">
    <h2 id="membership-wallet-title" className="sr-only">会员钱包支付</h2>
    {error ? <FieldMessage role="alert">{error}</FieldMessage> : null}{message ? <p role="status" className="rounded-xl border bg-muted/40 p-4 text-sm leading-6">{message}</p> : null}
    {hasAttempt ? <Button type="button" variant="secondary" className="min-h-11 w-fit" disabled={pending} onClick={onRecover}>核对并继续原钱包请求</Button> : null}
    {mine && (!mine.catalog.purchase_available ? <p role="status" className="rounded-xl border bg-muted/40 p-4 text-sm leading-6">钱包收款尚未配置或未开放，当前不可付款。不显示真实或样例付款地址；原有账号与公开内容不受影响。</p> : hasUnresolved ? <p role="status" className="text-sm leading-6">请先处理下方原订单或等待核验结果，不要重复创建订单或转账。</p> : null)}
    {ordersFirst ? orders : null}
    {acceptsCheckout || annual.length ? (
      <form className={acceptsCheckout ? styles.columns : styles.options} onSubmit={(event) => {
        event.preventDefault();
        if (canCreate && !preview && plan && price && route) {
          creating.current = true;
          onCreate(plan, price, route.id);
        }
      }}>
        <div className={styles.options}>
          <MembershipPlanSelector plans={plans} selectedPriceId={price?.id ?? ""} disabled={!acceptsCheckout || pending || blocked} onChange={(_plan, nextPrice) => { setPriceId(nextPrice.id); setAcknowledged(false); }} />
          {acceptsCheckout ? <AcademyPaymentRail routes={choices} selectedRouteId={routeId} disabled={pending || blocked} onChange={(nextRouteId) => { setRouteId(nextRouteId); setAcknowledged(false); }} /> : null}
          {upgrade}
        </div>
        {acceptsCheckout ? (
          <aside aria-label="订单摘要" className={styles.summary}>
            <header aria-live="polite">
              <h3 className="text-lg font-semibold">{plan ? `确认${plan.title} · 年度` : "确认年度订阅"}</h3>
              <p className="text-sm text-muted-foreground">方案基价 · 一次性付款，不自动续费</p>
              <strong className={styles.amount}>{price ? `${annualAmount(price)} USDT` : "请选择方案"}</strong>
              <p className="text-sm">支付网络　{route?.enabled && route.recipient ? walletRouteLabel(route) : "请选择网络"}</p>
            </header>
            <p className="border-t border-academy-border pt-3 text-sm leading-6 text-muted-foreground">创建订单后会分配唯一尾数，实际到账金额比基价增加最多 0.009999 USDT。请按订单显示的完整 6 位小数转账，钱包手续费另付。</p>
            <label className="flex min-h-11 items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} disabled={pending || blocked} />我会核对同链同币、完整到账金额，并在 30 分钟内转账。少付、超付或迟到须人工核对，不自动退款。</label>
            <Button type="submit" size="large" disabled={!canCreate || preview}>生成钱包付款订单</Button>
            <p className="text-sm leading-6 text-muted-foreground">付款与人工核对问题请联系 <a className="text-academy-accent underline underline-offset-4" href="mailto:whan29032@gmail.com">站点支持</a> 并附订单编号。请勿发送私钥、助记词或钱包登录信息。<Link className="ml-2 text-academy-accent underline underline-offset-4" href="/terms">服务条款</Link></p>
          </aside>
        ) : null}
      </form>
    ) : null}
    {!ordersFirst ? orders : null}
    {mine ? <div className="grid gap-3"><h3 className="text-lg font-semibold">钱包购买生效记录</h3>{mine.purchase_grants.length ? <ul className="grid gap-3">{mine.purchase_grants.map((grant) => <li key={grant.id} className="grid gap-2 rounded-xl border bg-surface p-4 text-sm"><strong>{grant.title} · {grantStatus[grant.status]}</strong><span>北京时间：{membershipDate(grant.starts_at)} — {membershipDate(grant.ends_at)}</span><span className="text-muted-foreground">购买时平台 AI 每日 {grant.ai_daily_limit} 次 · {membershipDiscount(grant.mentor_discount_bps)}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">暂无钱包购买生效记录。</p>}</div> : null}
  </section>;
}
