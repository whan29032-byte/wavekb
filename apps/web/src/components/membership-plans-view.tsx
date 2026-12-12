import type { ComponentProps } from "react";
import { SubscriptionShell } from "./subscription-shell";
import { MembershipPlansCatalog } from "./membership-plans-catalog";

export function MembershipPlansView(plans: ComponentProps<typeof MembershipPlansCatalog>) {
  return (
    <SubscriptionShell section="plans" signedIn={Boolean(plans.signedIn)}>
      <MembershipPlansCatalog {...plans} />
    </SubscriptionShell>
  );
}
