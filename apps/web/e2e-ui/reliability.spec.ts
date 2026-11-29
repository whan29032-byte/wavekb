import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // Local component fixtures only. Never call production services or save data.
  await page.route("**/*", (route) => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
});

for (const width of [320, 375, 768, 1440]) {
  test(`avatar remains above the cover at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/iframe.html?id=member-profile-editor--with-avatar&viewMode=story");
    const preview = page.getByRole("region", { name: "个人名片实时预览" });
    const avatar = preview.locator('img[alt*="头像"]');
    await expect(avatar).toBeVisible();
    await expect.poll(() => avatar.evaluate((img) => {
      const rect = img.getBoundingClientRect();
      return document.elementFromPoint(rect.x + rect.width / 2, rect.y + 8) === img;
    })).toBe(true);
    const frame = avatar.locator("..");
    await expect(frame).toHaveAttribute("data-nameplate", "blackgold");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath("profile-preview.png"), fullPage: true });
  });
}

for (const width of [320, 375, 768]) {
  test(`appearance popup fits and dismisses at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 667 });
    await page.goto("/iframe.html?id=shell-site-header--default&viewMode=story");
    await page.getByLabel("网站外观", { exact: true }).click();
    const panel = page.getByRole("region", { name: "网站外观设置" });
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(8);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width - 8);
    expect(box!.y + box!.height).toBeLessThanOrEqual(667);
    await page.screenshot({ path: test.info().outputPath("appearance.png") });
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(page.getByLabel("网站外观", { exact: true })).toBeFocused();
    await page.getByLabel("网站外观", { exact: true }).click();
    await page.locator("body").click({ position: { x: 4, y: 650 } });
    await expect(panel).toBeHidden();
  });
}

test("mobile navigation exposes all global destinations without duplicates", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/iframe.html?id=shell-site-header--default&viewMode=story");
  await page.getByRole("button", { name: "展开主导航" }).click();
  const navigation = page.getByRole("navigation", { name: "移动主导航" });
  const destinations = [["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"], ["订阅", "/membership/plans"]] as const;
  await expect(navigation.getByRole("link")).toHaveText(destinations.map(([name]) => name));
  await expect(navigation.getByRole("link", { name: "知识库" })).toBeFocused();
  for (const [name, href] of destinations) {
    await expect(navigation.getByRole("link", { name })).toBeVisible();
    await expect(navigation.getByRole("link", { name })).toHaveAttribute("href", href);
  }
  await expect(navigation.getByRole("link", { name: "交易工作台", exact: true })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("mobile-navigation.png") });
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await expect(page.getByRole("button", { name: "展开主导航" })).toBeFocused();
});

for (const width of [320, 375, 768, 1440]) {
  test(`reward lottery remains usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/iframe.html?id=rewards-lottery--ready-to-draw&viewMode=story");
    const lottery = page.getByRole("region", { name: "九月研究抽奖" });
    await expect(lottery).toBeVisible();
    await expect(lottery.getByText("未中奖概率 87.50%")).toBeVisible();
    await expect(lottery.getByRole("button", { name: "使用 100 积分翻牌" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath(`reward-lottery-${width}.png`), fullPage: true });
  });
}

test("reward lottery removes flip motion when reduced motion is requested", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/iframe.html?id=rewards-lottery--ready-to-draw&viewMode=story");
  const duration = await page.locator('[class*="flipInner"]').evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(Number.parseFloat(duration)).toBeLessThanOrEqual(0.001);
});
