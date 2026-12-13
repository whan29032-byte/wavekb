import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { authContinuationPath } from "@/lib/auth/return-path";
import { AcademyPageShell } from "./academy-page-shell";
import { AcademyNetworkBadges } from "./academy-payment-rail";
import { HomeGlyph } from "./home-glyph";
import styles from "./subscription-shell.module.css";

const sections = [
  { key: "plans", label: "会员方案", icon: "membership", href: "/subscribe" },
  { key: "mentors", label: "导师辅导", icon: "mentor", href: "/subscribe?tab=mentors" },
  { key: "courses", label: "课程", icon: "course", href: "/subscribe?tab=courses" },
] as const;

const descriptions = {
  plans: "比较年度会员的 AI 次数和导师优惠。会员不含一对一辅导。",
  mentors: "选择导师，查看可选方案、服务周期和每周提问次数。辅导单独付费。",
  courses: "按课程选择授课导师，查看服务周期、每周提问次数和报价。",
};

export function SubscriptionShell({ section, signedIn, actions, children }: {
  section: typeof sections[number]["key"];
  signedIn: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const plans = section === "plans";
  const courses = section === "courses";
  const orderLinks = [
    { label: "会员订单", href: "/membership?view=orders#membership-orders" },
    { label: courses ? "我的课程与辅导" : "我的辅导", href: "/tutoring" },
  ];
  return (
    <AcademyPageShell title="订阅" className={styles.shell}
      actions={<>
        <nav aria-label="我的订单" className="flex flex-wrap items-center gap-x-4">
          {orderLinks.map(({ href, label }) => (
            <Link key={href} href={signedIn ? href : authContinuationPath("/login", href)} className="academy-section-link min-h-11" prefetch={false}>
              {label} <ArrowUpRight aria-hidden size={16} />
            </Link>
          ))}
        </nav>
        {actions}
      </>}
      footerRail={plans ? <>
        <div className="flex flex-wrap items-center gap-3"><span>支付网络</span><AcademyNetworkBadges /></div>
        <p>仅支持 USDT · 一次性付款 · 不自动续费</p>
      </> : <>
        <p>{courses ? "进入导师详情查看报价和收款方式，由导师确认到账。" : "导师服务直接结算，到账后由导师确认"}</p>
        <AcademyNetworkBadges label={courses ? "支持的课程付款网络" : "导师收款网络"} />
      </>}
    >
      <nav className={styles.sections} aria-label="订阅内容">
        {sections.map((item) => (
          <Link key={item.key} href={item.href} prefetch={false} aria-current={section === item.key ? "page" : undefined}>
            <HomeGlyph kind={item.icon} size={21} />{item.label}
          </Link>
        ))}
      </nav>
      <p className={styles.description}>{descriptions[section]}</p>
      {children}
    </AcademyPageShell>
  );
}
