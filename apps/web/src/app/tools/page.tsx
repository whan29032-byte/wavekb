import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BookOpenText, ChartBar, ChartLineUp, ChatsCircle, Gift, LockSimple, Newspaper } from "@phosphor-icons/react/dist/ssr";
import { Card } from "@wavekb/ui";
import { AcademyPageShell } from "@/components/academy-page-shell";

export const metadata: Metadata = {
  title: "工具",
  description: "进入现有的知识、社区、交易复盘、排行榜、积分与研究工具。",
};

const TOOLS = [
  { id: "knowledge", href: "/knowledge", title: "知识库", description: "查阅波浪理论、规则依据和原书资料。", icon: BookOpenText },
  { id: "community", href: "/community/idea_sharing", title: "研究社区", description: "分享案例和复盘，与其他研究者交流。", icon: ChatsCircle },
  { id: "workbench", href: "/workbench", title: "交易工作台", description: "记录交易、整理复盘并保存分析。", icon: ChartLineUp },
  { id: "leaderboard", href: "/leaderboard", title: "交易收益榜", description: "查看已公开的交易收益排名。", icon: ChartBar },
  { id: "rewards", href: "/rewards", title: "积分商城", description: "查看积分活动、可兑换商品和兑换记录。", icon: Gift },
  { id: "research", href: "/research", title: "机构研报", description: "浏览站内整理的机构报告与研究专题。", icon: Newspaper },
] as const;

export default function ToolsPage() {
  return (
    <AcademyPageShell
      eyebrow="ACADEMY SERVICES"
      title="工具"
      description="从查资料到做复盘，常用入口都在这里。"
      footerRail={<p className="inline-flex items-center gap-2"><LockSimple aria-hidden size={16} />部分工具需要登录后使用。</p>}
    >
      <nav aria-label="工具入口" className="max-w-5xl">
        <ul role="list" className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map(({ id, href, title, description, icon: Icon }) => (
            <li key={id} className="min-w-0">
              <Card asChild variant="interactive" padding="md" className="group flex h-full flex-col gap-4 hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <Link href={href} aria-labelledby={`tool-${id}`} aria-describedby={`tool-description-${id}`}>
                  <span className="flex items-center justify-between gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-control border border-border bg-primary-selected text-primary">
                      <Icon aria-hidden size={23} weight="duotone" />
                    </span>
                    <ArrowUpRight aria-hidden size={18} className="shrink-0 text-muted-foreground group-hover:text-primary group-focus-visible:text-primary" />
                  </span>
                  <div className="grid gap-1.5">
                    <h2 id={`tool-${id}`} className="text-lg font-semibold">{title}</h2>
                    <p id={`tool-description-${id}`} className="text-sm leading-6 text-muted-foreground">{description}</p>
                  </div>
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      </nav>
    </AcademyPageShell>
  );
}
