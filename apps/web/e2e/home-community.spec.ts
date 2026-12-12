import { test, expect } from "@playwright/test";

const choices = [
  ["提交案例", "case_submission"],
  ["思路分享", "idea_sharing"],
  ["公开复盘", "video_sharing"],
  ["问题解答", "question_answers"],
] as const;

for (const width of [320, 390, 768, 1280, 1440]) {
  test(`community landing and posting destinations at ${width}px`, async ({ page, request }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const hero = page.locator("[data-nyatwa-hero]");
    const toggle = hero.getByRole("checkbox", { name: "显示标注" });
    const point = hero.getByText("B 84", { exact: true });
    await expect(point).toBeVisible();
    await toggle.uncheck();
    await expect(point).toBeHidden();
    await toggle.press("Space");
    await expect(point).toBeVisible();
    const post = hero.getByRole("link", { name: "发帖", exact: true });
    const sheet = page.getByRole("dialog", { name: "选择发帖板块" });
    const tap = Boolean(testInfo.project.use.hasTouch);
    if (tap) await post.tap();
    else await post.press("Enter");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("link").first()).toBeFocused();
    for (const [label, slug] of choices) {
      const link = sheet.getByRole("link", { name: new RegExp("^" + label) });
      const path = "/community/" + slug + "/new";
      await expect(link).toHaveAttribute("href", path);
      if (width === 390) {
        const gate = await request.get(path, { maxRedirects: 0 });
        expect(gate.headers()["location"]).toMatch(new RegExp("/login\\?next=" + encodeURIComponent(path) + "$"));
      }
    }
    expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(post).toBeFocused();
    if (width === 320) {
      await page.addStyleTag({ content: "html { font-size: 200%; }" });
      await post.click();
      await expect(sheet.getByRole("link").last()).toBeVisible();
      expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await sheet.getByRole("button", { name: "关闭板块选择" }).click();
      await expect(post).toBeFocused();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    if (width === 1280) {
      await expect(page.getByRole("heading", { name: "最近讨论" })).toBeInViewport();
      const quick = page.getByRole("navigation", { name: "首页快捷导航" });
      await expect(quick.getByRole("link")).toHaveText(["知识库", "社区", "工具", "订阅"]);
      await expect(quick.getByRole("link", { name: "社区" })).toHaveAttribute("href", "#home-community");
      await expect(quick.getByRole("link", { name: "工具" })).toHaveAttribute("href", "/tools");
      await expect(quick.getByRole("link", { name: "订阅" })).toHaveAttribute("href", "/subscribe");
    }
    await post.click();
    const target = sheet.getByRole("link", { name: /^问题解答/ });
    if (tap) await target.tap();
    else await target.press("Enter");
    await expect(page).toHaveURL(/\/login\?next=%2Fcommunity%2Fquestion_answers%2Fnew/);
  });
}

test("no scripts required for the example or default post destination", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL, viewport: { width: 320, height: 800 } });
  try {
    await page.goto("/");
    const hero = page.locator("[data-nyatwa-hero]");
    await hero.getByRole("checkbox", { name: "显示标注" }).uncheck();
    await expect(hero.getByText("B 84", { exact: true })).toBeHidden();
    await hero.getByRole("link", { name: "发帖", exact: true }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Fcommunity%2Fidea_sharing%2Fnew/);
  } finally {
    await page.close();
  }
});
