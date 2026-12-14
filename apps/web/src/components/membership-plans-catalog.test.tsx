import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MembershipPlansCatalog } from "./membership-plans-catalog";
import { membershipPreviewCatalog } from "./membership-commerce.fixtures";
import { walletPreviewMine } from "./membership-wallet.fixtures";
import type { WalletCatalog } from "@/lib/membership/wallet-types";
afterEach(cleanup);
describe("MembershipPlansCatalog", () => {
  it("explains a metered analysis, separate tutoring fees, renewal and upgrade terms", () => {
    render(<MembershipPlansCatalog catalog={membershipPreviewCatalog(true)} />);
    const guide = screen.getByRole("complementary", { name: "年度权益对照" });
    const table = within(guide).getByRole("table", { name: "年度权益对照" });
    expect(within(table).getAllByRole("columnheader").map((entry) => entry.textContent)).toEqual(["权益", "VIP", "SVIP"]);
    expect(within(table).getAllByRole("cell").map((entry) => entry.textContent)).toEqual(["50 次", "200 次", "省 10%", "省 20%"]);
    expect(guide.textContent).toContain("Hermes 云端研究");
    expect(guide.textContent).toContain("启动 AI 候选分析");
    expect(guide.textContent).toContain("每接收一个新任务计 1 次");
    expect(guide.textContent).toContain("自动重试不重复计次");
    expect(guide.textContent).toContain("自带 Key 不扣平台额度");
    expect(guide.textContent).toContain("导师辅导另付费");
    expect(within(guide).getByRole("link", { name: "导师课程" }).getAttribute("href")).toBe("/subscribe?tab=courses");
    expect(guide.textContent).toContain("以结算报价为准");
    expect(guide.textContent).toContain("同档续费从原有效期结束后起算");
    expect(guide.textContent).toContain("不按 VIP 剩余时长抵扣或折算");
  });

  it("compares only visible annual offers and never fills in an unavailable tier", () => {
    const catalog = membershipPreviewCatalog(true);
    catalog.plans[0].enabled = false;
    const { rerender } = render(<MembershipPlansCatalog catalog={catalog} />);
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((entry) => entry.textContent)).toEqual(["权益", "SVIP"]);
    expect(within(table).getAllByRole("cell").map((entry) => entry.textContent)).toEqual(["200 次", "省 20%"]);
    catalog.plans[1].prices[0].published = false;
    rerender(<MembershipPlansCatalog catalog={catalog} />);
    expect(screen.queryByRole("table")).toBeNull();
    rerender(<MembershipPlansCatalog catalog={null} />);
    expect(screen.queryByRole("complementary")).toBeNull();
  });

  it("does not expose a published monthly VIP price in the annual public catalog", () => {
    const catalog = membershipPreviewCatalog(true);
    catalog.plans[0].prices.push({
      id: "00000000-0000-4000-8000-000000000106",
      plan_key: "vip",
      term_months: 1,
      amount_minor: 1700,
      currency: "USD",
      published: true,
      revision: 1,
    });

    render(<MembershipPlansCatalog catalog={catalog} />);

    expect(screen.queryByText(/US\$17\.00/)).toBeNull();
    expect(screen.queryByText(/\/ 1 个月/)).toBeNull();
    expect(screen.getByText("52")).toBeDefined();
    expect(screen.getByText("188")).toBeDefined();
  });

  it("consumes only the canonical annual VIP and SVIP preview catalog", () => {
    const catalog = membershipPreviewCatalog(true);
    expect(catalog.plans.map((plan) => [plan.key, plan.ai_daily_limit, plan.mentor_discount_bps,
      plan.prices.map((price) => [price.term_months, price.amount_minor, price.currency])])).toEqual([
      ["vip", 50, 1000, [[12, 5200, "USD"]]],
      ["svip", 200, 2000, [[12, 18800, "USD"]]],
    ]);
    render(<MembershipPlansCatalog catalog={catalog} />);
    expect(screen.getByText("VIP 会员")).toBeDefined();
    expect(screen.getByText("SVIP 会员")).toBeDefined();
    expect(screen.getByText("52")).toBeDefined();
    expect(screen.getByText("188")).toBeDefined();
    expect(screen.queryByText("520")).toBeNull();
    expect(screen.queryByText(/\/ 1 个月/)).toBeNull();
    expect(screen.getAllByText(/USDT \/ 年/)).toHaveLength(2);
  });
  it("shows confirmed prices and numeric benefits while payment is closed", () => {
    render(<MembershipPlansCatalog catalog={membershipPreviewCatalog()} />);
    expect(screen.getByText("52")).toBeDefined(); expect(screen.getByText("188")).toBeDefined();
    expect(screen.getByText("AI 每日 50 次")).toBeDefined();
    expect(screen.getByText("导师服务 9 折")).toBeDefined();
    expect(screen.queryByRole("link", { name: /立即订阅/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "免费账户" })).toBeNull();
    expect(screen.queryByRole("link", { name: "注册免费账户" })).toBeNull();
    expect(screen.queryByRole("region", { name: "免费账户可用服务" })).toBeNull();
  });
  it("does not invent an unavailable catalog or price", () => {
    render(<MembershipPlansCatalog catalog={null} error="暂不可用" />);
    expect(screen.getByRole("alert").textContent).toContain("暂不可用"); expect(screen.queryByText("52")).toBeNull();
  });
  it("routes an authenticated visitor straight to the selected annual plan", () => {
    render(<MembershipPlansCatalog catalog={membershipPreviewCatalog(true)} walletCatalog={walletPreviewMine(true).catalog} signedIn />);
    expect(screen.getByRole("link", { name: "立即订阅 VIP 会员" }).getAttribute("href")).toBe("/membership?plan=vip#membership-checkout");
    expect(screen.getByRole("link", { name: "立即订阅 SVIP 会员" }).getAttribute("href")).toBe("/membership?plan=svip#membership-checkout");
  });
  it("shows available wallet payment without advertising an unused card checkout or rendering recipients", () => {
    const wallet = walletPreviewMine(true).catalog;
    render(<MembershipPlansCatalog catalog={membershipPreviewCatalog()} walletCatalog={wallet} />);
    expect(screen.getByRole("img", { name: "VIP 会员方案插图" }).getAttribute("src")).toContain("membership-vip.png");
    expect(screen.getByRole("img", { name: "SVIP 会员方案插图" }).getAttribute("src")).toContain("membership-svip.png");
    expect(screen.getByRole("link", { name: "立即订阅 VIP 会员" }).getAttribute("href")).toBe("/login?next=%2Fmembership%3Fplan%3Dvip%23membership-checkout");
    expect(screen.getByRole("link", { name: "立即订阅 SVIP 会员" }).getAttribute("href")).toBe("/login?next=%2Fmembership%3Fplan%3Dsvip%23membership-checkout");
    expect(screen.queryByText(/银行卡付款/)).toBeNull();
    expect(screen.queryByText(/当前为测试付款模式/)).toBeNull();
    for (const route of wallet.routes) expect(screen.queryByText(route.recipient!, { exact: false })).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("52")).toBeDefined(); expect(screen.getByText("188")).toBeDefined();
  });
  it("never treats card availability as wallet availability", () => {
    render(<MembershipPlansCatalog catalog={membershipPreviewCatalog(true)} walletCatalog={walletPreviewMine().catalog} signedIn />);
    expect(screen.getByRole("status").textContent).toContain("钱包付款尚未开放");
    expect(screen.queryByText(/钱包付款已开放/)).toBeNull();
    expect(screen.queryByText(/银行卡付款/)).toBeNull();
    expect(screen.queryByRole("link", { name: /立即订阅/ })).toBeNull();
  });
  it.each([null, { ...walletPreviewMine().catalog, purchase_available: true }, { ...walletPreviewMine(true).catalog, routes: [] }])("fails closed for explicit missing or invalid wallet data", (wallet) => {
    render(<MembershipPlansCatalog catalog={membershipPreviewCatalog()} walletCatalog={wallet as WalletCatalog | null} />);
    expect(screen.getByRole("status").textContent).toContain("钱包付款状态待核实");
    expect(screen.queryByText(/钱包付款已开放/)).toBeNull();
    expect(screen.queryByRole("link", { name: /立即订阅/ })).toBeNull();
  });
  it("does not advertise availability if an explicit wallet error accompanies an open response", () => {
    render(<MembershipPlansCatalog catalog={membershipPreviewCatalog()} walletCatalog={walletPreviewMine(true).catalog} walletError="钱包付款状态待核实，请重新核对。" />);
    expect(screen.getByRole("status").textContent).toContain("待核实");
    expect(screen.queryByText(/钱包付款已开放/)).toBeNull();
  });
});
