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
  await expect(navigation.getByRole("link")).toHaveText(["知识库", "社区", "工具", "订阅"]);
  for (const [name, href] of [["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"], ["订阅", "/subscribe"]]) {
    const link = navigation.getByRole("link", { name, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", href);
  }
  await page.screenshot({ path: test.info().outputPath("mobile-navigation.png") });
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
});

test("authorized admin navigation fits long names at 320px with 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/iframe.html?id=admin-authorized-shell--long-actor&viewMode=story");
  const actor = page.getByText("WaveKBResearchGovernanceAdministratorForCommunityAndKnowledgeBase", { exact: true });
  await expect(actor).toBeVisible({ timeout: 20_000 });
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const toggle = page.getByRole("button", { name: /课程管理.*切换栏目/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const navigation = page.getByRole("navigation", { name: "后台导航", exact: true });
  await expect(navigation).toBeHidden();
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(navigation).toHaveCount(1);
  const course = navigation.getByRole("link", { name: /^课程管理/ });
  await expect(course).toHaveAttribute("aria-current", "page");
  await course.focus();
  await expect(course).toBeFocused();
  await expect(navigation.getByRole("link")).toHaveCount(11);
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(navigation).toBeHidden();
  await toggle.click();
  const actorBox = (await actor.boundingBox())!;
  expect(actorBox.x + actorBox.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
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
