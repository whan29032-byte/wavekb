import type { SupabaseClient } from "@supabase/supabase-js";

export type CourseDraft = {title:string; description:string; sort_order:number; published:boolean};
export type ManagedCourse = CourseDraft & {id:string; image_url:string|null; revision:number};
export type CourseBinding = {course_id:string; mentor_id:string; offer_id:string; sort_order:number; enabled:boolean};
export type CourseAdminStore = {
  courses: ManagedCourse[];
  bindings: CourseBinding[];
  mentors: {id:string; display_name:string; active:boolean}[];
  offers: {id:string; mentor_id:string; name:string; currency:string; price_cents:number; active:boolean}[];
};
export const courseFields = "id,title,description,sort_order,published,image_url,revision";
export const bindingFields = "course_id,mentor_id,offer_id,sort_order,enabled";

// Use the session client's RLS and explicit projections; no addresses or orders are needed.
export async function loadCourseAdminStore(client: SupabaseClient): Promise<CourseAdminStore> {
  async function read<T>(table: string, fields: string, order: string) {
    const rows: T[] = [];
    const page = 200;
    for (let start = 0; ; start += page) {
      const {data,error} = await client.from(table).select(fields).order(order).range(start,start+page-1);
      if (error || !data) throw new Error("course_admin_load_failed");
      rows.push(...data as unknown as T[]);
      if (data.length < page) return rows;
    }
  }
  const [courses, bindings, mentors, offers] = await Promise.all([
    read<ManagedCourse>("academy_courses",courseFields,"id"),
    read<CourseBinding>("academy_course_instructors",bindingFields,"offer_id"),
    read<CourseAdminStore["mentors"][number]>("mentor_profiles","id,display_name,active","id"),
    read<CourseAdminStore["offers"][number]>("mentor_offers","id,mentor_id,name,currency,price_cents,active","id"),
  ]);
  return {courses,bindings,mentors,offers};
}
