import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 1024, 1280, 1440]) {
  test(`course catalog reflows and switches by keyboard at ${width}px`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/iframe.html?id=academy-course-catalog--published-offers&viewMode=story");
    await expect(page.getByRole("heading", { name: "30 天结构课程" })).toBeVisible();
    const cover = page.getByRole("img", { name: "30 天结构课程课程封面" });
    await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const panel = page.getByRole("article");
    expect(await panel.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(Math.ceil((await panel.boundingBox())!.width));
    await page.screenshot({ path: testInfo.outputPath(`course-catalog-${width}.png`), fullPage: true });
    const nextCourse = page.getByRole("button", { name: "下一门课程" });
    await nextCourse.focus();
    await expect(nextCourse).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "90 天进阶复盘" })).toBeVisible();
    await expect(page.getByRole("link", { name: "立即查看并购买" })).toHaveAttribute(
      "href", "/mentors/33333333-3333-4333-8333-333333333333?offer=55555555-5555-4555-8555-555555555555",
    );
    expect(errors).toEqual([]);
  });
}

for (const mode of ["light", "dark"] as const) {
  for (const width of [320, 1440]) {
    test(`grouped course uses the chosen instructor without changing the course at ${width}px in ${mode}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.setViewportSize({ width, height: 950 });
      await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
      await page.addInitScript((appearance) => {
        localStorage.setItem("wavekb:appearance:v1", JSON.stringify(appearance));
      }, { theme: "wave", mode, customColor: "#557fb8" });
      await page.goto("/iframe.html?id=academy-course-catalog--grouped-courses&viewMode=story");
      await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", mode);
      const card = page.getByRole("article");
      const title = card.getByRole("heading", { name: "波浪结构与交易复盘", exact: true });
      const description = card.getByText("用主计数、备选计数和失效条件建立稳定的复盘流程。");
      const cover = card.getByRole("img", { name: "波浪结构与交易复盘课程封面" });
      const picker = card.getByRole("combobox", { name: "授课导师" });
      const checkout = card.getByRole("link", { name: "立即查看并购买" });
      await expect(title).toBeVisible();
      await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      const coverSrc = await cover.getAttribute("src");
      await expect(picker).toHaveValue("44444444-4444-4444-8444-444444444444");
      await expect(checkout).toHaveAttribute("href", "/mentors/33333333-3333-4333-8333-333333333333?offer=44444444-4444-4444-8444-444444444444&course=66666666-6666-4666-8666-666666666666");
      await picker.focus();
      // Native Chromium on macOS opens an OS picker. Keep the keyboard check on Linux CI.
      if (process.platform === "darwin") await picker.selectOption("55555555-5555-4555-8555-555555555555");
      else await picker.press("ArrowDown");
      await expect(picker).toBeFocused();
      await expect(picker).toHaveValue("55555555-5555-4555-8555-555555555555");
      await expect(title).toBeVisible();
      await expect(description).toBeVisible();
      expect(await cover.getAttribute("src")).toBe(coverSrc);
      await expect(card).toHaveCount(1);
      await expect(card.getByText("90 天", { exact: true })).toBeVisible();
      await expect(card.getByText("5 次", { exact: true })).toBeVisible();
      await expect(card.getByText("298 USDT", { exact: true })).toBeVisible();
      await expect(card.getByRole("status")).toContainText("298 USDT");
      await expect(checkout).toHaveAttribute("href", "/mentors/77777777-7777-4777-8777-777777777777?offer=55555555-5555-4555-8555-555555555555&course=66666666-6666-4666-8666-666666666666");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await card.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(Math.ceil((await card.boundingBox())!.width));
      expect((await picker.boundingBox())!.height).toBeGreaterThanOrEqual(44);

      const next = page.getByRole("button", { name: "下一门课程" });
      await next.focus();
      await page.keyboard.press("Enter");
      await expect(card.getByText("暂无可选导师")).toBeVisible();
      await expect(picker).toHaveCount(0);
      await expect(checkout).toHaveCount(0);
      await page.keyboard.press("Enter");
      await expect(card.getByRole("heading", { name: "情景推演练习" })).toBeVisible();
      await expect(card.getByText("林澈", { exact: true })).toBeVisible();
      await expect(picker).toHaveCount(0);
      await expect(checkout).toHaveAttribute("href", "/mentors/33333333-3333-4333-8333-333333333333?offer=aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa&course=99999999-9999-4999-8999-999999999999");
      const previous = page.getByRole("button", { name: "上一门课程" });
      await previous.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await expect(picker).toHaveValue("44444444-4444-4444-8444-444444444444");
      expect(errors).toEqual([]);
    });
  }
}

test("mentor can open the cover editor and preview a saved image", async ({ page }) => {
  await page.goto("/iframe.html?id=academy-mentor-course-management--course-cover-editor&viewMode=story");
  await page.getByRole("button", { name: "编辑 30 天结构课程" }).click();
  await expect(page.getByLabel("课程封面")).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
  await expect(page.getByLabel("目录排序")).toHaveValue("10");
  const cover = page.getByRole("img", { name: "课程封面预览" });
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("a closed or unverified instructor keeps the correct offer without promising checkout", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/iframe.html?id=academy-course-catalog--mixed-availability&viewMode=story");
  const card = page.getByRole("article");
  const picker = card.getByRole("combobox", { name: "授课导师" });
  const offer = card.getByRole("link", { name: "查看方案" });
  const purchase = card.getByRole("link", { name: "立即查看并购买" });
  await expect(card.getByText("该导师暂未开放下单")).toBeVisible();
  await expect(offer).toHaveAttribute("href", "/mentors/33333333-3333-4333-8333-333333333333?offer=44444444-4444-4444-8444-444444444444&course=66666666-6666-4666-8666-666666666666");
  await expect(purchase).toHaveCount(0);
  await picker.selectOption({ index: 1 });
  await expect(card.getByText("请在详情页核实下单状态")).toBeVisible();
  await expect(offer).toHaveAttribute("href", "/mentors/77777777-7777-4777-8777-777777777777?offer=55555555-5555-4555-8555-555555555555&course=66666666-6666-4666-8666-666666666666");
  await expect(purchase).toHaveCount(0);
});

for (const width of [390, 1440]) {
  test(`course picker jumps directly and keeps the current price and target visible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/iframe.html?id=academy-course-catalog--grouped-courses&viewMode=story");
    const picker = page.getByRole("combobox", { name: "选择课程" });
    const panel = page.getByRole("article");
    const checkout = panel.getByRole("link", { name: "立即查看并购买" });
    await expect(checkout).toBeInViewport({ ratio: 1 });
    await expect(panel.getByRole("status")).toContainText("已开放下单");
    await picker.selectOption({ index: 2 });
    await expect(panel.getByRole("heading", { name: "情景推演练习" })).toBeVisible();
    await expect(panel.getByRole("status")).toContainText("58 USDT");
    await expect(checkout).toHaveAttribute("href", /offer=aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa&course=99999999-/);
    await picker.selectOption({ index: 1 });
    await expect(panel.getByText("暂无可选导师")).toBeVisible();
    await expect(checkout).toHaveCount(0);
    await picker.selectOption({ index: 0 });
    await expect(panel.getByRole("status")).toContainText("128 USDT");
    await expect(panel.getByRole("combobox", { name: "授课导师" })).toHaveValue("44444444-4444-4444-8444-444444444444");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("double text leaves space to choose a course and read its terms", async ({ page }) => {
  await page.goto("/iframe.html?id=academy-course-catalog--grouped-courses&viewMode=story");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const picker = page.getByRole("combobox", { name: "选择课程" });
  await expect(picker).toBeVisible();
  for (const width of [320, 390, 640, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    expect((await picker.boundingBox())!.width, `${width}px`).toBeGreaterThanOrEqual(210);
    expect(await page.getByText("服务周期", { exact: true }).evaluate(el =>
      el.getBoundingClientRect().height <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))), `${width}px`).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await picker.selectOption({ index: 2 });
  await expect(page.getByRole("status")).toContainText("58 USDT");
});
