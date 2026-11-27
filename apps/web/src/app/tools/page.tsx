import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@wavekb/ui";
import { AcademyPageShell } from "@/components/academy-page-shell";

export const metadata: Metadata = {
  title: "工具",
  description: "进入学园都市现有的知识、社区、交易复盘、排行榜、积分与研究工具。",
};

const TOOLS = [
  { href: "/knowledge", title: "知识库", description: "阅读波浪理论、规则、证据与原书资料。" },
  { href: "/community/idea_sharing", title: "研究社区", description: "发布观点、参与讨论并查看社区研究。" },
  { href: "/workbench", title: "交易工作台", description: "继续使用现有交易记录、复盘与分析流程。" },
  { href: "/leaderboard", title: "交易收益榜", description: "查看已经上线的公开收益排行。" },
  { href: "/rewards", title: "积分商城", description: "查看积分活动、商品和兑换记录。" },
  { href: "/research", title: "机构研报", description: "阅读站内整理的研究资料与专题。" },
] as const;

export default function ToolsPage() {
  return (
    <AcademyPageShell
      eyebrow="ACADEMY SERVICES"
      title="工具"
      description="这里汇集学园都市已经上线的产品入口。每个入口继续使用原有页面、数据与权限，不会复制或重建业务功能。"
      footerRail={<p>所有工具继续使用现有账户、数据和安全边界。</p>}
    >
      <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
        {TOOLS.map((tool) => (
          <Card key={tool.href} asChild variant="interactive" padding="none" className="academy-tool-card">
            <Link href={tool.href}>
              <span className="text-lg font-semibold">{tool.title}</span>
              <span className="text-sm leading-6 text-muted-foreground">{tool.description}</span>
              <span className="text-sm font-semibold text-primary">进入工具 <span aria-hidden>↗</span></span>
            </Link>
          </Card>
        ))}
      </div>
    </AcademyPageShell>
  );
}
