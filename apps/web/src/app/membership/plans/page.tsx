import type { Metadata } from "next";
import { MembershipPlansCatalog } from "@/components/membership-plans-catalog";
import { getCurrentUser } from "@/lib/auth/dal";
import { parseMembershipCatalog, type MembershipCatalog } from "@/lib/membership/commerce-types";
import { parseWalletCatalog, type WalletCatalog } from "@/lib/membership/wallet-types";
import { membershipError } from "@/lib/membership/types";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/member/server-repository";
import { personalCenterPath } from "@/lib/member/personal-center-path";
import { AcademyPageShell } from "@/components/academy-page-shell";
import { MentorAcademyCatalog } from "@/components/mentor-academy-catalog";
import { listMentorCatalog } from "@/lib/mentor/server-repository";

export const metadata: Metadata = { title: "订阅", description: "了解学园都市已发布的年度 VIP 与 SVIP 方案，在站内开通和管理会员。" };

export default async function MembershipPlansPage() {
  const mentors = listMentorCatalog().catch(() => null);
  let catalog: MembershipCatalog | null = null; let error = "";
  let walletCatalog: WalletCatalog | null = null; let walletError = "";
  try {
    const client = await createClient();
    const [catalogResult, walletResult] = await Promise.allSettled([
      (async () => {
        const result = await client.rpc("list_membership_catalog");
        if (result.error) throw result.error;
        return parseMembershipCatalog(result.data);
      })(),
      (async () => {
        const result = await client.rpc("list_membership_wallet_routes");
        if (result.error) throw result.error;
        return parseWalletCatalog(result.data);
      })(),
    ]);
    if (catalogResult.status === "fulfilled") catalog = catalogResult.value;
    else error = membershipError(catalogResult.reason);
    if (walletResult.status === "fulfilled") walletCatalog = walletResult.value;
    else walletError = "钱包付款状态待核实。请稍后重新打开本页，或前往个人中心核对。";
  } catch (failure) {
    error = membershipError(failure);
    walletError = "钱包付款状态待核实。请稍后重新打开本页，或前往个人中心核对。";
  }
  const user = await getCurrentUser();
  const profile = user ? await getMyProfile(user.id).catch(() => null) : null;
  return (
    <AcademyPageShell
      eyebrow="ACADEMY CITY · MEMBERSHIP"
      title="订阅"
      description="年度 VIP 与 SVIP 均为一次性 USDT 付款，不自动续费；公开内容继续免费阅读。"
    >
      <div className="grid max-w-[60rem] gap-5">
        <p className="rounded-control border border-academy-border bg-academy-surface px-4 py-3 text-sm leading-6 text-academy-muted">升级到 SVIP 时，不按 VIP 剩余时长抵扣或折算；SVIP 从链上付款确认时开始独立计时，原 VIP 记录保持不变。</p>
        <MembershipPlansCatalog catalog={catalog} error={error} walletCatalog={walletCatalog} walletError={walletError} signedIn={Boolean(user)} personalCenterHref={user ? personalCenterPath(user.id, profile) : undefined} />
        <MentorAcademyCatalog catalog={await mentors} plans={catalog?.plans} />
      </div>
    </AcademyPageShell>
  );
}
