import { expect, test } from "@playwright/test";

test("the bookcase uses the Academy night scene, shared serif title and action color", async ({ page }) => {
  await page.goto("/");
  const hero = page.locator("[data-nyatwa-hero]");
  const font = await hero.getByRole("heading", { level: 1 }).evaluate((element) => getComputedStyle(element).fontFamily);
  const palette = await hero.evaluate((element) => {
    const swatch = document.createElement("div");
    swatch.style.background = "var(--shelf-background) var(--showcase-action)";
    element.append(swatch);
    const { backgroundImage, backgroundColor } = getComputedStyle(swatch);
    swatch.remove();
    return { backgroundImage, backgroundColor };
  });

  await page.goto("/knowledge/books");
  const shelf = page.getByRole("region", { name: "立体书架", exact: true });
  await expect(shelf.locator("[data-book-camera]")).toHaveCSS("background-image", palette.backgroundImage);
  await expect(shelf.getByRole("group", { name: "选择图书" }).getByRole("button", { pressed: true })).toHaveCSS("font-family", font);
  const scene = await shelf.locator("[data-book-shelf]").evaluate((el) => getComputedStyle(el, "::before").backgroundImage);
  expect(scene).toContain("academy-city-landscape.webp");
  const launch = shelf.getByRole("button", { name: "翻开试读", exact: true });
  await expect(launch).toHaveCSS("background-color", palette.backgroundColor);
  await expect(launch).toHaveCSS("border-radius", "999px");
});

test("the bookcase responds to desk scroll and drag, then opens and turns actual source pages", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/knowledge/books");
  const shelf = page.getByRole("region", { name: "立体书架", exact: true });
  const launch = shelf.getByRole("button", { name: "翻开试读", exact: true });
  const titles = shelf.getByRole("group", { name: "选择图书", exact: true });
  const selected = titles.locator('[aria-pressed="true"]');
  await expect(selected).toContainText("原书第11版");
  await expect(launch).toBeInViewport({ ratio: .95 });
  await expect(page.locator("[data-book-spread]")).toHaveCount(0);

  await page.evaluate(() => window.scrollTo(0, 620));
  await expect(shelf.locator('[data-scroll-spines="true"]')).toHaveCount(1);
  const books = shelf.locator("[data-book-shelf]");
  const area = (await books.boundingBox())!;
  await page.mouse.move(area.x + area.width * .55, area.y + area.height * .5);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * .3, area.y + area.height * .5, { steps: 8 });
  await page.mouse.up();
  await expect(selected).toContainText("第10版");
  await selected.press("ArrowLeft");
  await expect(selected).toContainText("原书第11版");

  await launch.click();
  const preview = page.getByRole("dialog", { name: /原书第11版/ });
  await expect(preview.getByRole("img", { name: "第 2 页", exact: true })).toBeVisible();
  await expect(preview.locator("[data-book-hinge]")).toHaveCSS("animation-duration", "0.78s");
  await preview.getByRole("button", { name: "向后翻页", exact: true }).click();
  const leaf = preview.locator('[data-forward="true"]');
  await expect(leaf).toHaveCSS("animation-duration", "0.72s");
  await expect(preview.getByRole("status")).toHaveText("第 4 页 / 第 5 页");
  await expect(preview.getByRole("link", { name: "阅读正文", exact: true })).toHaveAttribute("href", /#page-4$/);
  await page.keyboard.press("ArrowLeft");
  await expect(preview.getByRole("status")).toHaveText("第 2 页 / 第 3 页");
  await page.keyboard.press("Escape");
  await expect(preview).toBeHidden();
  await expect(launch).toBeFocused();
});

test("a book's direct detail opens its own preview at 320px and 200% text with reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/knowledge/books/elliott-wave-natural-law");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await expect(page.getByRole("link", { name: "开始网页阅读", exact: true })).toHaveAttribute("href", "#book-text");
  await expect(page.getByRole("link", { name: "查看 学园都市蒸馏 PDF", exact: true })).toHaveAttribute("href", /elliott-wave-natural-law-distilled\.pdf$/);
  await page.getByRole("button", { name: "翻开试读", exact: true }).click();
  const preview = page.getByRole("dialog", { name: /自然法则/ });
  await expect(preview.locator("[data-book-hinge]")).toHaveCount(0);
  await expect(preview.getByRole("status")).toHaveText("第 1 页");
  await preview.getByRole("button", { name: "向后翻页", exact: true }).click();
  await expect(preview.getByRole("status")).toHaveText("第 2 页");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await preview.getByRole("link", { name: "阅读正文", exact: true }).click();
  await expect(page).toHaveURL(/elliott-wave-natural-law#page-2$/);
  await expect(page.locator("#page-2")).toBeFocused();
});

test("the full source book reads beyond six pages and the touch jump reaches its last spread", async ({ page, request }) => {
  const spreadPath = "/api/knowledge/books/elliott-wave-principle-eleventh-edition/spread/";
  const fetched = new Set<number>();
  page.on("request", (entry) => {
    const path = new URL(entry.url()).pathname;
    if (path.startsWith(spreadPath)) fetched.add(Number(path.slice(spreadPath.length)));
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/knowledge/books");
  const stage = page.getByRole("region", { name: "立体书架", exact: true });
  await expect(stage.getByRole("button", { name: "翻开试读", exact: true })).toBeVisible();
  expect(fetched.size).toBe(0);
  await stage.getByRole("button", { name: "翻开试读", exact: true }).click();
  const preview = page.getByRole("dialog", { name: /原书第11版/ });
  await expect(preview.getByRole("status")).toHaveText("第 2 页");
  const sheet = preview.locator("[data-book-spread]");
  await expect(sheet.getByRole("img")).toHaveCount(1);
  const initial = (await sheet.boundingBox())!.width;
  expect(initial).toBeGreaterThanOrEqual(340);
  const zoom = preview.getByRole("button", { name: "放大书页" });
  await zoom.click();
  expect((await sheet.boundingBox())!.width).toBeGreaterThan(initial * 1.5);
  await sheet.click({ position: { x: 280, y: 100 } });
  await expect(preview.getByRole("status")).toHaveText("第 2 页");
  await expect(zoom).toBeInViewport({ ratio: 1 });
  await zoom.click();
  for (const label of ["第 3 页", "第 4 页", "第 5 页", "第 6 页", "第 7 页", "第 8 页"]) {
    await preview.getByRole("button", { name: "向后翻页", exact: true }).click();
    await expect(preview.getByRole("status").filter({ hasText: label })).toBeVisible();
  }
  expect(fetched.has(3)).toBe(true);

  await preview.getByLabel(/^跳转页/).click();
  await preview.getByRole("spinbutton", { name: "跳到第几页" }).fill("321");
  await preview.getByRole("button", { name: "跳转", exact: true }).click();
  await expect(preview.getByRole("status").filter({ hasText: "第 321 页" })).toBeVisible();
  await expect(preview.getByRole("button", { name: "向后翻页", exact: true })).toHaveAttribute("aria-disabled", "true");
  await expect(preview.getByLabel(/^跳转页/)).toBeFocused();

  await expect(preview.getByRole("link", { name: "阅读正文" })).toHaveAttribute("href", /#page-321$/);
  await page.keyboard.press("ArrowLeft");
  await expect(preview.getByRole("status")).toHaveText("第 320 页");
  await page.keyboard.press("ArrowLeft");
  await expect(preview.getByRole("status")).toHaveText("第 319 页");
  await page.keyboard.press("Home");
  await expect(preview.getByRole("status")).toHaveText("第 2 页");
  await page.keyboard.press("Escape");
  await expect(preview).toBeHidden();
  await expect(stage.getByRole("button", { name: "翻开试读" })).toBeFocused();

  const finalSpread = await request.get(spreadPath + "159");
  expect(finalSpread.status()).toBe(200);
  expect((await finalSpread.json()).pages.map((entry: { label: string }) => entry.label)).toEqual(["第 320 页", "第 321 页"]);
  expect((await request.get(spreadPath + "160")).status()).toBe(404);
});

test("reading the right leaf from a detail preview preserves the selected page and keyboard position", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/knowledge/books/elliott-wave-principle-eleventh-edition#page-31");
  await expect(page.locator("#page-31")).toBeFocused();
  const launch = page.getByRole("button", { name: "翻开试读" });
  await launch.click();
  const preview = page.getByRole("dialog", { name: /原书第11版/ });
  await preview.getByLabel(/^跳转页/).click();
  await preview.getByRole("spinbutton", { name: "跳到第几页" }).fill("57");
  await preview.getByRole("button", { name: "跳转", exact: true }).click();
  await expect(preview.getByRole("status")).toHaveText("第 57 页");
  await preview.getByRole("link", { name: "阅读正文" }).click();
  await expect(page).toHaveURL(/eleventh-edition#page-57$/);
  await expect(page.locator("#page-57")).toBeInViewport();
  await expect(page.locator("#page-57")).toBeFocused();
});
