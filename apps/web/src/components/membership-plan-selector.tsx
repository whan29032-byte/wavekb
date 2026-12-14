import type { CommercePlan, MembershipPrice } from "@/lib/membership/commerce-types";
import { annualMembershipChoices, MembershipPlanCard } from "./membership-plan-card";

export function MembershipPlanSelector({ plans, selectedPriceId, disabled = false, onChange }: {
  plans: CommercePlan[];
  selectedPriceId: string;
  disabled?: boolean;
  onChange: (plan: CommercePlan, price: MembershipPrice) => void;
}) {
  const choices = annualMembershipChoices(plans);

  const selected = choices.find(({ price }) => price.id === selectedPriceId);
  return (
    <fieldset className="academy-plan-container grid min-w-0 grid-cols-1 gap-3">
      <legend className="mb-3 text-lg font-semibold text-academy-text">选择年度会员方案</legend>
      {selected && !disabled ? <p className="text-sm font-semibold text-academy-accent">已选 {selected.plan.title} · 年度</p> : null}
      {choices.length ? (
        <div className="academy-plan-grid academy-plan-grid--checkout">
          {choices.map(({ plan, price }) => {
            const checked = selectedPriceId === price.id;
            return (
              <label key={price.id} className="academy-plan-choice">
                <MembershipPlanCard plan={plan} price={price} control={(
                  <input type="radio" name="membership-plan" value={price.id} checked={checked} disabled={disabled}
                    onChange={() => onChange(plan, price)} className="absolute right-3 top-3 z-10 size-5 accent-[var(--academy-accent)]" />
                )} action={<span className="academy-plan-selection">{disabled ? "暂不可订阅" : checked ? "已选择" : "选择方案"}</span>} />
              </label>
            );
          })}
        </div>
      ) : <p role="status" className="text-sm leading-6 text-academy-muted">尚未发布可购买的年度 USD 方案，请稍后核对；不能生成付款订单。</p>}
    </fieldset>
  );
}
