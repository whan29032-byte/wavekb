import { expect, type Page } from "@playwright/test";

export async function verifyWorkbenchAccountManagement(page: Page) {
  const dashboard = page.getByTestId("workbench-dashboard");
  const friends = page.getByRole("region", { name: "好友与聊天", exact: true });
  // The global panel may appear after the signed-in shell loads. Dismiss it
  // through its own control before testing the underlying pointer target.
  await page.addLocatorHandler(friends, async (panel) => {
    await panel.getByRole("button", { name: "关闭", exact: true }).click({ timeout: 5_000 });
  }, { times: 1 });
  try {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await dashboard.getByText("管理交易账户", { exact: true }).click({ timeout: 10_000 });
  } finally {
    await page.removeLocatorHandler(friends);
  }
  const connectionProvider = dashboard.locator("#exchange-provider");
  await expect(connectionProvider).toBeVisible();
  await expect(connectionProvider.locator("option")).toHaveCount(5);
  for (const value of ["binance", "okx", "bybit", "bitget", "exness"]) {
    await connectionProvider.selectOption(value);
    await expect(connectionProvider).toHaveValue(value);
  }

  const secondary = dashboard.getByRole("navigation", { name: "工作台次级入口" });
  await expect(secondary.getByRole("link", { name: "私人记录" })).toHaveAttribute("href", "/workbench/entries/new?kind=journal");
  await expect(secondary.getByRole("link", { name: "研究草稿" })).toHaveAttribute("href", "/workbench/entries/new?kind=draft");
  await expect(secondary.getByRole("link", { name: "历史分析工具" })).toHaveAttribute("href", "/workbench/analysis/new?step=0");

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
}
