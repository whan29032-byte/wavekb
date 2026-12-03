import { expect, test } from "@playwright/test";
import type { TradingWorkbenchView } from "../src/lib/trading/workbench-repository";
import { verifyWorkbenchAccountManagement } from "../e2e/workbench-acceptance-steps";

const view: TradingWorkbenchView = {
  timezone: "Asia/Shanghai",
  range: "30d",
  status: { kind: "no_connections", messages: [] },
  connections: [],
  metrics: {
    current_equity_usd: null, cumulative_profit_usd: null, time_weighted_return: null,
    maximum_drawdown: null, realized_net_pnl_usd: null, win_rate: null,
    average_win_loss_ratio: null, profit_factor: null, closed_trade_count: 0,
    included_connection_count: 0, excluded_connection_count: 0, is_complete: false, incomplete_reasons: [],
  },
  headline_metrics: [],
  series: [],
  calendar: [],
  attributions: { provider: [], account: [], symbol: [], direction: [], session: [] },
  trades: [],
};

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  expect(["127.0.0.1", "localhost", "[::1]"]).toContain(new URL(origin).hostname);
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    if (route.request().method() === "GET" && url.pathname === "/api/trading/workbench") return route.fulfill({ json: { workbench: view } });
    if (route.request().method() === "GET" && url.pathname === "/api/exchange/connections") return route.fulfill({ json: { connections: [] } });
    return route.abort();
  });
});

for (const scenario of ["default-open", "already-closed"] as const) {
  test(`account management completes with the friends panel ${scenario}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    let connectionReads = 0;
    page.on("request", (request) => {
      if (request.method() === "GET" && new URL(request.url()).pathname === "/api/exchange/connections") connectionReads += 1;
    });
    const response = page.waitForResponse((item) =>
      new URL(item.url()).pathname === "/api/trading/workbench" && item.request().method() === "GET",
    );
    await page.goto(`/iframe.html?id=workbench-account-management-with-floating-friends--${scenario}&viewMode=story`);
    expect((await response).ok()).toBe(true);
    await expect(page.getByRole("group", { name: "月度盈亏" })).toBeVisible({ timeout: 10_000 });
    expect(connectionReads).toBe(0);
    const manage = page.getByText("管理交易账户", { exact: true });
    const disclosure = page.getByRole("group", { name: "管理交易账户", exact: true });
    const accountForm = disclosure.getByRole("region", { name: "交易账户连接" });
    if (scenario === "default-open") {
      // Before using the real close control, prove the panel actually owns the hit target.
      await expect.poll(() => manage.evaluate((node) => {
        const box = node.getBoundingClientRect();
        return Boolean(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
          ?.closest('[data-floating-window="friends"]'));
      })).toBe(true);
    }

    await verifyWorkbenchAccountManagement(page);
    expect(connectionReads).toBe(1);
    await expect(disclosure).toHaveAttribute("open", "");
    const draft = accountForm.getByRole("textbox", { name: "连接名称" });
    await draft.fill("本次会话的测试连接");
    await manage.focus();
    await page.keyboard.press("Enter");
    await expect(disclosure).not.toHaveAttribute("open", "");
    await expect(accountForm).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(disclosure).toHaveAttribute("open", "");
    await expect(draft).toHaveValue("本次会话的测试连接");
    expect(connectionReads).toBe(1);
    await expect(page.getByRole("button", { name: "打开好友面板" })).toBeVisible();
  });
}
