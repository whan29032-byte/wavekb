import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";

const article = "/knowledge/unit-ewp-method-nominal-vs-real";
const exampleWidths = [1440, 1280, 768, 390, 320] as const;

function luminance(rgb: readonly number[]) {
  return rgb.reduce((sum, value, index) => {
    const s = value / 255;
    return sum + [0.2126, 0.7152, 0.0722][index] * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
  }, 0);
}

async function minimumContrastOverImage(page: Page, text: Locator) {
  const foreground = await text.evaluate((el) => {
    const context = document.createElement("canvas").getContext("2d")!;
    context.fillStyle = getComputedStyle(el).color;
    context.fillRect(0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  });
  const box = await text.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const { x, y, width, height } = range.getBoundingClientRect();
    return { x, y, width, height };
  });
  const x = Math.ceil(box.x), y = Math.ceil(box.y);
  const inlineColor = await text.evaluate((el) => {
    const original = el.style.color;
    el.style.color = "transparent";
    return original;
  });
  try {
    const bytes = await page.screenshot({
      animations: "disabled",
      clip: { x, y, width: Math.floor(box.x + box.width) - x, height: Math.floor(box.y + box.height) - y },
    });
    const pixels = await sharp(bytes).resize(32, 6, { fit: "fill" }).removeAlpha().raw().toBuffer();
    const front = luminance(foreground);
    let minimum = Infinity;
    for (let i = 0; i < pixels.length; i += 3) {
      const back = luminance([pixels[i], pixels[i + 1], pixels[i + 2]]);
      minimum = Math.min(minimum, (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05));
    }
    return minimum;
  } finally {
    await text.evaluate((el, color) => { el.style.color = color; }, inlineColor);
  }
}

for (const width of exampleWidths) {
  for (const mode of ["dark", "light"] as const) {
    for (const example of ["home", "article"] as const) {
      test(`${example} uses Academy ${mode} surfaces at ${width}px`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width, height: 900 });
        await page.addInitScript((mode) => localStorage.setItem("wavekb:appearance:v1", JSON.stringify({ mode, theme: "wave" })), mode);
        await page.goto(example === "home" ? "/" : article);
        const main = page.getByRole("main");
        await expect(main).toHaveCount(1);
        const skipTarget = page.locator("#wavekb-main");
        await expect(skipTarget).toHaveAttribute("tabindex", "-1");
        await expect(skipTarget.getByRole("main")).toHaveCount(1);
        await expect(page.getByRole("link", { name: "跳到主要内容" })).toHaveAttribute("href", "#wavekb-main");
        await expect(page.locator("html")).toHaveCSS("color-scheme", mode);
        if (example === "home") {
          await expect(main).toHaveClass(/\bnyatwa-landing\b/);
          const hero = main.locator("[data-nyatwa-hero]");
          await expect(hero.getByRole("heading", { level: 1, name: "艾略特波浪理论社区", exact: true })).toBeVisible();
          await expect(hero.getByRole("link", { name: "逛社区", exact: true })).toBeInViewport();
          await expect(main.getByRole("navigation", { name: "社区板块", exact: true }).getByRole("link")).toHaveCount(4);
        } else {
          await expect(main).toHaveAttribute("data-academy-variant", "reading");
          await expect(main.getByRole("heading", { level: 1 })).toHaveText("名义价格与定值价格应并行检查");
          await expect(main.getByRole("link", { name: "返回知识库" })).toHaveAttribute("href", "/knowledge");
          await expect(main.getByRole("navigation", { name: "相关知识" }).locator('a[href="/knowledge/unit-ewp-method-scale"]')).toBeVisible();
          await expect(main.locator(".academy-page-shell__landscape")).toHaveCount(0);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (example === "article" && width >= 1024 && mode === "light") {
          const navigation = page.getByRole("navigation", { name: "主导航", exact: true });
          await expect(navigation.getByRole("link", { name: "知识库", exact: true })).toHaveAttribute("href", "/knowledge");
        }
        const output = process.env.ACADEMY_SITEWIDE_CAPTURE_DIR;
        if (output) {
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({
            path: join(output, testInfo.project.name, `academy-${example}-${mode}-${width}.png`),
            animations: "disabled",
            fullPage: example === "home",
          });
        }
      });
    }
  }
}

for (const width of [390, 1440]) {
  test(`home loads one responsive local landscape at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const homeOrigin = new URL("/", test.info().project.use.baseURL).origin;
    const forbiddenRequests: string[] = [];
    const sceneResponses: { url: URL; status: number }[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      const source = new URL(url.searchParams.get("url") || url.pathname, url);
      const externalFont = request.resourceType() === "font" && (source.origin !== homeOrigin || url.origin !== homeOrigin);
      const retiredIllustration = /^\/images\/nyatwa\/(?:hero|menu)-[^/]+\.webp$/.test(source.pathname);
      if (/(^|\.)nyatwa\.com$/.test(source.hostname) || /\/research-ocean(?:-mobile)?\.webp$/.test(source.pathname) || externalFont || retiredIllustration) {
        forbiddenRequests.push(source.href);
      }
    });
    page.on("response", (response) => {
      const url = new URL(response.url());
      const source = new URL(url.searchParams.get("url") || url.pathname, url);
      if (/^\/images\/(?:nyatwa\/cloud-[^/]+|academy\/academy-city-landscape)\.webp$/.test(source.pathname)) {
        sceneResponses.push({ url: source, status: response.status() });
      }
    });
    await page.goto("/");
    const hero = page.locator("[data-nyatwa-hero]");
    await expect(hero).toBeVisible();
    for (const glyph of ["library", "search", "analysis", ...(width < 960 ? ["discussion", "mentor"] : [])]) {
      // The navigation and chart use the original glyphs as functional cues.
      await expect(hero.locator(`[data-home-glyph="${glyph}"]:visible`)).toBeVisible();
    }
    await page.getByRole("button", { name: "展开主导航", exact: true }).click();
    const menu = page.getByRole("dialog", { name: "网站导航", exact: true });
    await expect(menu).toBeVisible();
    await expect(menu.locator("[data-home-glyph]")).toHaveCount(3);
    await expect.poll(() => sceneResponses.map(({ url }) => url.pathname)).toEqual([
      width >= 960 ? "/images/academy/academy-city-landscape.webp" : "/images/nyatwa/cloud-3-mobile.webp",
    ]);
    const origin = new URL(page.url()).origin;
    for (const { url, status } of sceneResponses) {
      expect(url.origin).toBe(origin);
      expect(status).toBe(200);
    }
    expect(forbiddenRequests).toEqual([]);
  });
}

test("reading skip link moves keyboard focus to the wrapper around the only main landmark", async ({ page }) => {
  await page.goto(article);
  const skipLink = page.getByRole("link", { name: "跳到主要内容" });
  const main = page.getByRole("main");
  await expect(main).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("#wavekb-main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(main.locator(":focus")).toHaveCount(1);
});

for (const viewport of [{ width: 1440, height: 768 }, { width: 320, height: 600 }]) {
  test(`appearance menu is usable without moving focus at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(viewport.width >= 1024 ? "/courses" : "/");
    const dialog = page.getByRole("dialog", { name: "网站导航", exact: true });
    if (viewport.width < 1024) {
      await page.getByRole("button", { name: "展开主导航", exact: true }).press("Enter");
      await expect(dialog).toBeVisible();
    }
    const trigger = page.getByRole("button", { name: "网站外观", exact: true });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("region", { name: "网站外观设置", exact: true });
    await expect(menu).toBeFocused();
    const light = menu.getByRole("button", { name: "明亮", exact: true });
    await expect(light).toBeInViewport({ ratio: .95 });
    await light.click();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    if (viewport.width < 1024) await expect(dialog).toBeVisible();
  });
}

test("article references remain usable when content scale is doubled", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(article);
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toBeVisible();
  await expect(page.getByRole("link", { name: "返回知识库" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("subscriptions stay in reach from both menus at 320px with 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  for (const path of ["/", article]) {
    await page.goto(path);
    await page.addStyleTag({ content: "html { font-size: 200%; }" });
    const header = page.getByRole("banner");
    const trigger = header.getByRole("button", { name: "展开主导航", exact: true, includeHidden: true });
    await trigger.press("Enter");
    const menu = path === "/" ? page.getByRole("dialog", { name: "网站导航" }) : header.getByRole("navigation", { name: "移动主导航" });
    const first = menu.getByRole("link", { name: "知识库", exact: true });
    const subscription = menu.getByRole("link", { name: "订阅", exact: true });
    await expect(first).toBeFocused();
    for (const name of ["社区", "工具", "订阅"]) {
      await page.keyboard.press("Tab");
      await expect(menu.getByRole("link", { name, exact: true })).toBeFocused();
    }
    await expect(subscription).toHaveAttribute("href", "/subscribe");
    await expect(subscription).toBeInViewport({ ratio: .95 });
    expect(await menu.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
});

test("home header and title reflow at 320px with 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const header = page.getByRole("banner");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toBeVisible();
  await expect(header.getByRole("button", { name: "展开主导航" })).toBeVisible();
  const headerBox = (await header.boundingBox())!;
  const titleBox = (await title.boundingBox())!;
  expect(titleBox.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(await title.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = [...range.getClientRects()].filter(({ width }) => width > 0);
    return lines.length > 0 && lines.every(({ left, right }) => left >= 0 && right <= window.innerWidth);
  })).toBe(true);
  const browse = page.getByRole("link", { name: "逛社区", exact: true });
  await browse.focus();
  await expect(browse).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#home-community$/);
});

for (const mode of ["light", "dark"] as const) {
  for (const width of [390, 960, 1440]) {
    test(`home hero text and action meet rendered contrast thresholds in ${mode} mode at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((mode) => localStorage.setItem("wavekb:appearance:v1", JSON.stringify({ mode })), mode);
      await page.goto("/");
      await page.evaluate(() => document.fonts.ready);
      const hero = page.locator("[data-nyatwa-hero]");
      const title = hero.getByRole("heading", { level: 1 });
      const action = hero.getByRole("link", { name: "逛社区", exact: true }).getByText("逛社区", { exact: true });
      const read = hero.getByRole("link", { name: "读原书", exact: true }).getByText("读原书", { exact: true });
      const targets = [
        [title, 3],
        [hero.getByText(/^同一张走势图，你从哪儿开始数？/), 4.5],
        [action, 4.5],
        [read, 4.5],
        [hero.getByText("查规则", { exact: true }), 4.5],
        [hero.getByText("我的辅导", { exact: true }), 4.5],
      ] as const;
      for (const [target, threshold] of targets) {
        const ratio = await minimumContrastOverImage(page, target);
        expect(ratio, await target.textContent() ?? "").toBeGreaterThanOrEqual(threshold);
      }
    });
  }
}

const destinations = [["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"], ["订阅", "/subscribe"]] as const;

async function expectPublicNavigation(navigation: Locator) {
  await expect(navigation.getByRole("link")).toHaveText(destinations.map(([label]) => label));
  for (const [label, href] of destinations) {
    await expect(navigation.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
  }
}

test("courses stay inside subscriptions with the same desktop top navigation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const header = page.getByRole("banner");
  const navigation = header.getByRole("navigation", { name: "主导航", exact: true });
  const main = page.locator("#wavekb-main");
  await expect(header).toHaveAttribute("data-academy-chrome", "landing");
  await expect(main).toHaveCSS("margin-left", "0px");

  await header.getByRole("button", { name: "展开主导航", exact: true }).click();
  const homeNavigation = page.getByRole("dialog", { name: "网站导航", exact: true }).getByRole("navigation", { name: "主导航", exact: true });
  await homeNavigation.getByRole("link", { name: "订阅", exact: true }).click();
  await expect(page).toHaveURL(/\/subscribe$/);
  const sections = main.getByRole("navigation", { name: "订阅内容" });
  await expect(sections.getByRole("link")).toHaveText(["会员方案", "导师辅导", "课程"]);
  await sections.getByRole("link", { name: "课程", exact: true }).click();
  await expect(page).toHaveURL(/\/subscribe\?tab=courses$/);
  await expect(sections.locator('a[aria-current="page"]')).toHaveText("课程");
  await expect(header).toHaveAttribute("data-academy-chrome", "top");
  await expect(header).toHaveCSS("position", "sticky");
  await expect(main).toHaveCSS("margin-left", "0px");
  await expect(main.getByRole("navigation", { name: "学园入口", exact: true })).toHaveCount(0);
  await expectPublicNavigation(navigation);
  const subscription = navigation.getByRole("link", { name: "订阅", exact: true });
  await expect(subscription).toHaveAttribute("aria-current", "page");
  await subscription.click();
  await expect(page).toHaveURL(/\/subscribe$/);
  await expectPublicNavigation(navigation);
  await expect(navigation.getByRole("button")).toHaveCount(0);
  await expect(subscription).toHaveAttribute("aria-current", "page");
  await expect(sections.locator('a[aria-current="page"]')).toHaveText("会员方案");
  await navigation.getByRole("link", { name: "知识库", exact: true }).click();
  await expect(page).toHaveURL(/\/knowledge$/);
  await expect(header).toHaveAttribute("data-academy-chrome", "top");
  await expect(main).toHaveCSS("margin-left", "0px");
  await navigation.getByRole("link", { name: "工具", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(subscription).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/subscribe$/);
  for (const path of [article, "/membership/plans", "/mentors", "/courses", "/membership"]) {
    await page.goto(path);
    await expect(header).toHaveAttribute("data-academy-chrome", "top");
    await expect(header).toHaveCSS("position", "sticky");
    await expect(main).toHaveCSS("margin-left", "0px");
    if (path === "/membership/plans" || path === "/mentors" || path === "/courses") {
      await expectPublicNavigation(navigation);
      await expect(subscription).toHaveAttribute("aria-current", "location");
      await expect(navigation.locator("[aria-current]")).toHaveCount(1);
    }
  }
});

test("the legacy course page keeps the mobile subscription menu and all three sections", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/courses");
  const header = page.getByRole("banner");
  await expect(header).toHaveCSS("position", "sticky");
  await expect(page.locator("#wavekb-main")).toHaveCSS("margin-left", "0px");
  await expect(header.getByRole("navigation", { name: "主导航", exact: true })).toBeHidden();
  const trigger = header.getByRole("button", { name: "展开主导航" });
  await trigger.click();
  const navigation = header.getByRole("navigation", { name: "移动主导航", exact: true });
  await expectPublicNavigation(navigation);
  await expect(navigation.getByRole("link", { name: "订阅", exact: true })).toHaveAttribute("aria-current", "location");
  await expect(navigation.locator("[aria-current]")).toHaveCount(1);
  await expect(navigation.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page.getByRole("main").getByRole("navigation", { name: "学园入口" })).toHaveCount(0);
  const sections = page.getByRole("navigation", { name: "订阅内容" });
  await expect(sections.getByRole("link")).toHaveText(["会员方案", "导师辅导", "课程"]);
  await expect(sections.locator('a[aria-current="page"]')).toHaveText("课程");
  await expect(page.getByRole("link", { name: "我的课程与辅导", exact: true })).toHaveAttribute("href", "/login?next=%2Ftutoring");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await sections.getByRole("link", { name: "会员方案" }).click();
  await expect(page).toHaveURL(/\/subscribe$/);
  await expect(sections.locator('a[aria-current="page"]')).toHaveText("会员方案");
  await sections.getByRole("link", { name: "导师辅导" }).click();
  await expect(page).toHaveURL(/\/subscribe\?tab=mentors$/);
  await expect(sections.getByRole("link", { name: "导师辅导" })).toHaveAttribute("aria-current", "page");
  await trigger.click();
  await expect(navigation.getByRole("link", { name: "订阅" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await page.goto(article);
  await trigger.click();
  await navigation.getByRole("link", { name: "订阅", exact: true }).click();
  await expect(page).toHaveURL(/\/subscribe$/);
  await expect(navigation).toBeHidden();
});
