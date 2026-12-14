import Link from "next/link";
import { Button, Card } from "@wavekb/ui";
import { AcademyCatalogShell } from "@/components/academy-catalog-shell";
import { CourseCatalog } from "@/components/course-catalog";
import { getCurrentUser } from "@/lib/auth/dal";
import { buildCourseCatalog } from "@/lib/mentor/academy-courses";
import { listAcademyCourses } from "@/lib/mentor/academy-courses-server";
import { listMentorCatalog, mentorAvailability } from "@/lib/mentor/server-repository";

function EmptyCatalog() {
  return (
    <Card className="academy-empty-state" radius="panel" padding="lg">
      <h2 className="text-2xl font-semibold">当前暂无可购买课程</h2>
      <p className="max-w-[58ch] text-sm leading-7 text-muted-foreground">课程或独立导师方案上架后会显示在这里。</p>
      <Button asChild variant="secondary" className="w-fit"><Link href="/subscribe?tab=mentors">查看导师方案</Link></Button>
    </Card>
  );
}

function CatalogError() {
  return (
    <Card className="academy-empty-state" radius="panel" padding="lg" role="alert">
      <h2 className="text-2xl font-semibold">课程目录暂时无法读取</h2>
      <p className="max-w-[58ch] text-sm leading-7 text-muted-foreground">请稍后刷新页面，或先查看导师目录。</p>
      <Button asChild variant="secondary" className="w-fit"><Link href="/subscribe?tab=mentors">查看导师目录</Link></Button>
    </Card>
  );
}

export default async function CourseOffers() {
  const [courses, user] = await Promise.all([
    // Without the explicit exclusion list, serving the legacy catalog could re-list removed offers.
    Promise.all([listAcademyCourses(), listMentorCatalog()])
      .then(([grouped, legacy]) => buildCourseCatalog(grouped, legacy))
      .catch(() => null),
    getCurrentUser(),
  ]);
  const availability = courses?.length
    ? await mentorAvailability(courses.flatMap((course) => course.instructors.map((item) => item.mentor_id)))
    : {};
  return (
    <AcademyCatalogShell section="courses" signedIn={Boolean(user)}>
      {courses === null ? <CatalogError /> : courses.length ? <CourseCatalog courses={courses} availability={availability} /> : <EmptyCatalog />}
    </AcademyCatalogShell>
  );
}
