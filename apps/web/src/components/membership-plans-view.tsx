import type { ComponentProps } from "react";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { authContinuationPath } from "@/lib/auth/return-path";
import { AcademyPageShell } from "./academy-page-shell";
import { AcademyNetworkBadges } from "./academy-payment-rail";
import { MembershipPlansCatalog } from "./membership-plans-catalog";

export function MembershipPlansView(plans: ComponentProps<typeof MembershipPlansCatalog>) {
  const orders = "/membership?view=orders#membership-orders";
  return (
    <AcademyPageShell title="订阅"
      description={<Link href={plans.signedIn ? orders : authContinuationPath("/login", orders)} className="academy-section-link">我的订单 <ArrowUpRight aria-hidden size={17} /></Link>}
      footerRail={<>
        <div className="flex flex-wrap items-center gap-3"><span>支付网络</span><AcademyNetworkBadges /></div>
        <p>仅支持 USDT · 一次性付款 · 不自动续费</p>
      </>}
      followingContent={<p className="max-w-[48rem] text-sm leading-6 text-academy-muted">升级到 SVIP 时，不按 VIP 剩余时长抵扣或折算。SVIP 自链上确认起独立计时，原 VIP 记录保留。自带 Key 的 AI 使用不扣平台额度，导师优惠以结算报价为准。</p>}
    >
      <MembershipPlansCatalog {...plans} />
    </AcademyPageShell>
  );
}
