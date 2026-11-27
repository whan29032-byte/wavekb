import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Page from "./page";

const mocks = vi.hoisted(() => ({ actor: vi.fn(), rpc: vi.fn(), profile: vi.fn(), commerce: vi.fn(), wallet: vi.fn(), mentors: vi.fn() }));
vi.mock("@/lib/mentor/server-repository", () => ({ listMentorCatalog: mocks.mentors }));
vi.mock("@/lib/auth/dal", () => ({ requireActiveMember: mocks.actor }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/member/server-repository", () => ({ getMyProfile: mocks.profile }));
vi.mock("@/components/membership-commerce", () => ({ MembershipCommerce: (props: unknown) => { mocks.commerce(props); return <div>购买组件</div>; } }));
vi.mock("@/components/membership-wallet", () => ({ MembershipWallet: (props: unknown) => { mocks.wallet(props); return <div>钱包支付组件</div>; } }));
vi.mock("@/components/membership-center", () => ({ MembershipCenter: () => <div>授权记录组件</div> }));
beforeEach(() => { vi.resetAllMocks(); mocks.actor.mockResolvedValue({ id: "owner" }); mocks.profile.mockResolvedValue(null); mocks.mentors.mockResolvedValue([]); mocks.rpc.mockResolvedValue({ data: null, error: new Error("schema cache") }); });
afterEach(cleanup);

it("places real mentor links after the subscription payment controls and before history", async () => {
  mocks.mentors.mockResolvedValue([{ mentor_id: "actual", display_name: "实际导师", specialties: [], offers: [] }]);
  render(await Page());
  const mentor = screen.getByRole("link", { name: /实际导师/ });
  expect(mentor.getAttribute("href")).toBe("/mentors/actual");
  expect(screen.getByText("钱包支付组件").compareDocumentPosition(mentor) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(mentor.compareDocumentPosition(screen.getByText("购买组件")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("keeps wallet and membership history usable when reading mentors fails", async () => {
  mocks.mentors.mockRejectedValue(new Error("private upstream error"));
  render(await Page());
  expect(screen.getByText("钱包支付组件")).toBeDefined();
  expect(screen.getByText("授权记录组件")).toBeDefined();
  expect(screen.getByText(/暂时无法读取导师目录/)).toBeDefined();
  expect(screen.queryByText(/private upstream error/)).toBeNull();
});

it("keeps the VIP route private and returns only to the current owner's verified center", async () => {
  mocks.profile.mockResolvedValue({ id: "owner", public_uid: 12345 }); render(await Page());
  expect(mocks.actor).toHaveBeenCalledWith("/membership"); expect(mocks.profile).toHaveBeenCalledWith("owner");
  expect(screen.getByRole("link", { name: "返回个人中心" }).getAttribute("href")).toBe("/member/12345");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("订阅");
  expect(mocks.commerce).toHaveBeenCalledWith(expect.objectContaining({readOnly:true,actorId:"owner"}));
  expect(mocks.wallet).toHaveBeenCalledWith(expect.objectContaining({actorId:"owner",initial:null}));
});

it("uses the Academy subscription shell and discloses that upgrades are not prorated", async () => {
  mocks.profile.mockResolvedValue(null);
  render(await Page());
  expect(screen.getByRole("heading", { level: 1, name: "订阅" })).toBeDefined();
  expect(screen.getByText(/升级到 SVIP 时，不按 VIP 剩余时长抵扣/)).toBeDefined();
  expect(screen.getByText("钱包支付组件").closest(".academy-page-shell")).not.toBeNull();
  expect(screen.getByText("钱包支付组件").compareDocumentPosition(screen.getByText("购买组件")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByText("购买组件").compareDocumentPosition(screen.getByText("授权记录组件")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it.each(["unavailable", "foreign"])("uses the private profile fallback if identity is %s", async (condition) => {
  if (condition === "unavailable") mocks.profile.mockRejectedValue(new Error("offline"));
  else mocks.profile.mockResolvedValue({ id: "other", public_uid: 54321 });
  render(await Page()); expect(screen.getByRole("link", { name: "返回个人中心" }).getAttribute("href")).toBe("/member/profile");
});
