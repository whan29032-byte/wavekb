import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Page from "./page";
import { membershipPreviewCatalog } from "@/components/membership-commerce.fixtures";
import { walletPreviewMine } from "@/components/membership-wallet.fixtures";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), user: vi.fn(), mentors: vi.fn() }));
vi.mock("@/lib/mentor/server-repository", () => ({ listMentorCatalog: mocks.mentors }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/auth/dal", () => ({ getCurrentUser: mocks.user }));
beforeEach(() => {
  vi.resetAllMocks(); mocks.user.mockResolvedValue(null); mocks.mentors.mockResolvedValue([]);
  mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "list_membership_catalog" ? membershipPreviewCatalog() : walletPreviewMine().catalog, error: null }));
}); afterEach(cleanup);
it("keeps the public subscription focused on plans without reading or showing a mentor directory", async () => {
  mocks.mentors.mockResolvedValue([{ mentor_id: "actual", display_name: "实际导师", specialties: [], offers: [] }]);
  render(await Page());
  expect(screen.queryByRole("heading", { name: "导师目录" })).toBeNull();
  expect(mocks.mentors).not.toHaveBeenCalled();
  expect(screen.getByText("52")).toBeDefined();
  expect(screen.getByText("188")).toBeDefined();
  expect(screen.getByText(/导师服务 8 折/)).toBeDefined();
});
it("loads only the two public catalogs for guests and links orders through sign-in", async () => {
  render(await Page());
  expect(mocks.rpc.mock.calls).toEqual([["list_membership_catalog"], ["list_membership_wallet_routes"]]);
  expect(screen.queryByRole("link", { name: "注册免费账户" })).toBeNull();
  expect(screen.getByRole("link", { name: "我的辅导" }).getAttribute("href")).toBe("/login?next=%2Ftutoring");
  expect(screen.getByRole("link", { name: "会员订单" }).getAttribute("href")).toBe("/login?next=%2Fmembership%3Fview%3Dorders%23membership-orders");
  expect(screen.getByRole("heading", { level: 1, name: "订阅" })).toBeDefined();
  expect(screen.getByRole("link", { name: "会员方案" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByText(/升级到 SVIP 时，不按 VIP 剩余时长抵扣/)).toBeDefined();
  expect(screen.queryByText(/月度或年度/)).toBeNull();
});
it("fails closed on a missing commerce schema without invented VIP prices", async () => {
  mocks.rpc.mockResolvedValue({ data: null, error: new Error("PGRST202 schema cache") }); render(await Page()); expect(screen.getByRole("alert").textContent).toContain("尚未部署"); expect(screen.queryByText(/US\$52/)).toBeNull();
});
it("keeps the mentor link available on public catalog failures without showing administrative instructions", async () => {
  mocks.rpc.mockRejectedValue(new Error("private upstream error"));
  render(await Page());
  const message = screen.getByRole("alert").textContent;
  expect(message).toContain("刷新页面重试");
  expect(message).not.toMatch(/授予|撤销|回执|private upstream/);
  expect(screen.getByRole("link", { name: "导师辅导" }).getAttribute("href")).toBe("/subscribe?tab=mentors");
  expect(screen.queryByRole("link", { name: /^立即订阅/ })).toBeNull();
});
it("returns signed-in visitors to their own wallet order history", async () => {
  mocks.user.mockResolvedValue({id:"owner"});
  render(await Page());
  expect(screen.getByRole("link", { name: "我的辅导" }).getAttribute("href")).toBe("/tutoring");
  expect(screen.getByRole("link",{name:"会员订单"}).getAttribute("href")).toBe("/membership?view=orders#membership-orders");
});
it("shows verified wallet availability even while card checkout is closed", async () => {
  mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "list_membership_catalog" ? membershipPreviewCatalog() : walletPreviewMine(true).catalog, error: null }));
  render(await Page());
  expect(screen.queryByText(/银行卡付款/)).toBeNull();
  expect(screen.getAllByRole("link", { name: /^立即订阅/ })).toHaveLength(2);
  expect(screen.getByRole("link", { name: "立即订阅 SVIP 会员" }).getAttribute("href")).toBe("/login?next=%2Fmembership%3Fplan%3Dsvip%23membership-checkout");
});
it("does not infer wallet availability from an open card catalog", async () => {
  mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "list_membership_catalog" ? membershipPreviewCatalog(true) : walletPreviewMine().catalog, error: null }));
  render(await Page());
  expect(screen.getByRole("status").textContent).toContain("钱包付款尚未开放");
  expect(screen.queryByText(/钱包付款已开放/)).toBeNull();
  expect(screen.queryByText(/银行卡付款/)).toBeNull();
});
it.each(["rpc-error", "rejected", "invalid"])("keeps prices but marks wallet status unverified on %s", async (failure) => {
  mocks.rpc.mockImplementation(async (name: string) => {
    if (name === "list_membership_catalog") return { data: membershipPreviewCatalog(), error: null };
    if (failure === "rejected") throw new Error("private upstream token should never render");
    if (failure === "rpc-error") return { data: walletPreviewMine(true).catalog, error: new Error("private upstream token should never render") };
    return { data: { ...walletPreviewMine().catalog, purchase_available: true }, error: null };
  });
  render(await Page());
  expect(screen.getByRole("status").textContent).toContain("钱包付款状态待核实");
  expect(screen.queryByText(/钱包付款已开放/)).toBeNull();
  expect(screen.getByText("52")).toBeDefined();
  expect(screen.queryByText(/private upstream/)).toBeNull();
});
it("starts independent public catalog requests in parallel", async () => {
  let resolveCatalog!: (value: { data: ReturnType<typeof membershipPreviewCatalog>; error: null }) => void;
  mocks.rpc.mockImplementation((name: string) => name === "list_membership_catalog"
    ? new Promise((resolve) => { resolveCatalog = resolve; })
    : Promise.resolve({ data: walletPreviewMine(true).catalog, error: null }));
  const page = Page();
  await vi.waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(2));
  resolveCatalog({ data: membershipPreviewCatalog(), error: null });
  render(await page);
  expect(screen.getAllByRole("link", { name: /^立即订阅/ })).toHaveLength(2);
});
