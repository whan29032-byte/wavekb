import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Page from "./page";

const mocks = vi.hoisted(() => ({ actor: vi.fn(), rpc: vi.fn(), profile: vi.fn(), commerce: vi.fn(), wallet: vi.fn(), mentors: vi.fn() }));
vi.mock("@/lib/mentor/server-repository", () => ({ listMentorCatalog: mocks.mentors }));
vi.mock("@/lib/auth/dal", () => ({ requireActiveMember: mocks.actor }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/member/server-repository", () => ({ getMyProfile: mocks.profile }));
vi.mock("@/components/membership-commerce", () => ({ MembershipCommerce: (props: unknown) => { mocks.commerce(props); return <div>购买组件</div>; } }));
vi.mock("@/components/membership-wallet", () => ({ MembershipWallet: (props: unknown) => { mocks.wallet(props); return <div id="membership-orders">钱包支付组件</div>; } }));
vi.mock("@/components/membership-center", () => ({ MembershipCenter: () => <div>授权记录组件</div> }));
beforeEach(() => { vi.resetAllMocks(); mocks.actor.mockResolvedValue({ id: "owner" }); mocks.profile.mockResolvedValue(null); mocks.mentors.mockResolvedValue([]); mocks.rpc.mockResolvedValue({ data: null, error: new Error("schema cache") }); });
afterEach(cleanup);

it("keeps the member subscription limited to checkout and history, without a mentor directory read", async () => {
  mocks.mentors.mockResolvedValue([{ mentor_id: "actual", display_name: "实际导师", specialties: [], offers: [] }]);
  render(await Page());
  expect(screen.queryByRole("heading", { name: "导师目录" })).toBeNull();
  expect(mocks.mentors).not.toHaveBeenCalled();
  expect(screen.getByText("钱包支付组件")).toBeDefined();
  expect(screen.getByText("授权记录组件")).toBeDefined();
});

it("keeps the VIP route private and returns only to the current owner's verified center", async () => {
  mocks.profile.mockResolvedValue({ id: "owner", public_uid: 12345 }); render(await Page());
  expect(mocks.actor).toHaveBeenCalledWith("/membership"); expect(mocks.profile).toHaveBeenCalledWith("owner");
  expect(screen.getByRole("link", { name: "返回个人中心" }).getAttribute("href")).toBe("/member/12345");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("订阅");
  expect(mocks.commerce).toHaveBeenCalledWith(expect.objectContaining({readOnly:true,actorId:"owner"}));
  expect(mocks.wallet).toHaveBeenCalledWith(expect.objectContaining({actorId:"owner",initial:null}));
});

it("uses the Academy subscription shell and places the legacy history after checkout", async () => {
  mocks.profile.mockResolvedValue(null);
  render(await Page());
  expect(screen.getByRole("heading", { level: 1, name: "订阅" })).toBeDefined();
  expect(screen.getByText("钱包支付组件").closest(".academy-page-shell")).not.toBeNull();
  expect(screen.getByText("钱包支付组件").compareDocumentPosition(screen.getByText("购买组件")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByText("购买组件").compareDocumentPosition(screen.getByText("授权记录组件")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("preserves a valid tier through authentication and links to real order history", async () => {
  render(await Page({ searchParams: Promise.resolve({ plan: "svip" }) }));
  expect(mocks.actor).toHaveBeenCalledWith("/membership?plan=svip#membership-checkout");
  expect(mocks.wallet).toHaveBeenCalledWith(expect.objectContaining({ initialPlanKey: "svip" }));
  const target = screen.getByRole("link", { name: "我的订单" }).getAttribute("href")!;
  expect(document.querySelector(target)?.textContent).toContain("钱包支付组件");
});

it("ignores unrecognized and duplicate plan requests", async () => {
  for (const plan of ["other", ["vip", "svip"]]) {
    render(await Page({ searchParams: Promise.resolve({ plan }) }));
    expect(mocks.actor).toHaveBeenLastCalledWith("/membership");
    expect(mocks.wallet).not.toHaveBeenLastCalledWith(expect.objectContaining({ initialPlanKey: plan }));
    cleanup();
  }
});

it.each(["unavailable", "foreign"])("uses the private profile fallback if identity is %s", async (condition) => {
  if (condition === "unavailable") mocks.profile.mockRejectedValue(new Error("offline"));
  else mocks.profile.mockResolvedValue({ id: "other", public_uid: 54321 });
  render(await Page()); expect(screen.getByRole("link", { name: "返回个人中心" }).getAttribute("href")).toBe("/member/profile");
});
