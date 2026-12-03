import type { Metadata } from "next";
import Link from "next/link";
import { Button, Card, PageHeader } from "@wavekb/ui";
import { SiteGlyph } from "@/components/home-glyph";
import { requireAdminActor } from "@/lib/admin/auth";
import { getSiteAnalytics, type AnalyticsOverview } from "@/lib/analytics/dashboard-server";
import { AnalyticsDashboard } from "./dashboard";

export const metadata: Metadata = { title: "运营分析" };
export const dynamic = "force-dynamic";

const ranges = [7, 30, 90] as const;

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string | string[] }> }) {
  const actor = await requireAdminActor("/admin/analytics");
  if (!actor) return null;

  const { days: selected } = await searchParams;
  const days = ranges.find((range) => String(range) === selected) ?? 30;
  let overview: AnalyticsOverview | undefined;
  try {
    overview = await getSiteAnalytics(days);
  } catch {
    // A failed read should never look like a day with zero traffic.
  }

  return (
    <main className="mx-auto grid w-full max-w-[90rem] min-w-0 gap-6 p-3 sm:p-6 lg:p-8" data-admin-analytics>
      <PageHeader
        title="运营分析"
        description="按天查看站内访问、内容互动和注册转化。日期使用 UTC，包含今天。"
        icon={<SiteGlyph kind="analysis" size={24} className="text-primary" />}
        actions={
          <nav aria-label="统计时间范围" className="flex flex-wrap gap-2">
            {ranges.map((range) => (
              <Button asChild key={range} variant={range === days ? "soft" : "ghost"}>
                <Link href={`/admin/analytics?days=${range}`} prefetch={false} aria-current={range === days ? "page" : undefined}>
                  近 {range} 天
                </Link>
              </Button>
            ))}
          </nav>
        }
      />
      {overview ? <AnalyticsDashboard overview={overview} /> : (
        <Card asChild className="grid justify-items-start gap-3" variant="subtle">
          <section aria-labelledby="analytics-error-title">
            <h2 id="analytics-error-title" className="text-lg font-semibold">暂时无法读取运营数据</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">请稍后重试。如果持续出现，请检查统计迁移和后台服务。</p>
            <Button asChild variant="secondary"><a href={`/admin/analytics?days=${days}`}>重新加载</a></Button>
          </section>
        </Card>
      )}
    </main>
  );
}
