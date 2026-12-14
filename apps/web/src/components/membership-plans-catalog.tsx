import Link from "next/link";
import type { EffectiveMembershipEntitlements, MembershipCatalog } from "@/lib/membership/commerce-types";
import { parseWalletCatalog, type WalletCatalog } from "@/lib/membership/wallet-types";
import { authContinuationPath } from "@/lib/auth/return-path";
import { annualMembershipChoices, MembershipPlanAction, MembershipPlanCard, membershipPlanActionClass, type AnnualMembershipTier } from "./membership-plan-card";
import styles from "./membership-plans-catalog.module.css";

export function membershipMoney(amountMinor: number, currency: string) {
  return new Intl.NumberFormat("zh-CN", { style: "currency", currency, minimumFractionDigits: 2 }).format(amountMinor / 100);
}

export function membershipDiscount(basisPoints: number) {
  return basisPoints === 0 ? "按导师原价" : `导师优惠 ${basisPoints / 100}%（${(10000 - basisPoints) / 1000} 折）`;
}

export function effectiveMembershipLabel(effective: EffectiveMembershipEntitlements) {
  if (effective.membership_tier === "svip") return "有效 SVIP 会员";
  return effective.has_vip ? "有效 VIP 会员" : "暂无有效 VIP 权益";
}

export function membershipCheckoutPath(tier: AnnualMembershipTier) {
  return `/membership?plan=${tier}#membership-checkout`;
}

function MembershipGuide({ plans }: { plans: ReturnType<typeof annualMembershipChoices> }) {
  return (
    <aside aria-labelledby="membership-guide-title" className={styles.guide}>
      <h2 id="membership-guide-title" className="text-xl font-semibold">年度权益对照</h2>
      <table aria-labelledby="membership-guide-title" className="w-full text-sm tabular-nums">
        <thead>
          <tr>
            <th scope="col">权益</th>
            {plans.map(({ plan, price }) => <th key={price.id} scope="col">{plan.key.toUpperCase()}</th>)}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">平台 AI 每日额度</th>
            {plans.map(({ plan, price }) => <td key={price.id}>{plan.ai_daily_limit} 次</td>)}
          </tr>
          <tr>
            <th scope="row">导师服务折扣</th>
            {plans.map(({ plan, price }) => (
              <td key={price.id}>{plan.mentor_discount_bps ? `省 ${plan.mentor_discount_bps / 100}%` : "原价"}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <section>
        <h3 className="font-semibold">一次 AI 分析怎么算？</h3>
        <p>在分析页选择「Hermes 云端研究」，点击「启动 AI 候选分析」。平台每接收一个新任务计 1 次，自动重试不重复计次，确认最终失败后返还。</p>
        <p>每天北京时间零点重置。自带 Key 不扣平台额度。</p>
      </section>
      <section>
        <h3 className="font-semibold">导师辅导另付费</h3>
        <p>年度会员不含一对一辅导。<Link href="/subscribe?tab=mentors" className="font-semibold text-academy-accent underline underline-offset-4">按导师选方案</Link>或浏览<Link href="/subscribe?tab=courses" className="font-semibold text-academy-accent underline underline-offset-4">导师课程</Link>。折扣适用于新订单，以结算报价为准。</p>
      </section>
      <section>
        <h3 className="font-semibold">升级与续费</h3>
        {plans.some(({ plan }) => plan.key === "svip") ? (
          <p>升级到 SVIP 时，不按 VIP 剩余时长抵扣或折算。SVIP 自链上确认起独立计时，原 VIP 记录保留。</p>
        ) : null}
        <p>有效期内同档续费从原有效期结束后起算。</p>
      </section>
    </aside>
  );
}

export function MembershipPlansCatalog({ catalog, error = "", walletCatalog, walletError = "", signedIn = false }: {
  catalog: MembershipCatalog | null;
  error?: string;
  walletCatalog?: WalletCatalog | null;
  walletError?: string;
  signedIn?: boolean;
}) {
  let wallet: WalletCatalog | null = null;
  if (walletCatalog && !walletError) {
    try { wallet = parseWalletCatalog(walletCatalog); } catch { /* Unknown availability stays informational. */ }
  }
  const walletOpen = wallet?.purchase_available === true;
  const plans = annualMembershipChoices(catalog?.plans ?? []);
  const offers = <section className="academy-plan-container grid min-w-0 content-start gap-4" aria-labelledby="paid-membership-title">
    <h2 id="paid-membership-title" className="sr-only">年度会员方案</h2>
    {!catalog ? <p role="alert" className="text-sm leading-6 text-academy-muted">{error || "暂时无法读取公开会员方案，请稍后重新打开本页。"}</p>
      : plans.length ? <div className="academy-plan-grid">{plans.map(({ plan, price }) => {
        const checkout = membershipCheckoutPath(plan.key);
        return <article key={price.id}>
          <MembershipPlanCard plan={plan} price={price} action={walletOpen
            ? <Link href={signedIn ? checkout : authContinuationPath("/login", checkout)} aria-label={`立即订阅 ${plan.title}`} data-analytics-event="checkout_open"
              className={`${membershipPlanActionClass} focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-academy-accent`}><MembershipPlanAction>立即订阅</MembershipPlanAction></Link>
            : <span className="inline-flex min-h-11 items-center justify-center rounded-pill border border-academy-border bg-academy-canvas/75 px-4 text-sm text-academy-muted">仅供查看</span>} />
        </article>;
      })}</div> : <p className="text-sm text-academy-muted">暂无已发布的年度会员方案。</p>}
    {catalog && !walletOpen ? <p role="status" className="text-sm leading-6 text-academy-muted">{wallet === null ? walletError || "钱包付款状态待核实，请稍后重试。" : "钱包付款尚未开放。"}已发布的方案可供查看。</p> : null}
  </section>;
  return plans.length ? (
    <div className={styles.layout}>
      {offers}
      <MembershipGuide plans={plans} />
    </div>
  ) : offers;
}
