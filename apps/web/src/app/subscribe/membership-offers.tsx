import { MembershipPlansView } from "@/components/membership-plans-view";
import { getCurrentUser } from "@/lib/auth/dal";
import { parseMembershipCatalog, type MembershipCatalog } from "@/lib/membership/commerce-types";
import { parseWalletCatalog, type WalletCatalog } from "@/lib/membership/wallet-types";
import { publicMembershipCatalogError } from "@/lib/membership/types";
import { createClient } from "@/lib/supabase/server";

export default async function MembershipOffers() {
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
    else error = publicMembershipCatalogError(catalogResult.reason);
    if (walletResult.status === "fulfilled") walletCatalog = walletResult.value;
    else walletError = "钱包付款状态待核实。请稍后重新打开本页，或前往个人中心核对。";
  } catch (failure) {
    error = publicMembershipCatalogError(failure);
    walletError = "钱包付款状态待核实。请稍后重新打开本页，或前往个人中心核对。";
  }
  const user = await getCurrentUser();
  return <MembershipPlansView catalog={catalog} error={error} walletCatalog={walletCatalog} walletError={walletError}
    signedIn={Boolean(user)} />;
}
