import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";

const article = "/knowledge/unit-ewp-method-nominal-vs-real";
const exampleWidths = [1440, 768, 390, 320] as const;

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
  const box = (await text.boundingBox())!;
  const x = Math.ceil(box.x), y = Math.ceil(box.y);
  const inlineColor = await text.evaluate((el) => {
    const original = el.style.color;
    el.style.color = "transparent";
    return original;
  });
  try {
    const bytes = await page.screenshot({ clip: { x, y, width: Math.floor(box.x + box.width) - x, height: Math.floor(box.y + box.height) - y } });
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
      test(`${example} uses Academy ${mode} surfaces at ${width}px`, async ({ page }) => {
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
        await expect(main).toHaveAttribute("data-academy-variant", example === "home" ? "display" : "reading");
        if (example === "home") {
          await expect(main.getByRole("heading", { level: 1 })).toHaveText("大约2000年前，有个人说过一些话，其真理响彻了几个世纪：");
          await expect(main.locator("q")).toContainText("日光之下并无新事。");
          await expect(main.getByRole("complementary", { name: "社区板块" }).getByRole("link")).toHaveCount(4);
          await expect(main.locator(".academy-page-shell__landscape")).toHaveCSS("background-image", /academy-city-landscape\.png/);
        } else {
          await expect(main.getByRole("heading", { level: 1 })).toHaveText("名义价格与定值价格应并行检查");
          await expect(main.getByRole("link", { name: "返回知识库" })).toHaveAttribute("href", "/knowledge");
          await expect(main.getByRole("region", { name: "相关知识" }).locator('a[href="/knowledge/unit-ewp-method-scale"]')).toBeVisible();
          await expect(main.locator(".academy-page-shell__landscape")).toHaveCount(0);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (width >= 1024 && mode === "light") {
          const navigation = page.getByRole("navigation", { name: "主导航", exact: true });
          await expect(navigation.getByRole("link", { name: "知识库", exact: true })).toHaveAttribute("href", "/knowledge");
        }
        const output = process.env.ACADEMY_SITEWIDE_CAPTURE_DIR;
        if (output) {
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: join(output, `academy-${example}-${mode}-${width}.png`), animations: "disabled" });
        }
      });
    }
  }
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
  await expect(main.getByRole("link", { name: "返回知识库" })).toBeFocused();
});

for (const viewport of [{ width: 1440, height: 768 }, { width: 320, height: 600 }]) {
  test(`appearance menu is usable without moving focus at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(viewport.width >= 1024 ? "/courses" : "/");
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

test("light home copy and section labels stay readable over the lake", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("wavekb:appearance:v1", JSON.stringify({ mode: "light" })));
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const targets = [
    page.getByText("Wave theory research", { exact: true }),
    page.getByRole("main").locator("q"),
    page.getByRole("heading", { name: "社区板块", exact: true }),
  ];
  for (const target of targets) {
    expect(await minimumContrastOverImage(page, target), await target.textContent() ?? "").toBeGreaterThanOrEqual(4.5);
  }
});

test("only the course page uses a desktop sidebar, including after navigation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const header = page.getByRole("banner");
  const navigation = header.getByRole("navigation", { name: "主导航", exact: true });
  const main = page.locator("#wavekb-main");
  await expect(header).toHaveAttribute("data-academy-chrome", "top");
  await expect(header).toHaveCSS("position", "sticky");
  await expect(main).toHaveCSS("margin-left", "0px");

  await expect(navigation.getByRole("link")).toHaveText(["知识库", "社区", "工具", "订阅"]);
  await navigation.getByRole("link", { name: "订阅", exact: true }).click();
  await expect(page).toHaveURL(/\/courses$/);
  await expect(header).toHaveAttribute("data-academy-chrome", "courses");
  await expect(header).toHaveCSS("position", "fixed");
  await expect(main).toHaveCSS("margin-left", "288px");
  await expect(main.getByRole("navigation", { name: "学园入口", exact: true })).toBeHidden();

  await expect(navigation.getByRole("link")).toHaveText(["订阅", "课程", "导师", "工具", "我的会员"]);
  for (const [label, href] of [["订阅", "/membership/plans"], ["课程", "/courses"], ["导师", "/mentors"], ["工具", "/tools"], ["我的会员", "/membership"]] as const) {
    await expect(navigation.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
  }
  await expect(navigation.getByRole("link", { name: "课程", exact: true })).toHaveAttribute("aria-current", "page");
  await navigation.getByRole("link", { name: "订阅", exact: true }).click();
  await expect(page).toHaveURL(/\/membership\/plans$/);
  await expect(navigation.getByRole("link")).toHaveText(["知识库", "社区", "工具", "订阅"]);
  await expect(navigation.getByRole("link", { name: "订阅", exact: true })).toHaveAttribute("href", "/courses");
  await expect(navigation.getByRole("link", { name: "订阅", exact: true })).toHaveAttribute("aria-current", "location");
  await navigation.getByRole("link", { name: "知识库", exact: true }).click();
  await expect(page).toHaveURL(/\/knowledge$/);
  await expect(header).toHaveAttribute("data-academy-chrome", "top");
  await expect(main).toHaveCSS("margin-left", "0px");
  for (const path of [article, "/membership/plans", "/mentors", "/membership"]) {
    await page.goto(path);
    await expect(header).toHaveAttribute("data-academy-chrome", "top");
    await expect(header).toHaveCSS("position", "sticky");
    await expect(main).toHaveCSS("margin-left", "0px");
  }
});

test("courses keeps the four public links and exposes course destinations in mobile content", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/courses");
  const header = page.getByRole("banner");
  await expect(header).toHaveCSS("position", "sticky");
  await expect(page.locator("#wavekb-main")).toHaveCSS("margin-left", "0px");
  await expect(header.getByRole("navigation", { name: "主导航", exact: true })).toBeHidden();
  const trigger = header.getByRole("button", { name: "展开主导航" });
  await trigger.click();
  const navigation = header.getByRole("navigation", { name: "移动主导航", exact: true });
  await expect(navigation.getByRole("link")).toHaveText(["知识库", "社区", "工具", "订阅"]);
  for (const [label, href] of [["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"], ["订阅", "/courses"]] as const) {
    await expect(navigation.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
  }
  const subscription = navigation.getByRole("link", { name: "订阅", exact: true });
  await expect(subscription).toHaveAttribute("aria-current", "page");
  await expect(navigation.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await expect(trigger).toBeFocused();
  const entrances = page.getByRole("main").getByRole("navigation", { name: "学园入口", exact: true });
  await expect(entrances).toBeVisible();
  const plans = entrances.getByRole("link", { name: "订阅方案", exact: true });
  await expect(plans).toHaveAttribute("href", "/membership/plans");
  await expect(entrances.getByRole("link", { name: "导师目录", exact: true })).toHaveAttribute("href", "/mentors");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await plans.click();
  await expect(page).toHaveURL(/\/membership\/plans$/);
});
