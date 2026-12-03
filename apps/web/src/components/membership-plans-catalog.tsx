import Link from "next/link";
import type { EffectiveMembershipEntitlements, MembershipCatalog } from "@/lib/membership/commerce-types";
import { parseWalletCatalog, type WalletCatalog } from "@/lib/membership/wallet-types";
import { authContinuationPath } from "@/lib/auth/return-path";
import { annualMembershipChoices, MembershipPlanAction, MembershipPlanCard, membershipPlanActionClass, type AnnualMembershipTier } from "./membership-plan-card";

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
  return <section className="grid gap-4" aria-labelledby="paid-membership-title">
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
}
