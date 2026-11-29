import type { Metadata } from "next";
import { AcademyPageShell } from "@/components/academy-page-shell";
import { MembershipPlansCatalog } from "@/components/membership-plans-catalog";
import { SubscriptionNavigation } from "@/components/subscription-navigation";
import { getCurrentUser } from "@/lib/auth/dal";
import { parseMembershipCatalog, type MembershipCatalog } from "@/lib/membership/commerce-types";
import { parseWalletCatalog, type WalletCatalog } from "@/lib/membership/wallet-types";
import { membershipError } from "@/lib/membership/types";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/member/server-repository";
import { personalCenterPath } from "@/lib/member/personal-center-path";

export const metadata: Metadata = { title: "VIP 会员方案", description: "了解 WaveKB 已发布 VIP 方案与一次性购买规则，在个人中心开通和管理会员。原有账号及公开内容保持不变。" };

export default async function MembershipPlansPage() {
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
    <AcademyPageShell eyebrow="ACADEMY MEMBERSHIP" title="会员方案" description="会员在个人中心开通，使用原有注册账号。公开内容继续免费阅读。">
      <SubscriptionNavigation current="plans" />
      <MembershipPlansCatalog catalog={catalog} error={error} walletCatalog={walletCatalog} walletError={walletError} signedIn={Boolean(user)} personalCenterHref={user ? personalCenterPath(user.id, profile) : undefined} />
    </AcademyPageShell>
  );
}
