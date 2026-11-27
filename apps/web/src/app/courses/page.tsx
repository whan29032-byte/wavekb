import type { Metadata } from "next";
import Link from "next/link";
import { Button, Card } from "@wavekb/ui";
import { AcademyPageShell } from "@/components/academy-page-shell";

export const metadata: Metadata = {
  title: "课程",
  description: "学园都市课程目录。课程仅在导师真实发布并上架后显示。",
};

export default function CoursesPage() {
  return (
    <AcademyPageShell
      eyebrow="ACADEMY COURSES"
      title="课程"
      description="课程目录只展示导师真实发布并上架的课程与价格。"
      footerRail={<p>课程内容、价格和导师信息以上架时的真实资料为准。</p>}
    >
      <Card className="academy-empty-state" radius="panel" padding="lg">
        <p className="academy-page-shell__eyebrow">CATALOG STATUS</p>
        <h2 className="text-2xl font-semibold">当前暂无可购买课程</h2>
        <p className="max-w-[58ch] text-sm leading-7 text-muted-foreground">
          导师发布并上架课程后，这里会显示真实课程内容、USDT 价格与所属导师。当前不会展示示例课程或虚构价格。
        </p>
        <Button asChild variant="secondary" className="w-fit">
          <Link href="/mentors">查看导师方案</Link>
        </Button>
      </Card>
    </AcademyPageShell>
  );
}
