import type { ReactNode } from "react";
import Image from "next/image";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { Badge } from "@wavekb/ui";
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

export const membershipPlanActionClass = "academy-plan-card__action inline-flex min-h-11 items-center justify-center gap-2 rounded-pill px-4 text-center text-sm font-semibold";

export function MembershipPlanAction({ children }: { children: ReactNode }) {
  return <>{children}<ArrowUpRight aria-hidden size={17} weight="bold" /></>;
}

export function annualAmount(price: MembershipPrice) {
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(price.amount_minor / 100);
}

export function MembershipPlanCard({ plan, price, control, action }: {
  plan: CommercePlan;
  price: MembershipPrice;
  control?: ReactNode;
  action: ReactNode;
}) {
  const svip = plan.key === "svip";
  const image = svip ? "/images/academy/membership-svip.png" : "/images/academy/membership-vip.png";
  const amount = annualAmount(price);
  const discount = plan.mentor_discount_bps > 0 ? `导师服务 ${(10000 - plan.mentor_discount_bps) / 1000} 折` : "导师服务原价";
  return (
    <span className={`academy-plan-card ${svip ? "academy-plan-card--svip" : ""}`}>
      <span className="academy-plan-card__cover">
        <Image src={image} alt={`${plan.title}方案插图`} fill sizes={control ? "6rem" : "(min-width: 640px) 21rem, 46vw"} className="object-cover object-[center_60%]" />
      </span>
      {control}
      <span className="academy-plan-card__body">
        <span className="academy-plan-card__title grid justify-items-start gap-1">
          <Badge className="mb-1" variant={svip ? "primary" : "neutral"}>{svip ? "推荐方案" : "年度方案"}</Badge>
          <span className="academy-plan-card__caption text-xs font-semibold tracking-[.09em] text-muted-foreground">{plan.key.toUpperCase()} MEMBERSHIP</span>
          <strong className="text-2xl leading-tight">{plan.title}</strong>
          <span className="tabular-nums"><strong className="text-3xl">{amount}</strong> USDT / 年</span>
        </span>
        <span className="grid gap-2 text-center">
          <span className="academy-plan-benefits text-sm font-semibold">{control ? `AI 每日 ${plan.ai_daily_limit} 次 · ${discount}` : (
            <><span>AI 每日 {plan.ai_daily_limit} 次</span><span>{discount}</span></>
          )}</span>
          {action}
        </span>
      </span>
    </span>
  );
}
