import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { AcademyPageShell } from "@/components/academy-page-shell";
import { MembershipCenter } from "@/components/membership-center";
import { MembershipCommerce } from "@/components/membership-commerce";
import { MembershipWallet } from "@/components/membership-wallet";
import { membershipCheckoutPath } from "@/components/membership-plans-catalog";
import { membershipWalletError, parseMyMembershipWallet } from "@/lib/membership/wallet-types";
import { requireActiveMember } from "@/lib/auth/dal";
import { membershipError, parseMyMembership } from "@/lib/membership/types";
import { createClient } from "@/lib/supabase/server";
import { membershipCommerceError, parseMyMembershipCommerce } from "@/lib/membership/commerce-types";
import { getMyProfile } from "@/lib/member/server-repository";
import { personalCenterPath } from "@/lib/member/personal-center-path";

export const metadata: Metadata = { title: "订阅", robots: { index: false, follow: false } };
export default async function MembershipPage({ searchParams }: { searchParams?: Promise<{ plan?: string | string[]; view?: string | string[] }> } = {}) {
  const query = await searchParams;
  const plan = query?.plan === "vip" || query?.plan === "svip" ? query.plan : undefined;
  const returnPath = plan ? membershipCheckoutPath(plan) : query?.view === "orders" ? "/membership?view=orders#membership-orders" : "/membership";
  const actor = await requireActiveMember(returnPath);
  const [manual, commerce, profile, wallet] = await Promise.all([
    (async () => { try { const result = await (await createClient()).rpc("get_my_membership"); if (result.error) throw result.error; return { value: parseMyMembership(result.data), error: "" }; } catch (failure) { return { value: null, error: membershipError(failure) }; } })(),
    (async () => { try { const result = await (await createClient()).rpc("get_my_membership_commerce", { p_actor_id: actor.id }); if (result.error) throw result.error; const value = parseMyMembershipCommerce(result.data); if (value.effective.user_id !== actor.id) throw new Error("membership_commerce_response_invalid"); return { value, error: "" }; } catch (failure) { return { value: null, error: membershipCommerceError(failure) }; } })(),
    getMyProfile(actor.id).catch(() => null),
    (async () => { try { const result = await (await createClient()).rpc("get_my_membership_wallet", { p_actor_id: actor.id }); if (result.error) throw result.error; const value = parseMyMembershipWallet(result.data); if (value.effective.user_id !== actor.id) throw new Error("membership_wallet_response_invalid"); return { value, error: "" }; } catch (failure) { return { value: null, error: membershipWalletError(failure) }; } })(),
  ]);
  return (
    <AcademyPageShell
      title="订阅"
      description={<span className="inline-flex flex-wrap gap-x-4">
        <Link href="#membership-orders" className="academy-section-link min-h-11">会员订单 <ArrowUpRight aria-hidden size={16} /></Link>
        <Link href="/tutoring" className="academy-section-link min-h-11" prefetch={false}>我的辅导 <ArrowUpRight aria-hidden size={16} /></Link>
      </span>}
      actions={<Link href={personalCenterPath(actor.id, profile)} className="inline-flex min-h-11 items-center rounded-control border border-academy-border bg-academy-surface px-4 text-sm font-semibold text-academy-text hover:border-academy-accent focus-visible:ring-2 focus-visible:ring-ring">返回个人中心</Link>}
    >
      <div className="grid max-w-[86rem] gap-10">
        <section id="membership-checkout" aria-label="会员订阅与钱包付款" className="grid scroll-mt-20 gap-5">
          <MembershipWallet key={`wallet:${actor.id}:${plan ?? ""}`} actorId={actor.id} initial={wallet.value}
            initialPlans={commerce.value?.catalog.plans ?? []} initialPlanKey={plan} initialError={wallet.error} />
        </section>
        <section id="membership-history" aria-label="我的会员历史与权益" className="grid scroll-mt-20 gap-10 border-t border-academy-border pt-8">
          <MembershipCommerce readOnly key={`commerce:${actor.id}`} actorId={actor.id} initial={commerce.value} initialError={commerce.error} />
          <MembershipCenter key={actor.id} actorId={actor.id} initial={manual.value} initialError={manual.error} />
        </section>
      </div>
    </AcademyPageShell>
  );
}
