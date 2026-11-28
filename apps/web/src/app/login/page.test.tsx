import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import LoginPage from "./page";
import RegisterPage from "../register/page";
import ActivateUidPage from "../activate-uid/page";
vi.mock("@/components/login-form",()=>({LoginForm:()=>null}));
vi.mock("@/components/registration-form",()=>({RegistrationForm:()=>null}));
vi.mock("@/components/uid-activation-form",()=>({UidActivationForm:()=>null}));
vi.mock("@/lib/auth/dal",()=>({requireCurrentUser:async()=>({id:"user"})}));
vi.mock("@/lib/supabase/server",()=>({createClient:async()=>({from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null})})})})})}));
afterEach(cleanup);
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
