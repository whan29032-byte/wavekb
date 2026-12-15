import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { KnowledgeData } from "@wavekb/knowledge";

// Read-only acceptance against independently compiled source metadata.
const data = JSON.parse(readFileSync(new URL("../../../packages/knowledge/src/knowledge.json", import.meta.url), "utf8")) as KnowledgeData;
const originalId = "elliott-wave-principle-eleventh-edition";
const comparisonId = "elliott-wave-principle-tenth-edition";
const path = `/knowledge/books/${originalId}`;
const book = data.library.books.find((entry) => entry.id === originalId)!;
const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const messages: string[] = [];
  errors.set(page, messages);
  page.on("pageerror", (error) => messages.push(error.message));
});
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]));

async function locatedPage(page: Page, number: number) {
  await expect(page).toHaveURL(new RegExp(`#page-${number}$`));
  const target = page.locator(`#page-${number}`);
  await expect(target).toBeFocused();
  expect(await target.evaluate((element) => {
    const top = element.getBoundingClientRect().top;
    const bottom = Math.max(0, ...[...document.querySelectorAll("header")].filter((header) => ["fixed", "sticky"].includes(getComputedStyle(header).position)).map((header) => header.getBoundingClientRect().bottom));
    return top >= bottom && top < innerHeight / 2;
  })).toBe(true);
}

test("eleventh edition is the main book and the old comparison URL remains available", async ({ page }) => {
  await page.goto("/knowledge/books");
  const shelf = page.getByRole("region", { name: "全部图书", exact: true });
  const entries = shelf.getByRole("list").getByRole("link");
  await expect(entries).toHaveCount(4);
  await expect(entries.nth(0)).toHaveAttribute("href", path);
  await expect(entries.nth(0)).toContainText("核心主书");
  await expect(entries.nth(1)).toHaveAttribute("href", `/knowledge/books/${comparisonId}`);
  await expect(entries.nth(1)).toContainText("第10版补充与版本对照");
  await entries.nth(1).click();
  await expect(page.getByText("117 个已核验 Units", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "本书内容", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "开始阅读", exact: true })).toHaveAttribute("href", "/knowledge/core-full-book");
  await page.goto("/knowledge");
  const search = page.getByRole("region", { name: "搜索全部知识库", exact: true });
  const input = search.getByRole("searchbox", { name: "搜索知识标题和正文" });
  await input.fill("浪二");
  const first = search.getByRole("link").first();
  await expect(first).toHaveAttribute("href", new RegExp(`^${path}#page-[1-9][0-9]*$`));
  await expect(first).toContainText("第11版原书文字层提取 · 未逐页核验");
  await input.fill("名义价格与定值价格应并行检查");
  const oldUnit = search.getByRole("link", { name: /名义价格与定值价格应并行检查/ });
  await expect(oldUnit).toHaveAttribute("href", "/knowledge/unit-ewp-method-nominal-vs-real");
  await expect(oldUnit).toContainText("补充与版本对照 · 第10版");
  await input.fill("词汇表：双重锯齿、等同、平台、推动与驱动");
  const mixed = search.getByRole("link", { name: /词汇表：双重锯齿、等同、平台、推动与驱动/ });
  await expect(mixed).toHaveAttribute("href", "/knowledge/unit-ewp-glossary-283");
  await expect(mixed).toContainText("补充与版本对照 · 第11版 / 第10版");
});

test("all 321 original pages have exact source metadata and no unopened original image is mounted", async ({ page }, testInfo) => {
  const sourceRequests: string[] = [];
  page.on("request", (request) => { if (/\/assets\/source-pages\/page-\d+\.png$/.test(new URL(request.url()).pathname)) sourceRequests.push(request.url()); });
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(book.title);
  await expect(page.getByRole("link", { name: "查看 第11版原书 PDF", exact: true })).toHaveAttribute("href", `/${book.pdf_path}`);
  await expect(page.getByText(/文字来自原书文本层，未逐页人工复核/)).toBeVisible();
  const pages = page.locator("#book-text > div > section[id^=page-]");
  await expect(pages).toHaveCount(321);
  expect(await pages.evaluateAll((entries) => entries.map((entry) => ({
    id: entry.id,
    source: entry.querySelector("[data-original-source-page]")?.getAttribute("data-source-id"),
    edition: entry.querySelector("[data-original-source-page]")?.getAttribute("data-edition"),
    originalPage: entry.querySelector("[data-original-source-page]")?.getAttribute("data-original-source-page"),
  })))).toEqual(book.text_pages.map((entry) => ({ id: `page-${entry.page}`, source: "ewp-11-zh-2021", edition: "11", originalPage: String(entry.page) })));
  await expect(page.locator("[data-original-source-page] img")).toHaveCount(0);
  await expect(page.locator("#book-text img")).toHaveCount(0);
  expect(sourceRequests).toEqual([]);
  await expect(page.locator("#core-chapters")).toHaveCount(0);
  const missing = await page.locator('main a[href^="#"]').evaluateAll((links) => links.filter((link) => !document.getElementById(decodeURIComponent((link as HTMLAnchorElement).hash.slice(1)))).map((link) => link.getAttribute("href")));
  expect(missing).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath("eleventh-main-book.png") });
});

test("the exact eleventh original figure page loads on demand and Viewer returns focus after Escape", async ({ page }, testInfo) => {
  const number = 57;
  const source = book.text_pages[number - 1]!.source_image!;
  await page.goto(`${path}#page-${number}`);
  await locatedPage(page, number);
  const original = page.locator(`[data-original-source-page="${number}"]`);
  await expect(original.locator("img")).toHaveCount(0);
  const summary = original.locator("summary");
  expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(original).toHaveAttribute("open", "");
  const trigger = original.getByRole("button", { name: `放大查看：第11版原书 PDF 第 ${number} 页`, exact: true });
  const image = original.locator("img");
  await original.locator("[data-reading-image]").scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
  expect(new URL((await image.getAttribute("src"))!, page.url()).pathname).toBe(`/${source.asset_path}`);
  await expect(original.locator("figcaption")).toContainText(`第11版原书原页 · PDF 第 ${number} 页 · ewp-11-zh-2021`);
  await original.screenshot({ path: testInfo.outputPath("eleventh-original-page-57.png") });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: `第11版原书 PDF 第 ${number} 页`, exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "关闭图片查看器", exact: true })).toBeFocused();
  expect(new URL((await dialog.locator("img").getAttribute("src"))!, page.url()).pathname).toBe(`/${source.asset_path}`);
  await dialog.getByRole("button", { name: "放大", exact: true }).click();
  await expect(dialog.locator("output")).toHaveText("125%");
  await page.screenshot({ path: testInfo.outputPath("eleventh-original-viewer.png") });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await summary.click();
  await expect(original.locator("img")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("original-book search reaches real text and page controls retain image-only pages", async ({ page }) => {
  await page.goto(path);
  const search = page.getByRole("search", { name: "搜索本书", exact: true });
  await search.getByRole("searchbox", { name: "搜索本书" }).fill("单锯齿形调整浪");
  const result = search.locator('a[href="#page-57"]');
  await expect(result).toContainText("第11版原书 PDF 第 57 页");
  await result.click();
  await locatedPage(page, 57);
  await expect(page.locator("#page-57")).toContainText("牛市中的单锯齿形调整浪");
  expect(new URL(page.url()).searchParams.get("q")).toBe("单锯齿形调整浪");
  await search.getByRole("searchbox", { name: "搜索本书" }).fill("本页无可提取文字");
  await expect(search.getByRole("status")).toContainText("没有找到匹配内容");
  const navigation = page.getByRole("navigation", { name: "本书导航", exact: true });
  await navigation.getByRole("textbox", { name: "跳至页码" }).fill("320");
  await navigation.getByRole("button", { name: "跳转", exact: true }).click();
  await locatedPage(page, 320);
  await expect(page.locator("#page-320")).toContainText("本页无可提取文字，请查看原页。");
  await expect(page.locator('#page-320 [data-original-source-page="320"]')).toHaveCount(1);
  await expect(navigation.getByRole("link", { name: /生成 · 第/ })).toHaveCount(7);
});

test("wedge search and reading mode preserve the original terms and the page 112 correction", async ({ page }) => {
  await page.goto(path);
  const search = page.getByRole("search", { name: "搜索本书" });
  for (const query of ["终结斜纹浪", "终结楔形"]) {
    await search.getByRole("searchbox").fill(query);
    await expect(search.locator('a[href="#page-51"] mark')).toHaveText("终结楔形");
  }
  await search.locator('a[href="#page-51"]').click();
  await locatedPage(page, 51);
  const body = (n: number) => page.locator(`#page-${n} > div`).innerText();
  for (const [n, term] of [[49, "楔形"], [51, "终结楔形"], [54, "引导楔形"], [309, "楔形"]] as const) {
    expect(await body(n)).toContain(term);
  }
  const stale = await page.locator("#book-text [id^=page-]").evaluateAll((pages) => pages
    .filter((entry) => /斜\s*纹/.test((entry as HTMLElement).innerText)).map((entry) => entry.id));
  expect(stale).toEqual([]);
  expect(await body(52)).toContain("下降楔形");
  expect((await body(111)).trimEnd()).toMatch(/引导楔形$/);
  expect((await body(112)).trimStart()).toMatch(/^的浪 2/);
  expect(await body(112)).toContain("浪 3 必须越过浪 1 的终点");
  const note = page.locator("#page-112").getByRole("complementary", { name: "编者校注" });
  await expect(note).toContainText("疑为误植");
  const original = page.getByRole("button", { name: "原换行" });
  const heading = page.locator("#page-51 p > span").filter({ hasText: /^6\.终结/ }).first();
  await heading.evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 138, behavior: "instant" }));
  const top = (await heading.boundingBox())!.y;
  await original.click();
  await expect.poll(async () => Math.abs((await heading.boundingBox())!.y - top)).toBeLessThan(3);
  expect(await body(51)).toContain("终结斜纹浪");
  expect(await body(112)).toContain("浪 3 永远不会运动过浪 1 的终点");
  await original.click();
  expect(await body(112)).not.toContain("永远不会运动过浪 1 的终点");
  await note.getByRole("link", { name: "对照第 44 页" }).click();
  await locatedPage(page, 44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("at 320px and 200% text the editorial note fits and navigation clears the header", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 860 });
  await page.goto(`${path}#page-112`);
  await locatedPage(page, 112);
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const note = page.locator("#page-112 aside");
  await note.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  const bar = page.getByRole("group", { name: "正文排版" });
  await expect(bar).toHaveCSS("position", "static");
  await note.getByRole("link").focus();
  await page.keyboard.press("Enter");
  await locatedPage(page, 44);
});

test("reflow, original breaks and larger type keep the selected page under the toolbar", async ({ page }) => {
  await page.goto(`${path}#page-31`);
  await locatedPage(page, 31);
  const leaf = page.locator("#page-31");
  const line = leaf.locator("p > span").first();
  const controls = page.getByRole("group", { name: "正文排版" });
  await expect(controls).toBeInViewport({ ratio: 1 });
  await expect(line).toHaveCSS("white-space", "normal");
  const top = (await leaf.boundingBox())!.y;
  const size = await line.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  await controls.getByRole("button", { name: "大字" }).click();
  expect(await line.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(size);
  await expect.poll(async () => Math.abs((await leaf.boundingBox())!.y - top)).toBeLessThan(3);
  await controls.getByRole("button", { name: "原换行" }).click();
  await expect(line).toHaveCSS("white-space", "pre-line");
  await expect.poll(async () => Math.abs((await leaf.boundingBox())!.y - top)).toBeLessThan(3);
  await controls.getByRole("button", { name: "大字" }).click();
  await controls.getByRole("button", { name: "原换行" }).click();
  await expect.poll(async () => Math.abs((await leaf.boundingBox())!.y - top)).toBeLessThan(3);
  await controls.getByRole("link", { name: "页码导航" }).click();
  await expect(page.getByRole("navigation", { name: "本书导航" })).toBeFocused();
});

test("390px direct pointer presses on the sticky text controls keep the current page stable", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("link", { name: "从第一章读起" }).click();
  await locatedPage(page, 31);
  const leaf = page.locator("#page-31");
  const top = (await leaf.boundingBox())!.y;
  const bar = page.getByRole("group", { name: "正文排版" });
  expect(top).toBeGreaterThanOrEqual(await bar.evaluate(el => el.getBoundingClientRect().bottom));
  for (const [name, pressed] of [["大字", true], ["原换行", true], ["大字", false], ["原换行", false]] as const) {
    const control = bar.getByRole("button", { name });
    const bounds = (await control.boundingBox())!;
    const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
    // Click the existing screen position without a locator scrolling the sticky bar into view.
    if (testInfo.project.use.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(control).toHaveAttribute("aria-pressed", String(pressed));
    await expect.poll(async () => Math.abs((await leaf.boundingBox())!.y - top)).toBeLessThan(3);
  }
});

test("chapter links use genuine title leaves, follow the reader and retain history", async ({ page }, testInfo) => {
  const mobile = Boolean(testInfo.project.use.hasTouch);
  const width = mobile ? 390 : 1440;
  await page.setViewportSize({ width, height: mobile ? 844 : 900 });
  const captures = process.env.READER_CAPTURE_DIR;
  const capture = async (name: string) => {
    if (captures) await page.screenshot({ path: join(captures, `${name}-${width}.png`), animations: "disabled", scale: "css" });
  };
  const requests: string[] = [];
  page.on("request", request => { if (new URL(request.url()).pathname.endsWith("/library-index")) requests.push(request.url()); });
  await page.goto("/knowledge");
  const shelf = page.getByRole("region", { name: "选择一本书" });
  const recommended = page.getByRole("complementary", { name: "阅读推荐" });
  await expect(shelf.getByRole("link", { name: /封面/ })).toHaveCount(4);
  await expect(recommended.getByRole("link", { name: /第一章/ })).toHaveAttribute("href", `${path}#page-31`);
  await expect(recommended.getByRole("link", { name: /平台形/ })).toHaveAttribute("href", `${path}#page-60`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  if (mobile) expect((await shelf.boundingBox())!.y).toBeLessThan((await recommended.boundingBox())!.y);
  else expect((await shelf.boundingBox())!.x + (await shelf.boundingBox())!.width).toBeLessThan((await recommended.boundingBox())!.x);
  expect(requests).toEqual([]);
  await expect(page.getByRole("searchbox")).toBeEnabled();
  const covers = shelf.getByRole("img", { name: /封面/ });
  if (captures) {
    // Scroll the shelf into view so lazy covers below the mobile fold can start.
    await covers.last().scrollIntoViewIfNeeded();
    await expect.poll(() => covers.evaluateAll(items => items.filter(item => (item as HTMLImageElement).naturalWidth > 0).length)).toBe(4);
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await capture("catalog");
  await shelf.getByRole("link", { name: /封面/ }).first().click();
  const start = page.getByRole("link", { name: "从第一章读起", exact: true });
  await expect(start).toHaveAttribute("href", "#page-31");
  if (captures) await expect.poll(() => page.locator("[data-book-origin] img").evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await capture("book");
  await start.click();
  await locatedPage(page, 31);
  const rail = page.getByRole("navigation", { name: "原书章节" });
  const controls = page.getByRole("group", { name: "正文排版" });
  await expect(controls).toBeInViewport({ ratio: 1 });
  if (mobile) await expect(rail).toHaveCount(0);
  else {
    await expect(rail.getByRole("link", { name: /总体概念/ })).toHaveAttribute("aria-current", "location");
    await expect(rail.getByRole("progressbar")).toHaveAttribute("value", "31");
    expect((await rail.boundingBox())!.x + (await rail.boundingBox())!.width).toBeLessThan((await controls.boundingBox())!.x);
  }
  const startText = page.locator("#page-31 p > span").first();
  expect(await startText.innerText()).toContain("博尔顿做了以下开场白");
  expect((await startText.textContent())!).toContain("博尔顿做\n了以下开场白");
  await controls.getByRole("button", { name: "原换行" }).click();
  expect(await startText.innerText()).toContain("博尔顿做\n了以下开场白");
  await controls.getByRole("button", { name: "原换行" }).click();
  await capture("reader");
  if (mobile) {
    await controls.getByRole("link", { name: "页码导航" }).click();
    await page.getByText("原书目录 · 8 章").click();
  }
  const directory = mobile ? page.getByRole("navigation", { name: "本书导航" }) : rail;
  const chapters = directory.locator("ol a");
  await expect(chapters).toHaveCount(8);
  for (const [index, leaf] of [30, 80, 126, 168, 196, 212, 232, 252].entries()) {
    const text = book.text_pages.find(item => item.page === leaf)!.text.replace(/\s/g, "");
    expect(text.startsWith(`第${"一二三四五六七八"[index]}章`)).toBe(true);
    await expect(chapters.nth(index)).toHaveAttribute("href", `#page-${leaf + 1}`);
    expect((await chapters.nth(index).textContent())?.replace(/\s/g, "")).toContain(text.slice(3));
  }
  await chapters.nth(1).press("Enter");
  await locatedPage(page, 81);
  await expect(page.locator("#page-81 h4")).toContainText("波浪构造准则");
  if (!mobile) {
    await expect(chapters.nth(1)).toHaveAttribute("aria-current", "location");
    await page.locator("#page-169").evaluate(element => element.scrollIntoView({ block: "start", behavior: "instant" }));
    await expect(chapters.nth(3)).toHaveAttribute("aria-current", "location");
    await expect(page).toHaveURL(/#page-81$/);
  }
  await page.goBack();
  if (mobile) await expect(page.locator("#book-navigation")).toBeFocused();
  else await locatedPage(page, 31);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
