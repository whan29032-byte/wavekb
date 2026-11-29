import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { courseAdminActions } from "./admin-course-client";

const id="33333333-3333-4333-8333-333333333333";
const filename="66666666-6666-4666-8666-666666666666.webp";
const path=id+"/"+filename;
const prefix="/storage/v1/object/public/academy-course-covers/";
const initial={id,title:"结构课程",description:"",published:true,sort_order:10,image_url:prefix+id+"/old.webp",revision:1};
const file=new File(["test"],"original name.webp",{type:"image/webp"});
function transport(status:number) {
  const objects = new Set([id+"/old.webp"]);
  let saved = initial.image_url;
  const table = {update:({image_url}:{image_url:string})=>{
    const filters:Record<string,string|number>={};
    const q={
      eq:(k:string,v:string|number)=>{filters[k]=v;return q;}, select:()=>q,
      maybeSingle:async()=>{
        if(status===200 && filters.id===id && filters.image_url===saved && filters.revision===1){
          saved=image_url;
          return {data:{...initial,image_url,revision:2},status,error:null};
        }
        return {data:null,status,error:status===200?null:{code:"failed"}};
      },
    };
    return q;
  }};
  const client={from:(t:string)=>{if(t!=="academy_courses")throw Error("wrong table");return table;},storage:{from:(b:string)=>{
    if(b!=="academy-course-covers")throw Error("wrong bucket");
    return {upload:async(p:string)=>{objects.add(p);return {error:null};},remove:async(paths:string[])=>{paths.forEach(p=>objects.delete(p));return {error:null};}};
  }}};
  return {api:courseAdminActions(client as unknown as SupabaseClient),objects,saved:()=>saved};
}
describe("course-owned cover writes",()=>{
  afterEach(()=>vi.restoreAllMocks());
  it("uploads a unique course-scoped object and only cleans the prior object after the guarded change",async()=>{
    vi.spyOn(crypto,"randomUUID").mockReturnValue("66666666-6666-4666-8666-666666666666");
    const t=transport(200);
    const r=await t.api.cover(initial,file);
    expect(r.course.image_url).toBe(prefix+path);
    expect(t.saved()).toBe(prefix+path);
    expect([...t.objects]).toEqual([path]);
  });
  it.each([403,503])("preserves the old cover; a lost response never deletes a possibly referenced new image: %i",async(status)=>{
    vi.spyOn(crypto,"randomUUID").mockReturnValue("66666666-6666-4666-8666-666666666666");
    const t=transport(status);
    await expect(t.api.cover(initial,file)).rejects.toThrow(/刷新/);
    expect(t.saved()).toBe(initial.image_url);
    expect(t.objects.has(id+"/old.webp")).toBe(true);
    expect(t.objects.has(path)).toBe(status===503);
  });
  it("rejects unsupported images before any upload",async()=>{
    const t=transport(200);
    await expect(t.api.cover(initial,new File(["x"],"x.svg",{type:"image/svg+xml"}))).rejects.toThrow(/JPEG/);
    expect([...t.objects]).toEqual([id+"/old.webp"]);
  });
});

describe("concurrent course editors",()=>{
  function editors() {
    let row={...initial};
    const table={
      update:(changes:Partial<typeof initial>)=>({
        match:(expected:Partial<typeof initial>)=>({
          select:()=>({single:async()=>{
            if(!Object.entries(expected).every(([k,v])=>row[k as keyof typeof row]===v)) return {data:null,error:{code:"PGRST116"}};
            row={...row,...changes,revision:row.revision+1}; return {data:row,error:null};
          }}),
        }),
      }),
    };
    return {api:courseAdminActions({from:()=>table} as unknown as SupabaseClient),current:()=>row};
  }
  it.each(["title","description"] as const)("rejects a stale %s edit without clobbering the winner",async field=>{
    const {api,current}=editors();
    await api.edit(initial,{...initial,[field]:"先保存的文字"});
    await expect(api.edit(initial,{...initial,[field]:"过期的文字"})).rejects.toThrow(/刷新/);
    expect(current()[field]).toBe("先保存的文字");
  });
  it("does not overwrite unrelated content from a concurrent editor when changing publication",async()=>{
    const {api,current}=editors();
    await api.edit(initial,{...initial,description:"保留另一人的介绍"});
    await expect(api.edit(initial,{...initial,published:false})).rejects.toThrow(/刷新/);
    expect(current().description).toBe("保留另一人的介绍");
    expect(current().published).toBe(true);
  });
});
