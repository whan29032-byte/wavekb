import type { CommercePlan, MembershipPrice } from "@/lib/membership/commerce-types";
import { annualMembershipChoices, MembershipPlanAction, MembershipPlanCard, membershipPlanActionClass } from "./membership-plan-card";

export function MembershipPlanSelector({ plans, selectedPriceId, disabled = false, onChange }: {
  plans: CommercePlan[];
  selectedPriceId: string;
  disabled?: boolean;
  onChange: (plan: CommercePlan, price: MembershipPrice) => void;
}) {
  const choices = annualMembershipChoices(plans);

  return (
    <fieldset className="grid min-w-0 gap-4">
      <legend className="text-sm font-semibold text-academy-text">选择年度会员方案</legend>
      {choices.length ? (
        <div className="academy-plan-grid">
          {choices.map(({ plan, price }) => {
            const checked = selectedPriceId === price.id;
            return (
              <label key={price.id} className="academy-plan-choice">
                <MembershipPlanCard plan={plan} price={price} control={(
                  <input type="radio" name="membership-plan" value={price.id} checked={checked} disabled={disabled}
                    onChange={() => onChange(plan, price)} className="absolute right-5 top-5 z-10 size-5 accent-[var(--academy-accent)]" />
                )} action={disabled ? <span className="inline-flex min-h-11 items-center justify-center rounded-pill border border-academy-border px-4 text-sm text-academy-text">暂不可订阅</span> : <span className={membershipPlanActionClass}><MembershipPlanAction>{checked ? "已选择" : "立即订阅"}</MembershipPlanAction></span>} />
              </label>
            );
          })}
        </div>
      ) : <p role="status" className="text-sm leading-6 text-academy-muted">尚未发布可购买的年度 USD 方案，请稍后核对；不能生成付款订单。</p>}
    </fieldset>
  );
}
