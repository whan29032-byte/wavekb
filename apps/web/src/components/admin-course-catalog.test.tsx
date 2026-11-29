import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminCourseCatalog } from "./admin-course-catalog";
import type { CourseAdminStore } from "@/lib/mentor/admin-course-repository";

const mutations = vi.hoisted(() => ({ bind: vi.fn(), updateBinding: vi.fn(), removeBinding: vi.fn(), create: vi.fn(), edit: vi.fn() }));
vi.mock("@/lib/mentor/admin-course-client", () => ({ getCourseAdminActions: async () => mutations }));
const course = { id:"c", title:"结构课", description:"介绍", published:true, sort_order:10, image_url:null, revision:1 };
const binding = { course_id:"c", mentor_id:"m", offer_id:"o", sort_order:20, enabled:true };
const store: CourseAdminStore = { courses:[course], bindings:[], mentors:[{id:"m",display_name:"林导师",active:true}], offers:[{id:"o",mentor_id:"m",name:"月度方案",active:true,currency:"USDT",price_cents:15000}] };

describe("管理员课程目录", () => {
  afterEach(cleanup);
  it("binds the selected offer and explicitly confirms its restoration to standalone display", async () => {
    mutations.bind.mockResolvedValue(binding);
    render(<AdminCourseCatalog actorId="admin" initial={store}/>);
    fireEvent.change(screen.getByLabelText("可绑定方案"), {target:{value:"o"}});
    fireEvent.click(screen.getByRole("button",{name:"绑定方案"}));
    await waitFor(()=>expect(mutations.bind).toHaveBeenCalledWith("c","m","o",100));
    fireEvent.click(await screen.findByRole("button",{name:"移除绑定"}));
    expect(mutations.removeBinding).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button",{name:"确认恢复独立展示"}));
    await waitFor(()=>expect(mutations.removeBinding).toHaveBeenCalledWith(binding));
    expect(await screen.findByText("尚未绑定导师方案。")).toBeTruthy();
  });
  it("keeps input and reports an actionable error when a write fails", async () => {
    mutations.create.mockRejectedValue(new Error("request failed"));
    render(<AdminCourseCatalog actorId="admin" initial={{...store,courses:[]}}/>);
    fireEvent.change(screen.getByLabelText("课程标题"), {target:{value:"新课程"}});
    fireEvent.click(screen.getByRole("button",{name:"创建草稿"}));
    expect((await screen.findByRole("alert")).textContent).toContain("刷新");
    expect((screen.getByLabelText("课程标题") as HTMLInputElement).value).toBe("新课程");
  });
  it("saves content and publication without dropping the current cover, and disables a binding without removing it",async()=>{
    const draft={title:"调整后的课程",description:"介绍",sort_order:10,published:false};
    mutations.edit.mockResolvedValue({...course,...draft});
    mutations.updateBinding.mockResolvedValue({...binding,sort_order:1,enabled:false});
    const extra={...store.offers[0],id:"extra"};
    render(<AdminCourseCatalog actorId="admin" initial={{...store,bindings:[binding],offers:[...store.offers,extra]}}/>);
    expect(screen.getByLabelText("可绑定方案").querySelector("option[value='extra']")).toBeNull();
    fireEvent.change(screen.getByLabelText("课程标题"),{target:{value:draft.title}});
    fireEvent.click(screen.getByLabelText("在课程目录上架"));
    fireEvent.click(screen.getByRole("button",{name:"保存课程"}));
    await waitFor(()=>expect(mutations.edit).toHaveBeenCalledWith(course,draft));
    fireEvent.change(screen.getByLabelText("导师排序"),{target:{value:"1"}});
    fireEvent.click(screen.getByLabelText("启用绑定"));
    fireEvent.click(screen.getByRole("button",{name:"保存绑定"}));
    await waitFor(()=>expect(mutations.updateBinding).toHaveBeenCalledWith(binding,1,false));
    await waitFor(()=>expect(screen.getByLabelText("可绑定方案").querySelector("option[value='extra']")).not.toBeNull());
  });
});
