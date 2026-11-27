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

test("mentor can open the cover editor and preview a saved image", async ({ page }) => {
  await page.goto("/iframe.html?id=academy-mentor-course-management--course-cover-editor&viewMode=story");
  await page.getByRole("button", { name: "编辑 30 天结构课程" }).click();
  await expect(page.getByLabel("课程封面")).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
  await expect(page.getByLabel("目录排序")).toHaveValue("10");
  const cover = page.getByRole("img", { name: "课程封面预览" });
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});
