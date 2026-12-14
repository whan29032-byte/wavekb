"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { useMediaQuery } from "./use-media-query";
import { usePathname } from "next/navigation";
import { CaretDown, Certificate, ChartBar, ChartLineUp, Coins, Cpu, GraduationCap, ListMagnifyingGlass, Pulse, ShieldCheck, Storefront, Users } from "@phosphor-icons/react";

const items = [
  { href: "/admin/analytics", label: "运营分析", copy: "流量、互动与转化", icon: ChartBar },
  { href: "/admin/users", label: "用户管理", copy: "账户、UID、权限与积分", icon: Users },
  { href: "/admin/memberships", label: "会员管理", copy: "方案、有效期与授予审计", icon: Certificate },
  { href: "/admin/rewards", label: "积分商城", copy: "商品、权益与兑换", icon: Coins },
  { href: "/admin/engagement", label: "互动与展示", copy: "浏览、点赞与权重加成", icon: Pulse },
  { href: "/admin/directory", label: "首页推荐", copy: "X 与 Discord 目录", icon: Storefront },
  { href: "/admin/mentors", label: "导师与订单", copy: "方案、收款与权益", icon: GraduationCap },
  { href: "/admin/courses", label: "课程管理", copy: "课程、封面与授课导师", icon: GraduationCap },
  { href: "/admin/trading", label: "交易排行", copy: "连接、同步与异常治理", icon: ChartLineUp },
  { href: "/admin/ai", label: "AI 治理", copy: "网关、费用与备用接口", icon: Cpu },
  { href: "/admin/audit", label: "操作日志", copy: "治理审计记录", icon: ListMagnifyingGlass },
] as const;

export function AdminNavigation({ actorName }: { actorName: string }) {
  const pathname = usePathname();
  return <AdminMenu key={pathname} pathname={pathname} actorName={actorName} />;
}

function AdminMenu({ pathname, actorName }: { pathname: string | null; actorName: string }) {
  const compact = useMediaQuery("(width < 64rem)");
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const selected = items.find(({ href }) => pathname === href || pathname?.startsWith(`${href}/`));
  return (
    <aside className="academy-admin-shell__rail grid min-w-0 content-start gap-2 border-b border-border bg-surface px-4 py-2 lg:border-r lg:border-b-0 lg:p-5">
      <Link href="/admin/users" className="flex min-h-11 min-w-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-primary-selected text-primary">
          <ShieldCheck aria-hidden size={19} weight="duotone" />
        </span>
        <span className="min-w-0">
          <strong className="block text-sm font-semibold">当前管理员</strong>
          <span className="block text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{actorName}</span>
        </span>
      </Link>
      <button
        type="button" ref={toggle} aria-controls={menuId} aria-expanded={expanded}
        className="academy-admin-shell__toggle flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-control border border-border-strong bg-background px-3 py-2 text-sm font-semibold lg:hidden"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="min-w-0 text-start [overflow-wrap:anywhere]">{selected?.label ?? "后台导航"}</span>
        <span className="inline-flex items-center gap-1 text-primary">切换栏目<CaretDown aria-hidden size={16} /></span>
      </button>
      <nav
        id={menuId} aria-label="后台导航"
        className={`academy-admin-shell__nav ${compact && !expanded ? "hidden" : "grid"} gap-1`}
        onKeyDown={(event) => {
          if (compact && expanded && event.key === "Escape") {
            event.preventDefault();
            setExpanded(false);
            toggle.current?.focus();
          }
        }}
      >
        {items.map(({ href, label, copy, icon: Icon }) => {
          const active = selected?.href === href;
          return (
            <Link
              key={href}
              href={href}
              prefetch={href === "/admin/analytics" ? false : undefined}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 min-w-0 items-start gap-2 rounded-control border px-3 py-2 text-sm transition-colors ${active ? "border-primary/20 bg-primary-selected" : "border-transparent hover:border-border hover:bg-surface-subtle"}`}
            >
              <Icon aria-hidden size={18} className="mt-0.5 shrink-0 text-primary" />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <strong className="block font-semibold">{label}</strong>
                <span className="hidden text-xs leading-relaxed text-muted-foreground lg:block">{copy}</span>
              </span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
