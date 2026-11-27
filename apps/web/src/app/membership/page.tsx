import type { Metadata } from "next";
import Link from "next/link";
import { AcademyPageShell } from "@/components/academy-page-shell";
import { MembershipCenter } from "@/components/membership-center";
import { MembershipCommerce } from "@/components/membership-commerce";
import { MembershipWallet } from "@/components/membership-wallet";
import { MentorAcademyCatalog } from "@/components/mentor-academy-catalog";
import { listMentorCatalog } from "@/lib/mentor/server-repository";
import { membershipWalletError, parseMyMembershipWallet } from "@/lib/membership/wallet-types";
import { requireActiveMember } from "@/lib/auth/dal";
import { membershipError, parseMyMembership } from "@/lib/membership/types";
import { createClient } from "@/lib/supabase/server";
import { membershipCommerceError, parseMyMembershipCommerce } from "@/lib/membership/commerce-types";
import { getMyProfile } from "@/lib/member/server-repository";
import { personalCenterPath } from "@/lib/member/personal-center-path";

export const metadata: Metadata = { title: "订阅", robots: { index: false, follow: false } };
export default async function MembershipPage() {
  const actor = await requireActiveMember("/membership");
  const [manual, commerce, profile, wallet, mentors] = await Promise.all([
    (async () => { try { const result = await (await createClient()).rpc("get_my_membership"); if (result.error) throw result.error; return { value: parseMyMembership(result.data), error: "" }; } catch (failure) { return { value: null, error: membershipError(failure) }; } })(),
    (async () => { try { const result = await (await createClient()).rpc("get_my_membership_commerce", { p_actor_id: actor.id }); if (result.error) throw result.error; const value = parseMyMembershipCommerce(result.data); if (value.effective.user_id !== actor.id) throw new Error("membership_commerce_response_invalid"); return { value, error: "" }; } catch (failure) { return { value: null, error: membershipCommerceError(failure) }; } })(),
    getMyProfile(actor.id).catch(() => null),
    (async () => { try { const result = await (await createClient()).rpc("get_my_membership_wallet", { p_actor_id: actor.id }); if (result.error) throw result.error; const value = parseMyMembershipWallet(result.data); if (value.effective.user_id !== actor.id) throw new Error("membership_wallet_response_invalid"); return { value, error: "" }; } catch (failure) { return { value: null, error: membershipWalletError(failure) }; } })(),
    listMentorCatalog().catch(() => null),
  ]);
  return (
    <AcademyPageShell
      eyebrow="ACADEMY CITY · MEMBERSHIP"
      title="订阅"
      description="选择年度 VIP 或 SVIP，并在站内通过 USDT 钱包完成一次性付款。不会自动续费。"
      actions={<Link href={personalCenterPath(actor.id, profile)} className="inline-flex min-h-11 items-center rounded-control border border-academy-border bg-academy-surface px-4 text-sm font-semibold text-academy-text hover:border-academy-accent focus-visible:ring-2 focus-visible:ring-ring">返回个人中心</Link>}
    >
      <div className="grid max-w-[86rem] gap-10">
        <section aria-label="会员订阅与钱包付款" className="grid gap-5">
          <p className="max-w-[52rem] rounded-control border border-academy-border bg-academy-surface px-4 py-3 text-sm leading-6 text-academy-muted">升级到 SVIP 时，不按 VIP 剩余时长抵扣或折算；SVIP 从链上付款确认时开始独立计时，原 VIP 记录保持不变。</p>
          <MembershipWallet key={`wallet:${actor.id}`} actorId={actor.id} initial={wallet.value} initialPlans={commerce.value?.catalog.plans ?? []} initialError={wallet.error} />
        </section>
        <MentorAcademyCatalog catalog={mentors} plans={commerce.value?.catalog.plans} effective={wallet.value?.effective ?? commerce.value?.effective} />
        <section aria-label="我的会员历史与权益" className="grid gap-10 border-t border-academy-border pt-8">
          <MembershipCommerce readOnly key={`commerce:${actor.id}`} actorId={actor.id} initial={commerce.value} initialError={commerce.error} />
          <MembershipCenter key={actor.id} actorId={actor.id} initial={manual.value} initialError={manual.error} />
        </section>
      </div>
    </AcademyPageShell>
  );
}
