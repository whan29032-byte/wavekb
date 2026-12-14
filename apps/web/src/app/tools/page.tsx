import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@wavekb/ui";
import styles from "./tools.module.css";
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
    <main className="academy-page">
      <PageHeader
        title="工具"
        description="查阅资料、交流观点、记录交易与复盘。"
        actions={<Link className="academy-section-link" href="/knowledge/ask">查波浪规则 <ArrowUpRight aria-hidden size={17} /></Link>}
      />
      <nav aria-label="工具入口">
        <ul role="list" className={styles.list}>
          {TOOLS.map(({ id, href, title, description, glyph }) => (
            <li key={id}>
              <Link
                href={href}
                data-analytics-event="tool_open"
                aria-labelledby={`tool-${id}`}
                aria-describedby={`tool-description-${id}`}
              >
                <SiteGlyph kind={glyph} size={26} className="text-primary" />
                <div>
                  <h2 id={`tool-${id}`}>{title}</h2>
                  <p id={`tool-description-${id}`}>{description}</p>
                </div>
                <ArrowUpRight aria-hidden size={18} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
