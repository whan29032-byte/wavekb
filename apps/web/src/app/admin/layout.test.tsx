import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import AdminLayout from "./layout";

const mocks=vi.hoisted(()=>({actor:vi.fn(),user:vi.fn()}));
vi.mock("@/lib/admin/auth",()=>({getAdminActor:mocks.actor}));
vi.mock("@/lib/auth/dal",()=>({getCurrentUser:mocks.user}));
vi.mock("next/navigation",()=>({usePathname:()=>"/admin/courses"}));
afterEach(()=>{cleanup();vi.clearAllMocks();});

it("mounts one admin navigation, appearance and return controls only for the verified actor", async()=>{
  mocks.actor.mockResolvedValue({id:"a",displayName:"管理员甲"});
  const view=render(await AdminLayout({children:<main>本页内容</main>}));
  expect(view.container.querySelector('[data-academy-admin-shell="authorized"]')).not.toBeNull();
  const navigation = screen.getByRole("navigation", { name: "后台导航" });
  expect(navigation.querySelector("a[aria-current=page]")?.getAttribute("href")).toBe("/admin/courses");
  expect(screen.getByRole("link", { name: "学园都市首页" }).getAttribute("href")).toBe("/");
  expect(screen.getByRole("button", { name: /切换栏目/ }).getAttribute("aria-controls")).toBe(navigation.id);
  expect(screen.getByRole("button",{name:"网站外观"})).toBeTruthy();
  expect(screen.getByRole("link",{name:"返回网站"}).getAttribute("href")).toBe("/");
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(mocks.user).not.toHaveBeenCalled();
});
it.each([true,false])("keeps public chrome and gates protected children for denied and guest states (signed in: %s)",async(signedIn)=>{
  mocks.actor.mockResolvedValue(null);mocks.user.mockResolvedValue(signedIn?{id:"member"}:null);
  const view=render(await AdminLayout({children:<main>登录跳转</main>}));
  expect(view.container.querySelector("[data-academy-admin-shell]")).toBeNull();
  expect(screen.queryByRole("navigation",{name:"后台导航"})).toBeNull();
  expect(screen.queryByRole("button",{name:"网站外观"})).toBeNull();
  expect(screen.getByRole("main").textContent).toContain(signedIn?"没有后台访问权限":"登录跳转");
});
