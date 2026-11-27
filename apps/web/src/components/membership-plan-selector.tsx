import Image from "next/image";
import { ArrowUpRight } from "@phosphor-icons/react";
import type { CommercePlan, MembershipPrice } from "@/lib/membership/commerce-types";

type AnnualChoice = { plan: CommercePlan; price: MembershipPrice };

function annualChoices(plans: CommercePlan[]): AnnualChoice[] {
  return plans
    .filter((plan) => plan.enabled && (plan.key === "vip" || plan.key === "svip"))
    .flatMap((plan) => plan.prices
      .filter((price) => price.published && price.currency === "USD" && price.term_months === 12)
      .map((price) => ({ plan, price })));
}

function planImage(plan: CommercePlan) {
  return plan.key === "svip" ? "/images/academy/membership-svip.png" : "/images/academy/membership-vip.png";
}

function annualAmount(price: MembershipPrice) {
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(price.amount_minor / 100);
}

function mentorDiscount(basisPoints: number) {
  return `${(10000 - basisPoints) / 1000} 折`;
}

export function MembershipPlanSelector({ plans, selectedPriceId, disabled = false, onChange }: {
  plans: CommercePlan[];
  selectedPriceId: string;
  disabled?: boolean;
  onChange: (plan: CommercePlan, price: MembershipPrice) => void;
}) {
  const choices = annualChoices(plans);

  return (
    <fieldset className="grid gap-4">
      <legend className="text-sm font-semibold text-academy-text">选择年度会员方案</legend>
      {choices.length ? (
        <div className="grid max-w-[46rem] gap-4 sm:grid-cols-2">
          {choices.map(({ plan, price }) => {
            const checked = selectedPriceId === price.id;
            return (
              <label
                key={price.id}
                className="group relative grid min-h-[25rem] cursor-pointer overflow-hidden rounded-panel border border-academy-border bg-academy-surface p-5 text-academy-text shadow-card transition-[border-color,box-shadow,transform] duration-[var(--motion-normal)] hover:-translate-y-0.5 hover:border-academy-accent hover:shadow-card-hover focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-academy-canvas has-[:checked]:border-academy-accent has-[:checked]:shadow-card-hover motion-reduce:transform-none motion-reduce:transition-none has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
              >
                <Image
                  src={planImage(plan)}
                  alt={`${plan.title}方案插图`}
                  fill
                  sizes="(min-width: 640px) 22rem, calc(100vw - 3rem)"
                  className="object-cover"
                  priority={plan.key === "vip"}
                />
                <span aria-hidden className="absolute inset-0 bg-academy-canvas/35" />
                <input
                  type="radio"
                  name="membership-plan"
                  value={price.id}
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onChange(plan, price)}
                  className="absolute right-5 top-5 z-10 size-5 accent-[var(--academy-accent)]"
                />
                <span className="relative z-[1] grid content-between gap-6">
                  <span className="grid gap-2 pr-8">
                    <span className="w-fit rounded-pill border border-academy-border bg-academy-canvas/70 px-3 py-1 text-xs font-semibold">{plan.key === "svip" ? "推荐方案" : "年度方案"}</span>
                    <span className="text-xs font-semibold tracking-[.12em] text-academy-muted">{plan.key.toUpperCase()} MEMBERSHIP</span>
                    <strong className="text-2xl">{plan.title}</strong>
                    <span className="tabular-nums"><strong className="text-3xl">{annualAmount(price)}</strong> USDT / 年</span>
                  </span>
                  <span className="grid gap-3 self-end">
                    <span className="text-sm font-semibold">AI 每日 {plan.ai_daily_limit} 次 · 导师服务 {mentorDiscount(plan.mentor_discount_bps)}</span>
                    <span className="inline-flex min-h-11 items-center justify-center gap-2 rounded-pill bg-white px-5 text-base font-semibold text-academy-canvas">
                      {checked ? "已选择" : "立即订阅"}<ArrowUpRight aria-hidden size={18} weight="bold" />
                    </span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      ) : <p role="status" className="text-sm leading-6 text-academy-muted">尚未发布可购买的年度 USD 方案，请稍后核对；不能生成付款订单。</p>}
    </fieldset>
  );
}
