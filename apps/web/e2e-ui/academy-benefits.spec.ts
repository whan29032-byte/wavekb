import { expect, test, type Page } from "@playwright/test";

async function waitForArtwork(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter((image) => image.getClientRects().length).map((image) => image.decode()));
  });
}

for (const width of [320, 390, 768, 1024, 1280, 1440]) {
  test(`tutoring and membership explain separate purchases at ${width}px`, async ({ page, baseURL }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const origin = new URL(baseURL!).origin;
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.setViewportSize({ width, height: 900 });
    const mode = [320, 768, 1280].includes(width) ? "dark" : "light";
    await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
    await page.addInitScript((appearance) => {
      localStorage.setItem("wavekb:appearance:v1", JSON.stringify(appearance));
    }, { theme: "wave", mode, customColor: "#557fb8" });

    await page.goto("/iframe.html?id=academy-course-catalog--no-description&viewMode=story");
    const card = page.getByRole("article");
    await card.getByRole("heading", { name: "导师一对一辅导" }).waitFor();
    await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", mode);
    await waitForArtwork(page);
    await expect(card.getByText(/年度会员不含辅导/)).toBeVisible();
    await expect(card.getByText(/专属会话/)).toBeVisible();
    await expect(card.getByText(/未统一规定回复时限/)).toBeVisible();
    await expect(page.getByRole("group", { name: "课程切换" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "学园入口" })).toHaveCount(0);
    const sections = page.getByRole("navigation", { name: "订阅内容" });
    await expect(sections.getByRole("link", { name: "课程", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(sections.getByRole("link", { name: "会员方案" })).toHaveAttribute("href", "/subscribe");
    await expect(card.getByRole("link", { name: "立即查看并购买" })).toHaveAttribute("href", /^\/mentors\/.+\?offer=/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: testInfo.outputPath(`courses-${width}.png`), fullPage: true, animations: "disabled" });

    await page.goto("/iframe.html?id=membership-publicplans--test-purchase-preview&viewMode=story");
    const plans = page.getByRole("region", { name: "年度会员方案" });
    const guide = page.getByRole("complementary", { name: "年度权益对照" });
    await guide.getByRole("table").waitFor();
    await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", mode);
    await waitForArtwork(page);
    await expect(guide.getByRole("link", { name: "导师课程" })).toHaveAttribute("href", "/subscribe?tab=courses");
    await expect(guide.getByRole("link", { name: "按导师选方案" })).toHaveAttribute("href", "/subscribe?tab=mentors");
    await expect(guide.getByText(/启动 AI 候选分析/)).toBeVisible();
    await expect(guide.getByText(/同档续费/)).toBeVisible();
    await expect(plans.getByRole("link", { name: /^立即订阅/ })).toHaveCount(2);
    const cards = (await plans.boundingBox())!;
    const aside = (await guide.boundingBox())!;
    if (width >= 1024) {
      expect(aside.x).toBeGreaterThan(cards.x + cards.width);
      expect(aside.y).toBeCloseTo(cards.y);
    } else {
      expect(aside.y).toBeGreaterThan(cards.y + cards.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: testInfo.outputPath(`membership-${width}.png`), fullPage: true, animations: "disabled" });
    expect(errors).toEqual([]);
  });
}
