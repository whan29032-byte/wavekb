"use client";

import { useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { Badge, Button, Card, Field, FieldHelp, FieldMessage, Input, Label, Select, Textarea } from "@wavekb/ui";
import { publicSupabaseConfig } from "@/lib/env";
import { getCourseAdminActions } from "@/lib/mentor/admin-course-client";
import { COURSE_COVER_FALLBACK } from "@/lib/mentor/course-images";
import type { CourseAdminStore, CourseBinding, CourseDraft, ManagedCourse } from "@/lib/mentor/admin-course-repository";

type Actions = Awaited<ReturnType<typeof getCourseAdminActions>>;
type Run = (action:(api:Actions)=>Promise<string>)=>Promise<void>;
const initialDraft = {title:"",description:"",sort_order:100,published:false};
const byCourse = (a:ManagedCourse,b:ManagedCourse) => a.sort_order-b.sort_order || a.id.localeCompare(b.id);
const byBinding = (a:CourseBinding,b:CourseBinding) => a.sort_order-b.sort_order || a.offer_id.localeCompare(b.offer_id);
const sortProps = {type:"number",min:-2147483648,max:2147483647,step:1,required:true,className:"max-w-40"};

function CourseDetails({course,onSave}:{course?:ManagedCourse;onSave:(d:CourseDraft)=>void}) {
  const current = course ?? initialDraft;
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    onSave({title:String(data.get("title")),description:String(data.get("description")),sort_order:Number(data.get("sort")),published:data.has("published")});
  }
  return <form onSubmit={submit} className="grid min-w-0 gap-4">
    <Field><Label htmlFor="ac-title">课程标题</Label><Input id="ac-title" name="title" maxLength={160} required defaultValue={current.title}/></Field>
    <Field><Label htmlFor="ac-description">课程介绍</Label><Textarea id="ac-description" name="description" maxLength={12000} defaultValue={current.description}/></Field>
    <Field><Label htmlFor="ac-sort">课程排序</Label><Input id="ac-sort" name="sort" {...sortProps} defaultValue={current.sort_order}/><FieldHelp>数字小的课程排在前面。</FieldHelp></Field>
    {course && <Label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="published" defaultChecked={course.published}/>在课程目录上架</Label>}
    <Button className="justify-self-start" type="submit">{course ? "保存课程" : "创建草稿"}</Button>
  </form>;
}

function CourseCover({course,save}:{course:ManagedCourse;save:(f:File|null)=>void}) {
  const [file,setFile] = useState<File|null>(null);
  const [failed,setFailed] = useState(false);
  let src = COURSE_COVER_FALLBACK;
  if (course.image_url && !failed) {
    try { src = new URL(publicSupabaseConfig().url).origin + course.image_url; } catch { /* Unconfigured previews use the default. */ }
  }
  return <section aria-labelledby="ac-cover-heading" className="grid min-w-0 gap-3">
    <h2 id="ac-cover-heading" className="text-lg font-semibold">课程封面</h2>
    <Image unoptimized src={src} width={320} height={180} alt="当前课程封面" onError={()=>setFailed(true)} className="aspect-video w-full max-w-xs rounded-card object-cover"/>
    <Field><Label htmlFor="ac-cover">选择新封面</Label><Input id="ac-cover" className="min-w-0" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/>
      <FieldHelp>支持 JPEG、PNG、WebP，最大 5 MiB。没有自定义封面时使用默认图片。</FieldHelp></Field>
    <div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={!file} onClick={()=>file && save(file)}>上传并更换封面</Button>
      {course.image_url && <Button variant="outline" onClick={()=>save(null)}>恢复默认封面</Button>}</div>
  </section>;
}

function BindingRow({binding,label,onSave,onRemove}:{binding:CourseBinding;label:string;onSave:(order:number,enabled:boolean)=>void;onRemove:()=>void}) {
  const [confirm,setConfirm]=useState(false);
  return <li className="grid min-w-0 gap-2 border-t border-border py-4">
    <p className="break-words font-semibold">{label}</p>
    <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{
      e.preventDefault(); const data=new FormData(e.currentTarget); onSave(Number(data.get("sort")),data.has("enabled"));
    }}>
      <Field><Label htmlFor={"order-"+binding.offer_id}>导师排序</Label><Input {...sortProps} id={"order-"+binding.offer_id} name="sort" defaultValue={binding.sort_order}/></Field>
      <Label className="flex min-h-11 items-center gap-2"><input name="enabled" type="checkbox" defaultChecked={binding.enabled}/>启用绑定</Label>
      <Button type="submit" variant="secondary">保存绑定</Button><Button type="button" variant="outline" onClick={()=>setConfirm(true)}>移除绑定</Button>
    </form>
    {confirm && <div className="grid gap-2 rounded-card bg-warning-surface p-3"><p>移除后，符合条件的方案将恢复为独立课程。仅需暂时隐藏导师时，请取消启用并保存。</p><div className="flex flex-wrap gap-2">
      <Button variant="danger" onClick={onRemove}>确认恢复独立展示</Button><Button variant="secondary" onClick={()=>setConfirm(false)}>取消</Button>
    </div></div>}
  </li>;
}

function CourseInstructors({course,store,run,put,remove}:{course:ManagedCourse;store:CourseAdminStore;run:Run;put:(b:CourseBinding)=>void;remove:(id:string)=>void}) {
  const [picked,setPicked] = useState("");
  const own = store.bindings.filter(b=>b.course_id===course.id).sort(byBinding);
  const mentors = new Map(store.mentors.map(m=>[m.id,m]));
  const offers = new Map(store.offers.map(o=>[o.id,o]));
  const reserved = new Set(store.bindings.map(b=>b.offer_id));
  const enabled = new Set(own.filter(b=>b.enabled).map(b=>b.mentor_id));
  const options = store.offers.filter(o=>!reserved.has(o.id) && !enabled.has(o.mentor_id));
  function label(offerId:string) {
    const o=offers.get(offerId);
    if (!o) return "方案 "+offerId;
    const m=mentors.get(o.mentor_id);
    return (m?.display_name??"未知导师")+" ／ "+o.name+" ／ "+(o.price_cents / 100).toFixed(2)+" "+o.currency+(m?.active && o.active ? "" : "（已下架）");
  }
  return <section aria-labelledby="ac-bindings-heading" className="grid min-w-0 gap-3">
    <h2 id="ac-bindings-heading" className="text-lg font-semibold">授课导师与方案</h2>
    <p className="text-sm text-muted-foreground">每位导师最多启用一个方案。停用绑定或下架课程不会恢复方案的独立展示。</p>
    {!own.length ? <p>尚未绑定导师方案。</p> : <ul>{own.map(b=><BindingRow key={b.offer_id} binding={b} label={label(b.offer_id)} onSave={(n,on)=>void run(async a=>{put(await a.updateBinding(b,n,on));return "绑定设置已保存。";})} onRemove={()=>void run(async a=>{await a.removeBinding(b);remove(b.offer_id);return "已移除绑定。符合条件的方案将独立展示。";})}/>)}</ul>}
    <form className="grid min-w-0 gap-3" onSubmit={e=>{
      e.preventDefault(); const o=options.find(x=>x.id===picked); if(!o)return;
      const n=Number(new FormData(e.currentTarget).get("sort"));
      void run(async a=>{put(await a.bind(course.id,o.mentor_id,o.id,n));setPicked("");return "已绑定导师方案。";});
    }}>
      <Field><Label htmlFor="ac-offer">可绑定方案</Label><Select id="ac-offer" required value={picked} onChange={e=>setPicked(e.target.value)}>
        <option value="">选择导师和方案</option>{options.map(o=><option key={o.id} value={o.id}>{label(o.id)}</option>)}</Select>
        {!options.length && <FieldHelp>没有可添加的方案。请先创建导师方案，或检查现有绑定。</FieldHelp>}</Field>
      <Field><Label htmlFor="ac-bind-order">新绑定排序</Label><Input {...sortProps} name="sort" id="ac-bind-order" defaultValue={100}/></Field>
      <Button type="submit" variant="secondary" className="justify-self-start" disabled={!picked}>绑定方案</Button>
    </form>
  </section>;
}

export function AdminCourseCatalog({actorId,initial}:{actorId:string;initial:CourseAdminStore}) {
  const [store,setStore]=useState(initial);
  const [selected,setSelected]=useState(()=>[...initial.courses].sort(byCourse)[0]?.id??"");
  const [pending,setPending]=useState(false);
  const busy=useRef(false);
  const [status,setStatus]=useState(""), [error,setError]=useState("");
  const course=store.courses.find(c=>c.id===selected);
  function putCourse(c:ManagedCourse) {setStore(s=>({...s,courses:[...s.courses.filter(i=>i.id!==c.id),c]}));}
  function putBinding(b:CourseBinding) {setStore(s=>({...s,bindings:[...s.bindings.filter(i=>i.offer_id!==b.offer_id),b]}));}
  const run:Run=async task=>{
    if(busy.current) return;
    busy.current=true; setPending(true); setError(""); setStatus("");
    try {setStatus(await task(await getCourseAdminActions(actorId)));}
    catch(e) {setError(e instanceof Error && /^[\u3400-\u9fff]/.test(e.message) ? e.message : "未能确认变更，请刷新并核对课程后重试。");}
    finally {busy.current=false;setPending(false);}
  };
  return <div className="grid min-w-0 gap-3">
    <p role="status" className="text-sm">{pending ? "正在保存，请稍候…" : status}</p>
    {error && <FieldMessage role="alert">{error}</FieldMessage>}
    <fieldset disabled={pending} className="grid min-w-0 gap-4">
      <Field><Label htmlFor="ac-course">选择课程</Label><Select id="ac-course" value={selected} onChange={e=>{setSelected(e.target.value);setError("");setStatus("");}}>
        <option value="">新建课程</option>{[...store.courses].sort(byCourse).map(c=><option key={c.id} value={c.id}>{c.title}（{c.published?"已上架":"未上架"}）</option>)}</Select>
        {!store.courses.length && <FieldHelp>尚未创建课程。先保存草稿，再上传封面并选择授课导师。</FieldHelp>}</Field>
      <Card className="grid min-w-0 gap-4"><div className="flex flex-wrap items-center gap-3"><h2 className="text-lg font-semibold">{course?"课程资料":"新建课程"}</h2>
        {course && <Badge variant={course.published?"success":"neutral"}>{course.published?"已上架":"未上架"}</Badge>}</div>
        <CourseDetails key={selected} course={course} onSave={d=>void run(async a=>{
          const c=course ? await a.edit(course,d) : await a.create(d); putCourse(c);setSelected(c.id);return course ? "课程资料和上架状态已保存。" : "草稿已创建，可以添加封面和导师。";
        })}/></Card>
      {course && <><Card className="min-w-0"><CourseCover key={course.id+course.image_url} course={course} save={file=>void run(async a=>{const r=await a.cover(course,file);putCourse(r.course);return r.message;})}/></Card>
        <Card className="min-w-0"><CourseInstructors key={course.id} course={course} store={store} run={run} put={putBinding} remove={id=>setStore(s=>({...s,bindings:s.bindings.filter(b=>b.offer_id!==id)}))}/></Card></>}
    </fieldset>
  </div>;
}
