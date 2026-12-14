import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import LoginPage from "./page";
import RegisterPage from "../register/page";
import ActivateUidPage from "../activate-uid/page";
vi.mock("@/components/login-form",()=>({LoginForm:()=>null}));
vi.mock("@/components/registration-form",()=>({RegistrationForm:()=>null}));
vi.mock("@/components/uid-activation-form",()=>({UidActivationForm:()=>null}));
const auth = vi.hoisted(() => ({
  user: { id: "user", email: "member@example.com", email_confirmed_at: "2026-12-03T00:00:00Z" } as {
    id: string;
    email?: string;
    email_confirmed_at?: string;
  },
}));
vi.mock("@/lib/auth/dal",()=>({requireCurrentUser:async()=>auth.user}));
vi.mock("@/lib/supabase/server",()=>({createClient:async()=>({from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null})})})})})}));
afterEach(cleanup);
it("shows the four provider choices and preserves the destination after a cancelled sign-in", async () => {
  const next = "/community/idea_sharing?page=2";
  render(await LoginPage({ searchParams: Promise.resolve({ next, social: "cancelled" }) }));
  const group = screen.getByRole("group", { name: "使用社交账号登录" });
  const buttons = Array.from(group.querySelectorAll("button"));
  expect(buttons.map((button) => [button.textContent, button.value])).toEqual([
    ["Google", "google"],
    ["Discord", "discord"],
    ["Telegram", "custom:telegram"],
    ["X", "x"],
  ]);
  const form = group.closest("form");
  expect(form?.getAttribute("action")).toBe("/api/auth/oauth/start");
  expect(form?.elements.namedItem("next")).toHaveProperty("value", next);
  expect(screen.getByRole("alert").textContent).toMatch("取消授权");
});

it.each(["/membership/plans?plan=vip&period=year","//attacker.example"])("preserves only a safe destination in the registration link (%s)",async(next)=>{
  render(await LoginPage({searchParams:Promise.resolve({next})}));
  const href=new URL(screen.getByRole("link",{name:"创建账号"}).getAttribute("href")!,"https://wavekb.invalid");
  expect(href.pathname).toBe("/register");expect(href.searchParams.get("next")).toBe(next.startsWith("//")?"/community/idea_sharing":next);
});

it("brands login, account creation and UID activation as Academy City", async () => {
  const searchParams = Promise.resolve({ next: "/membership?plan=svip#membership-checkout" });
  render(await LoginPage({searchParams}));
  expect(screen.getByRole("heading",{name:"登录学园都市"})).toBeDefined();
  render(await RegisterPage({searchParams}));
  expect(screen.getByRole("heading",{name:"加入学园都市"})).toBeDefined();
  render(await ActivateUidPage({searchParams}));
  expect(screen.getByText(/在学园都市的公开登录号码/)).toBeDefined();
});

it("requires email verification for an email-less social account before UID selection", async () => {
  const verifiedUser = auth.user;
  auth.user = { id: "telegram-user" };
  try {
    const next = "/tools";
    render(await ActivateUidPage({ searchParams: Promise.resolve({ next, email: "sent" }) }));
    expect(screen.getByRole("heading", { name: "验证邮箱" })).toBeDefined();
    const form = screen.getByLabelText("邮箱").closest("form");
    expect(form?.getAttribute("action")).toBe("/api/auth/oauth/verify-email");
    expect(form?.elements.namedItem("next")).toHaveProperty("value", next);
    expect(screen.getByRole("status").textContent).toMatch("验证邮件已发送");
  } finally {
    auth.user = verifiedUser;
  }
});

it("names only a known membership continuation without reflecting arbitrary next values", async () => {
  const page = (next: string) => LoginPage({ searchParams: Promise.resolve({ next }) });
  const first = render(await page("/membership?plan=svip#membership-checkout"));
  expect(screen.getByText(/继续确认 SVIP 年度方案/)).toBeDefined();
  first.unmount();
  render(await page("https://example.com/membership?plan=svip#membership-checkout"));
  expect(screen.queryByText(/继续确认/)).toBeNull();
});
