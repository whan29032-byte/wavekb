import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 1280, 1440]) {
  test.describe(`annotating a post at ${width}px`, () => {
    const touch = width < 768;
    test.use({ hasTouch: touch, viewport: { width, height: 900 } });
    test("loads one authorized image and only inserts plain text on request", async ({ page, baseURL }, testInfo) => {
      const origin = new URL(baseURL!).origin;
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const mode = width === 320 || width === 1280 ? "dark" : "light";
      await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
      await page.goto("/iframe.html?id=community-chart-comment--compare-counts&viewMode=story");
      const toggle = page.getByRole("button", { name: "在原图上标注数浪" });
      await toggle.waitFor();
      const form = page.locator("form");
      await expect(form.locator("img")).toHaveCount(0);
      const composer = page.getByRole("textbox", { name: "发表评论" });
      await composer.fill("我想对照前一个高点。");
      await expect(page.getByRole("article")).not.toContainText("22222222-2222");
      await page.getByRole("button", { name: "对照图 1" }).click();
      const canvas = page.getByRole("button", { name: "在转折点练习图上标点" });
      await expect(canvas).toBeEnabled();
      await expect(form.locator("img")).toHaveCount(1);
      await expect(page.getByText(/虚线 · 第 1 条/)).toBeVisible();
      if (touch) {
        await canvas.scrollIntoViewIfNeeded();
        const box = (await canvas.boundingBox())!;
        for (const [x, y] of [[.2, .8], [.35, .32], [.6, .63]]) {
          await page.touchscreen.tap(box.x + x * box.width, box.y + y * box.height);
        }
      } else {
        await canvas.focus();
        for (const [x, y] of [[-3, 3], [2, -5], [2, 3]]) {
          for (let i = 0; i < Math.abs(x); i++) await page.keyboard.press(x < 0 ? "Shift+ArrowLeft" : "Shift+ArrowRight");
          for (let i = 0; i < Math.abs(y); i++) await page.keyboard.press(y < 0 ? "Shift+ArrowUp" : "Shift+ArrowDown");
          await page.keyboard.press("Enter");
        }
      }
      await expect(composer).toHaveValue("我想对照前一个高点。");
      const insert = page.getByRole("button", { name: "插入标注到评论" });
      await expect(insert).toBeEnabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: testInfo.outputPath(`chart-comment-${width}.png`), fullPage: true, animations: "disabled" });
      await insert.click();
      await expect(composer).toBeFocused();
      await expect(composer).toHaveValue(/^我想对照前一个高点。\n【数浪图 [\da-f-]+】 A\(.+?\) B\(.+?\) C\(.+?\)$/);
      await page.getByLabel("选择原图").selectOption({ index: 1 });
      await expect(form.locator("img")).toHaveCount(1);
      await expect(page.getByLabel("对照本页标注")).toHaveCount(0);
      await page.getByRole("button", { name: "收起原图标注" }).click();
      await expect(form.locator("img")).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  });
}
