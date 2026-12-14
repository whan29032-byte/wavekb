import { expect, test, type Page } from "@playwright/test";

async function openStory(page: Page, story: string, width: number) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
  await page.goto(`/iframe.html?id=trading-overview--${story}&viewMode=story`);
  await expect(page.locator("#storybook-root main h1")).toBeVisible();
}

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  expect(["127.0.0.1", "localhost", "[::1]"]).toContain(new URL(origin).hostname);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
  });
});

for (const width of [320, 390, 768, 1280, 1440]) {
  test(`public ranking supports sorting, member search and reset at ${width}px`, async ({ page }) => {
    await openStory(page, "rankings", width);
    const main = page.getByRole("main");
    const rows = main.locator("tbody tr");
    await expect(rows).toHaveCount(10);
    await expect(main.getByRole("link", { name: "登录后连接" })).toHaveAttribute("href", "/login?next=%2Fworkbench");
    await fits(page);
    if (width >= 1024) await main.getByRole("button", { name: "当前权益" }).click();
    else await main.getByRole("combobox", { name: "排序依据" }).selectOption("current_equity_usdt");
    await expect(rows.first()).toContainText("折线之间");
    await expect(rows.first().locator("td").first()).toContainText("03");
    await expect(rows.first().getByRole("link")).toHaveAttribute("href", "/member/30893");
    if (width >= 1024) await main.getByRole("button", { name: "当前权益" }).click();
    else await main.getByRole("button", { name: "改为升序" }).click();
    await expect(rows.first()).toContainText("纸上波浪");
    const search = main.getByRole("searchbox");
    await search.fill("28015");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("林舟");
    await search.fill("没有这个名字");
    await expect(main.getByText("本榜没有匹配的交易员。")).toBeVisible();
    await main.getByRole("button", { name: "清空搜索" }).click();
    await expect(search).toBeFocused();
    await expect(rows).toHaveCount(10);
    await fits(page);
  });
}

for (const width of [320, 390, 768, 1280, 1440]) {
  test(`private dashboard uses account data, timeline and pending review controls at ${width}px`, async ({ page }) => {
    await openStory(page, "portfolio", width);
    const main = page.getByRole("main");
    await expect(main.getByTestId("headline-equity")).toContainText("21,182.00");
    const slider = main.getByRole("slider");
    await expect(slider).toHaveAccessibleName("累计净盈利快照");
    await expect(slider).toHaveAttribute("aria-valuenow", "30");
    await slider.press("ArrowLeft");
    await expect(slider).toHaveAttribute("aria-valuenow", "29");
    await slider.press("Home");
    await expect(slider).toHaveAttribute("aria-valuenow", "0");
    await main.getByRole("button", { name: "回到最新" }).click();
    await expect(slider).toHaveAttribute("aria-valuenow", "30");
    await main.getByRole("button", { name: "合并权益" }).click();
    await expect(slider).toHaveAccessibleName("合并权益快照");
    await main.getByText("快照明细", { exact: true }).click();
    await expect(main.getByRole("region", { name: "按时间查看快照" }).locator("tbody tr")).toHaveCount(31);
    await fits(page);
    await main.getByText("快照明细", { exact: true }).click();
    await main.getByRole("button", { name: /2026-12-13，1 笔/ }).click();
    await expect(main.getByRole("list", { name: "当日交易" }).getByRole("link")).toHaveCount(1);
    await main.getByRole("combobox", { name: "归因维度" }).selectOption("direction");
    await expect(main.getByRole("list", { name: "方向净盈亏" }).getByRole("listitem")).toHaveCount(2);
    const review = main.getByRole("region", { name: "交易复盘" });
    const links = review.getByRole("link");
    await expect(links).toHaveCount(12);
    await review.getByRole("button", { name: /查看更多/ }).click();
    await expect(links.nth(12)).toBeFocused();
    await main.getByRole("button", { name: /待复盘 .* 笔/ }).click();
    await expect(review).toBeFocused();
    await expect(review.getByLabel("复盘状态")).toHaveValue("none");
    await expect(links).toHaveCount(10);
    await links.first().press("ArrowDown");
    await expect(links.nth(1)).toBeFocused();
    await review.getByRole("searchbox").fill("无法匹配");
    await review.getByRole("button", { name: "清除筛选" }).click();
    await expect(links).toHaveCount(12);
    await main.getByLabel("统计范围").selectOption("7d");
    await expect(slider).toHaveAttribute("aria-valuemax", "7");
    await expect(links).toHaveCount(7);
    await main.getByLabel("交易平台").selectOption("okx");
    await expect(main.getByText(/所选范围暂无已同步数据/)).toBeVisible();
    await expect(main.getByTestId("headline-equity")).toHaveCount(0);
    await fits(page);
  });
}

test("empty, offline, missing and long values remain distinguishable at 200% text", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("wavekb:appearance:v1", JSON.stringify({ mode: "dark", theme: "violet" })));
  for (const [story, text] of [
    ["empty", "暂时没有已公开并保持同步的绑定账户。"], ["offline", "暂时无法读取榜单"],
    ["gaps", "个缺少估值，曲线留空"], ["long-values", "9,007,199,254,740,993.99 USDT"],
  ]) {
    await openStory(page, story, 390);
    await expect(page.getByRole("main").getByText(text)).toBeVisible();
    if (story === "empty" || story === "offline") {
      await expect(page.getByRole("main").getByRole("searchbox")).toHaveCount(0);
      await expect(page.getByText("公开范围", { exact: true })).toBeVisible();
      await expect(page.getByRole("main").getByRole("button", { name: story === "empty" ? "刷新榜单" : "重新加载" })).toBeVisible();
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await fits(page);
  }
});
