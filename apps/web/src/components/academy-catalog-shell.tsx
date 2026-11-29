import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { authContinuationPath } from "@/lib/auth/return-path";
import { AcademyPageShell } from "./academy-page-shell";
import { AcademyNetworkBadges } from "./academy-payment-rail";

export function AcademyCatalogShell({ section, signedIn = false, actions, children }: {
  section: "courses" | "mentors";
  signedIn?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const course = section === "courses";
  return (
    <AcademyPageShell title={course ? "课程" : "导师"}
      description={<><Link href={signedIn ? "/tutoring" : authContinuationPath("/login", "/tutoring")} className="academy-section-link">
        {course ? "我的课程与辅导" : "我的辅导"} <ArrowUpRight aria-hidden size={17} />
      </Link>{!course ? <span>选择导师，查看课程与一对一服务方案。</span> : null}</>}
      actions={actions}
      footerRail={<>
        <p>{course ? "进入导师详情查看报价和收款方式，由导师确认到账。" : "导师服务直接结算，到账后由导师确认"}</p>
        <AcademyNetworkBadges label={course ? "支持的课程付款网络" : "导师收款网络"} />
      </>}
    >
      {children}
    </AcademyPageShell>
  );
}
