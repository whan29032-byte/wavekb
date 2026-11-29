import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { validateCourseCoverFile } from "./course-images";
import { bindingFields, courseFields, type CourseBinding, type CourseDraft, type ManagedCourse } from "./admin-course-repository";

export const academyCoverBucket = "academy-course-covers";
const prefix = "/storage/v1/object/public/"+academyCoverBucket+"/";
function requireRow<T>(result:{data:T|null;error:{code?:string}|null}):T {
  if (result.error?.code === "23505") throw new Error("该方案已被绑定，或这位导师已有启用的方案。请刷新后检查。");
  if (result.error || !result.data) throw new Error("未能确认变更。请刷新页面，检查权限及最新记录。");
  return result.data;
}
function ordering(n:number) {
  if (!Number.isInteger(n) || n < -2147483648 || n > 2147483647) throw new Error("排序必须为有效整数。");
  return n;
}
function details(d:CourseDraft):CourseDraft {
  if (!d.title.trim() || d.title.trim().length>160 || d.description.length>12000) throw new Error("请检查课程标题（1–160 字）和介绍（最多 12000 字）。");
  return {title:d.title.trim(),description:d.description,published:d.published,sort_order:ordering(d.sort_order)};
}
export function courseAdminActions(client:SupabaseClient) {
  const courses = () => client.from("academy_courses");
  const bindings = () => client.from("academy_course_instructors");
  const prior = (b:CourseBinding) => ({course_id:b.course_id,mentor_id:b.mentor_id,offer_id:b.offer_id,enabled:b.enabled,sort_order:b.sort_order});
  return {
    async create(d:CourseDraft):Promise<ManagedCourse> {
      return requireRow(await courses().insert({...details(d),published:false}).select(courseFields).single());
    },
    async edit(c:ManagedCourse,d:CourseDraft):Promise<ManagedCourse> {
      return requireRow(await courses().update(details(d)).match({id:c.id,revision:c.revision}).select(courseFields).single());
    },
    async bind(course_id:string,mentor_id:string,offer_id:string,sort_order:number):Promise<CourseBinding> {
      return requireRow(await bindings().insert({course_id,mentor_id,offer_id,sort_order:ordering(sort_order),enabled:true}).select(bindingFields).single());
    },
    async updateBinding(b:CourseBinding,sort_order:number,enabled:boolean):Promise<CourseBinding> {
      return requireRow(await bindings().update({sort_order:ordering(sort_order),enabled}).match(prior(b)).select(bindingFields).single());
    },
    async removeBinding(b:CourseBinding) {
      requireRow(await bindings().delete().match(prior(b)).select("offer_id").single());
    },
    async cover(c:ManagedCourse,file:File|null) {
      const bucket = client.storage.from(academyCoverBucket);
      let path: string|null=null;
      if (file) {
        validateCourseCoverFile(file);
        const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
        path = c.id+"/"+crypto.randomUUID()+"."+ext;
        const upload = await bucket.upload(path,file,{contentType:file.type,upsert:false});
        if (upload.error) throw new Error("图片上传失败，请检查网络并重新选择图片。");
      }
      const q = courses().update({image_url:path ? prefix+path : null}).eq("id",c.id).eq("revision",c.revision);
      const result = await (c.image_url ? q.eq("image_url",c.image_url) : q.is("image_url",null)).select(courseFields).maybeSingle();
      // Keep the uploaded object when the response is ambiguous; it might already be referenced.
      if ((result.error || !result.data) && path && result.status>0 && result.status<500) await bucket.remove([path]).catch(()=>undefined);
      const course:ManagedCourse = requireRow(result);
      const old = c.image_url?.startsWith(prefix+c.id+"/") ? c.image_url.slice(prefix.length) : null;
      const cleaned = old ? await bucket.remove([old]).then(r=>!r.error,()=>false) : true;
      return {course,message:cleaned ? "课程封面已更新。" : "封面已更新；旧图片未能清理。"};
    },
  };
}
export async function getCourseAdminActions(actorId:string) {
  const client=createClient();
  const auth=await client.auth.getUser();
  if (auth.error || auth.data.user?.id!==actorId) throw new Error("登录账号已变化，请刷新页面并重新登录。");
  return courseAdminActions(client);
}
