import type { Metadata } from "next";
import Link from "next/link";
import { Button, Card } from "@wavekb/ui";
import { AcademyCatalogShell } from "@/components/academy-catalog-shell";
import { CourseCatalog } from "@/components/course-catalog";
import { getCurrentUser } from "@/lib/auth/dal";
import { isPurchasableMentorOffer } from "@/lib/mentor/offer-eligibility";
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
  const hasCourses = catalog.some((mentor) => mentor.offers.some(isPurchasableMentorOffer));
  return failed ? <CatalogError /> : hasCourses ? <CourseCatalog catalog={catalog} /> : <EmptyCatalog />;
}

export default async function CoursesPage() {
  const [result, user] = await Promise.all([
    listMentorCatalog().then((catalog) => ({ catalog, failed: false }), () => ({ catalog: [], failed: true })),
    getCurrentUser(),
  ]);
  const { catalog, failed } = result;
  return (
    <AcademyCatalogShell section="courses" signedIn={Boolean(user)}>
      <CourseCatalogContent catalog={catalog} failed={failed} />
    </AcademyCatalogShell>
  );
}
