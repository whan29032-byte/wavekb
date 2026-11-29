import type { ReactNode } from "react";
import Image from "next/image";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import type { CommercePlan, MembershipPrice } from "@/lib/membership/commerce-types";

export type AnnualMembershipTier = "vip" | "svip";

export function annualMembershipChoices(plans: CommercePlan[]) {
  return plans
    .filter((plan): plan is CommercePlan & { key: AnnualMembershipTier } => plan.enabled && (plan.key === "vip" || plan.key === "svip"))
    .flatMap((plan) => plan.prices
      .filter((price) => price.published && price.currency === "USD" && price.term_months === 12)
      .map((price) => ({ plan, price })))
    .sort((a, b) => a.plan.key === b.plan.key ? 0 : a.plan.key === "vip" ? -1 : 1);
}

export const membershipPlanActionClass = "academy-plan-card__action inline-flex min-h-11 items-center justify-center gap-2 rounded-pill px-4 text-center text-base font-semibold text-academy-canvas";

export function MembershipPlanAction({ children }: { children: ReactNode }) {
  return <>{children}<ArrowUpRight aria-hidden size={17} weight="bold" /></>;
}

export function MembershipPlanCard({ plan, price, control, action }: {
  plan: CommercePlan;
  price: MembershipPrice;
  control?: ReactNode;
  action: ReactNode;
}) {
  const svip = plan.key === "svip";
  const image = svip ? "/images/academy/membership-svip.png" : "/images/academy/membership-vip.png";
  const amount = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(price.amount_minor / 100);
  const discount = plan.mentor_discount_bps > 0 ? `导师服务 ${(10000 - plan.mentor_discount_bps) / 1000} 折` : "导师服务原价";
  return (
    <span className={`academy-plan-card ${svip ? "academy-plan-card--svip" : ""}`}>
      <Image src={image} alt={`${plan.title}方案插图`} fill sizes="(min-width: 640px) 21rem, calc(100vw - 2rem)" className="object-cover" preload={!svip} />
      <span aria-hidden className="academy-plan-card__shade" />
      {control}
      <span className="academy-plan-card__body">
        <span className="grid justify-items-start gap-1 pr-5">
          <span className="mb-1 w-fit rounded-pill border border-academy-border bg-academy-canvas/70 px-3 py-1 text-xs font-semibold">{svip ? "推荐方案" : "年度方案"}</span>
          <span className="text-xs font-semibold tracking-[.09em] text-academy-muted">{plan.key.toUpperCase()} MEMBERSHIP</span>
          <strong className="text-2xl leading-tight">{plan.title}</strong>
          <span className="tabular-nums"><strong className="text-3xl">{amount}</strong> USDT / 年</span>
        </span>
        <span className="grid gap-2 text-center">
          <span className="text-sm font-semibold">AI 每日 {plan.ai_daily_limit} 次 · {discount}</span>
          {action}
        </span>
      </span>
    </span>
  );
}
