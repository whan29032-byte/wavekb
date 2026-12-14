import { join } from "node:path";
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
    const raw = hero.getByRole("radio", { name: "原图" });
    const point = hero.getByText("B 84", { exact: true });
    await expect(point).toBeVisible();
    await raw.check();
    await expect(point).toBeHidden();
    await raw.press("ArrowRight");
    await expect(hero.getByRole("radio", { name: "标浪" })).toBeChecked();
    await hero.getByRole("radio", { name: "验证" }).check();
    await expect(hero.getByText("90% 线 · 96")).toBeVisible();
    await expect(point).toBeVisible();
    const post = page.locator("#home-community").getByRole("link", { name: "发帖", exact: true });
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
      await expect(page.getByRole("heading", { name: "公开练习" })).toBeInViewport();
      const quick = page.getByRole("navigation", { name: "首页快捷导航" });
      await expect(quick.getByRole("link")).toHaveText(["知识库", "社区", "工具", "订阅"]);
      await expect(quick.getByRole("link", { name: "社区" })).toHaveAttribute("href", "/community/idea_sharing");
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
    await hero.getByRole("radio", { name: "原图" }).check();
    await expect(hero.getByRole("link", { name: "查规则" })).toHaveAttribute("href", "/knowledge#knowledge-search");
    await expect(hero.getByText("B 84", { exact: true })).toBeHidden();
    await page.locator("#home-community").getByRole("link", { name: "发帖", exact: true }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Fcommunity%2Fidea_sharing%2Fnew/);
  } finally {
    await page.close();
  }
});

for (const width of [390, 960, 1024, 1280, 1440, 1920]) {
  test(`home fits the first screen at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width <= 1280 ? 720 : 900 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const hero = page.locator("[data-nyatwa-hero]");
    const shortcuts = hero.getByRole("navigation", { name: "首页入口" });
    const titleLines = await hero.locator("h1").evaluate(el => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight));
    expect(titleLines).toBeLessThan(1.1);
    await expect(shortcuts).toBeInViewport({ ratio: 1 });
    await expect(hero.getByRole("link", { name: /看完整图解/ })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const output = process.env.HOME_CAPTURE_DIR;
    if (output && !testInfo.project.use.hasTouch) {
      await page.screenshot({ path: join(output, `landing-${width}.png`), scale: "css", animations: "disabled", fullPage: true });
      console.log(width, await page.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        firstQuestionTop: document.getElementById("home-questions")!.getBoundingClientRect().top,
        communityTop: document.getElementById("home-community")!.getBoundingClientRect().top,
      })));
    }
  });
}

test("a saved book resumes on the last chosen page and can be removed", async ({ page }) => {
  const path = "/knowledge/books/elliott-wave-natural-law";
  await page.goto(path + "#page-20");
  await expect(page.locator("#page-20")).toBeFocused();
  const pin = page.getByRole("button", { name: "存到首页", exact: true });
  await pin.click();
  const remove = page.getByRole("button", { name: /已存到首页/ });
  await expect(remove).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("navigation", { name: "第 20 页阅读导航", exact: true }).getByRole("link", { name: "下一页" }).click();
  await expect(page.locator("#page-21")).toBeFocused();
  await page.goto("/");
  const resume = page.getByRole("link", { name: "继续阅读", exact: true });
  await expect(resume).toHaveAttribute("href", path + "#page-21");
  await expect(resume).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("navigation", { name: "我的阅读清单" })).toContainText("第 21 页");
  await resume.click();
  await expect(page.locator("#page-21")).toBeFocused();
  await remove.click();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "我的阅读清单" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "从第一章读起", exact: true })).toBeInViewport();
});

test("tutoring and membership orders keep separate login destinations", async ({ page }) => {
  await page.goto("/");
  const header = page.getByRole("banner");
  if (page.viewportSize()!.width < 960) await header.getByRole("button", { name: "展开主导航" }).click();
  await header.getByRole("link", { name: "我的辅导" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Ftutoring$/);
  await page.goto("/subscribe");
  const orders = page.getByRole("navigation", { name: "我的订单" });
  await expect(orders.getByRole("link", { name: "我的辅导" })).toHaveAttribute("href", "/login?next=%2Ftutoring");
  await expect(orders.getByRole("link", { name: "会员订单" })).toHaveAttribute("href", "/login?next=%2Fmembership%3Fview%3Dorders%23membership-orders");
});

test("the community jump leaves the post control tappable below the menu", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("banner").getByRole("link", { name: "社区", exact: true }).click();
  await expect(page).toHaveURL(/#home-community$/);
  const post = page.locator("#home-community").getByRole("link", { name: "发帖", exact: true });
  const menu = page.getByRole("button", { name: "展开主导航" });
  await expect(post).toBeInViewport({ ratio: 1 });
  await expect(menu).toBeInViewport({ ratio: 1 });
  const menuBox = (await menu.boundingBox())!;
  expect((await post.boundingBox())!.y).toBeGreaterThanOrEqual(menuBox.y + menuBox.height);
  if (process.env.HOME_CAPTURE_DIR && !testInfo.project.use.hasTouch) {
    await page.screenshot({ path: join(process.env.HOME_CAPTURE_DIR, "community-390.png"), animations: "disabled", scale: "css" });
  }
  if (testInfo.project.use.hasTouch) await post.tap();
  else await post.click();
  await expect(page.getByRole("dialog", { name: "选择发帖板块" })).toBeVisible();
});

test("the unpinned home book opens the first chapter in the eleventh edition", async ({ page }) => {
  await page.goto("/");
  const read = page.getByRole("link", { name: "从第一章读起", exact: true });
  await expect(read).toHaveAttribute("href", "/knowledge/books/elliott-wave-principle-eleventh-edition#page-31");
  await read.click();
  await expect(page).toHaveURL(/eleventh-edition#page-31$/);
  await expect(page.locator("#page-31")).toBeInViewport();
  await expect(page.locator("#page-31")).toBeFocused();
});
