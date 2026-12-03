import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { Card, PageHeader } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";

export const metadata: Metadata = {
  title: "工具",
  description: "进入现有的知识、社区、交易复盘、排行榜、积分与研究工具。",
};

const TOOLS = [
  { id: "knowledge", href: "/knowledge", title: "知识库", description: "查阅波浪理论、规则依据和原书资料。", glyph: "library" },
  { id: "community", href: "/community/idea_sharing", title: "研究社区", description: "分享案例和复盘，与其他研究者交流。", glyph: "discussion" },
  { id: "workbench", href: "/workbench", title: "交易工作台", description: "管理私人交易记录与复盘。需登录并激活 UID。", glyph: "analysis" },
  { id: "leaderboard", href: "/leaderboard", title: "交易收益榜", description: "查看已公开的交易收益排名。", glyph: "leaderboard" },
  { id: "rewards", href: "/rewards", title: "积分商城", description: "查看积分活动、可兑换商品和兑换记录。", glyph: "rewards" },
  { id: "research", href: "/research", title: "机构研报", description: "浏览站内整理的机构报告与研究专题。", glyph: "report" },
] as const;

export default function ToolsPage() {
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:gap-10 md:px-6 md:py-16">
      <PageHeader
        title="工具"
        icon={<SiteGlyph kind="tools" className="text-primary" />}
        description="查阅资料、交流观点、记录交易与复盘。"
      />
      <Card asChild padding="none" className="overflow-hidden shadow-none">
        <nav aria-label="工具入口">
          <ul role="list" className="grid auto-rows-fr gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
            {TOOLS.map(({ id, href, title, description, glyph }) => (
              <li key={id} className="min-w-0">
                <Link
                  href={href}
                  data-analytics-event="tool_open"
                  tabIndex={0}
                  aria-labelledby={`tool-${id}`}
                  aria-describedby={`tool-description-${id}`}
                  className="group grid h-full min-h-24 grid-cols-[auto_minmax(0,1fr)] content-start items-start gap-2 bg-surface px-3 py-4 transition-colors hover:bg-surface-subtle focus-visible:-outline-offset-4! min-[420px]:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-3 sm:p-5"
                >
                  <SiteGlyph kind={glyph} size={22} className="mt-0.5 text-primary" />
                  <div className="grid gap-1">
                    <h2 id={`tool-${id}`} className="type-heading text-lg">{title}</h2>
                    <p id={`tool-description-${id}`} className="text-sm leading-6 text-muted-foreground">{description}</p>
                  </div>
                  <ArrowUpRight aria-hidden size={18} className="mt-1 hidden text-muted-foreground group-hover:text-primary group-focus-visible:text-primary min-[420px]:block" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Card>
    </main>
  );
}
