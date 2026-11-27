import type { Metadata } from "next";
import Link from "next/link";
import { Button, Card } from "@wavekb/ui";
import { AcademyPageShell } from "@/components/academy-page-shell";
import { CourseCatalog } from "@/components/course-catalog";
import { listMentorCatalog } from "@/lib/mentor/server-repository";

export const metadata: Metadata = {
  title: "课程",
  description: "学园都市课程目录。课程仅在导师真实发布并上架后显示。",
};

function EmptyCatalog() {
  return (
    <Card className="academy-empty-state" radius="panel" padding="lg">
      <h2 className="text-2xl font-semibold">当前暂无可购买课程</h2>
      <p className="max-w-[58ch] text-sm leading-7 text-muted-foreground">导师发布并上架课程后，课程会显示在这里。</p>
      <Button asChild variant="secondary" className="w-fit"><Link href="/mentors">查看导师方案</Link></Button>
    </Card>
  );
}

function CatalogError() {
  return (
    <Card className="academy-empty-state" radius="panel" padding="lg" role="alert">
      <h2 className="text-2xl font-semibold">课程目录暂时无法读取</h2>
      <p className="max-w-[58ch] text-sm leading-7 text-muted-foreground">请稍后刷新页面，或先查看导师目录。</p>
      <Button asChild variant="secondary" className="w-fit"><Link href="/mentors">查看导师目录</Link></Button>
    </Card>
  );
}

function CourseCatalogContent({ catalog, failed }: { catalog: Awaited<ReturnType<typeof listMentorCatalog>>; failed: boolean }) {
  const hasCourses = catalog.some((mentor) => mentor.offers.some((offer) => offer.active !== false));
  return failed ? <CatalogError /> : hasCourses ? <CourseCatalog catalog={catalog} /> : <EmptyCatalog />;
}

export default async function CoursesPage() {
  const result = await listMentorCatalog().then(
    (catalog) => ({ catalog, failed: false }),
    () => ({ catalog: [], failed: true }),
  );
  const { catalog, failed } = result;
  return (
    <AcademyPageShell
      eyebrow="ACADEMY COURSES"
      title="课程"
      description="课程封面、内容、价格和上架状态均来自导师当前发布的真实方案。"
      footerRail={<p>进入导师详情页查看报价和收款方式，付款后提交凭证供导师确认。</p>}
    >
      <CourseCatalogContent catalog={catalog} failed={failed} />
    </AcademyPageShell>
  );
}
