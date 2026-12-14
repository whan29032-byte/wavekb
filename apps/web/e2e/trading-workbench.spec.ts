import { expect, test, type Page } from "@playwright/test";
import { verifyWorkbenchAccountManagement } from "./workbench-acceptance-steps";

const identifier = process.env.E2E_POSTING_IDENTIFIER;
const password = process.env.E2E_POSTING_PASSWORD;
const liveAcceptanceRequired = process.env.TRADING_LIVE_ACCEPTANCE === "1";
const tradeXAcceptanceRequired = process.env.TRADING_TRADEX_ACCEPTANCE === "1";
const pilotTradeId = process.env.E2E_PILOT_BINANCE_TRADE_ID;

if (liveAcceptanceRequired && (!identifier || !password)) {
  throw new Error("trading_live_acceptance_credentials_required");
}

async function login(page: Page) {
  await page.goto("/login?next=%2Fworkbench");
  await page.getByLabel("邮箱或 UID").fill(identifier || "");
  await page.getByLabel("密码").fill(password || "");
  const responsePromise = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/auth/login");
  await page.getByRole("button", { name: "登录" }).click();
  expect((await responsePromise).ok()).toBe(true);
  await expect(page).toHaveURL(/\/workbench$/);
}

test("the private workbench stays protected and exposes no order mutation route", async ({ page, request }) => {
  const manifestResponse = await request.get("/manifest.webmanifest");
  expect(manifestResponse.status()).toBe(200);
  await expect(manifestResponse.json()).resolves.toMatchObject({ start_url: "/", display: "standalone" });
  await page.goto("/workbench");
  await expect(page).toHaveURL(/\/login\?next=%2Fworkbench$/);
  await page.goto("/workbench/market");
  await expect(page).toHaveURL(/\/login\?next=%2Fworkbench%2Fmarket$/);
  await expect(page.getByTitle("TradeX 实时行情")).toHaveCount(0);
  const mutation = await request.post("/api/trading/trades/not-a-trade/order", { data: { side: "buy" } });
  expect(mutation.status()).toBe(404);
  await expect(mutation.json()).resolves.toEqual({ error: "not_found" });
});

test("the realtime leaderboard remains public and renders only safe aggregate fields", async ({ page }) => {
  const response = await page.goto("/leaderboard");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("收益排行榜");
  const main = page.getByRole("main");
  const board = main.getByRole("region", { name: "收益排名" });
  await expect(board).toBeVisible();
  if (await board.getByRole("table").count()) {
    await expect(board.getByRole("table", { name: "公开收益排名" }).locator("tbody tr").first()).toBeVisible();
    const mobileSort = board.getByRole("combobox", { name: "排序依据" });
    if (await mobileSort.isVisible()) {
      await mobileSort.selectOption("cumulative_profit_usdt");
      await expect(mobileSort.locator("option:checked")).toHaveText("按累计盈利");
    } else {
      await expect(board.getByRole("button", { name: "累计盈利" })).toBeVisible();
    }
  } else {
    await expect(board.getByText(/当前权益和累计盈利/)).toBeVisible();
    await expect(board.getByText(/最近 6 小时/)).toBeVisible();
    await expect(board.getByRole("searchbox")).toHaveCount(0);
    if (liveAcceptanceRequired) await expect(board.getByRole("heading", { name: "暂无公开排名" })).toBeVisible();
  }
  await expect(main.getByRole("link", { name: "登录后连接" })).toHaveAttribute("href", "/login?next=%2Fworkbench");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  expect(await page.locator("body").innerText()).not.toMatch(/api[_-]?key|secret[_-]?key|private[_-]?key/i);
});

test.describe("authenticated automatic trade review acceptance", () => {
  test.skip(!liveAcceptanceRequired && (!identifier || !password), "Dedicated acceptance account is not configured for local guest-only checks.");

  test("shows five read-only providers, portfolio filters and preserved private tools", async ({ page }) => {
    test.setTimeout(120_000);
    await login(page);
    await expect(page.getByTestId("workbench-dashboard")).toBeVisible();
    await expect(page.getByRole("group", { name: "月度盈亏" })).toBeVisible();

    const filters = page.getByRole("region", { name: "工作台筛选", exact: true });
    const providerFilter = filters.getByRole("combobox", { name: "交易平台", exact: true });
    await expect(providerFilter.locator("option")).toHaveCount(6);
    for (const value of ["binance", "okx", "bybit", "bitget", "exness"]) {
      await providerFilter.selectOption(value);
      await expect(providerFilter).toHaveValue(value);
    }
    await providerFilter.selectOption("");
    await expect(filters.getByRole("combobox", { name: "统计范围", exact: true })).toHaveValue("30d");
    await expect(filters.getByRole("combobox", { name: "交易账户", exact: true })).toHaveValue("");

    await verifyWorkbenchAccountManagement(page);
  });

  test("TradeX pilot opens a live Binance chart and defaults to a private share preview", async ({ page }) => {
    test.skip(!tradeXAcceptanceRequired, "Use a configured isolated pilot environment and a consented Binance test trade.");
    if (!pilotTradeId || !/^[0-9a-f-]{36}$/i.test(pilotTradeId)) throw new Error("E2E_PILOT_BINANCE_TRADE_ID missing or invalid");
    test.setTimeout(120_000);
    await login(page);
    await expect(page.getByRole("link", { name: "实时行情" })).toBeVisible();
    await page.goto(`/workbench/trades/${pilotTradeId}`);
    await page.getByRole("button", { name: "在实时行情查看成交" }).click();
    const market = page.frameLocator('iframe[title="TradeX 实时行情"]');
    await expect(market.locator("#market-status")).toHaveAttribute("data-state", "live", { timeout: 30_000 });
    const reading = await market.locator("#market-latest").getAttribute("data-event-time");
    await expect(market.locator("#market-latest")).not.toHaveAttribute("data-event-time", reading!, { timeout: 10_000 });
    const previewResponse = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith("/share-preview"));
    await page.getByRole("button", { name: "分享复盘", exact: true }).click();
    const response = await previewResponse;
    expect(response.ok()).toBe(true);
    const { projection } = await response.json();
    expect(projection.show_quantity).toBe(false);
    expect(projection.show_absolute_pnl).toBe(false);
    expect(projection).not.toHaveProperty("quantity");
    expect(projection).not.toHaveProperty("absolute_pnl");
    expect(projection.public_annotations).toEqual([]);
  });
});
