import type { Metadata } from "next";
import { PageHeader } from "@wavekb/ui";
import { requireAdminActor } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";
import { loadCourseAdminStore } from "@/lib/mentor/admin-course-repository";
import { AdminCourseCatalog } from "@/components/admin-course-catalog";

export const metadata: Metadata = {title:"课程管理"};
export default async function AdminCoursesPage() {
  const actor = await requireAdminActor("/admin/courses");
  if (!actor) return null;
  const initial = await loadCourseAdminStore(await createClient());
  return <main className="grid min-w-0 gap-6 p-4 md:p-6 lg:p-8">
    <PageHeader eyebrow="课程目录" title="课程管理" description="编辑学员看到的课程内容，并安排各位导师的授课方案。价格与收款方式仍由导师方案管理。"/>
    <AdminCourseCatalog actorId={actor.id} initial={initial}/>
  </main>;
}
