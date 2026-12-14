import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

async function openArticle(page: Page, width: number, story = "complete-research-article", dark = false) {
  await page.setViewportSize({ width, height: width < 768 ? 844 : 980 });
  await page.route("**/*", (route) => ["localhost", "127.0.0.1"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  await page.goto(`/iframe.html?id=community-research-detail--${story}&viewMode=story`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });
  await page.evaluate((mode) => {
    document.documentElement.dataset.wavekbMode = mode;
    document.documentElement.dataset.wavekbTheme = "violet";
  }, dark ? "dark" : "light");
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

async function capture(page: Page, name: string) {
  const output = process.env.POST_READING_CAPTURE_DIR;
  if (output) {
    await page.screenshot({ path: join(output, `${name}.png`), animations: "disabled", fullPage: true });
    await page.screenshot({ path: join(output, `${name}-top.png`), animations: "disabled" });
  }
}

for (const width of [320, 390, 768, 1280, 1440]) {
  test(`case study shows the full figure and both paths at ${width}px`, async ({ page }) => {
    await openArticle(page, width);
    const image = page.getByRole("img", { name: "三段回调的教学示意图" });
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    await expect(image).toHaveCSS("object-fit", "contain");
    const body = page.getByRole("region", { name: "正文观点" });
    const first = await body.getByRole("heading", { name: "首选计数" }).boundingBox();
    const second = await body.getByRole("heading", { name: "备选计数" }).boundingBox();
    expect((await image.boundingBox())!.y).toBeLessThan((await body.boundingBox())!.y);
    if (width < 640) expect(second!.y).toBeGreaterThan(first!.y);
    else expect(second!.x).toBeGreaterThan(first!.x);
    await noOverflow(page);
    if (width === 390 || width === 1440) await capture(page, `post-reading-${width}`);
    const index = page.getByRole("navigation", { name: "帖子导航" });
    if (width >= 1280) {
      expect((await index.boundingBox())!.x + (await index.boundingBox())!.width).toBeLessThan((await body.boundingBox())!.x);
      await expect(index).toHaveCSS("position", "sticky");
      await index.getByRole("link", { name: /回到标题/ }).press("Enter");
      await expect(page.locator("#post-title")).toBeFocused();
    } else {
      await expect(index.getByRole("link", { name: /回到标题/ })).toHaveCount(0);
    }
    for (const [label, target] of [["阅读正文", "#post-body"], ["观点追踪", "#post-review"], ["查看评论", "#post-discussion"]]) {
      await page.getByRole("link", { name: label, exact: true }).press("Enter");
      await expect(page.locator(target)).toBeInViewport();
    }
  });
}

for (const width of [390, 1440]) {
  test(`plain post keeps the author's line breaks and no empty chart at ${width}px`, async ({ page }) => {
    await openArticle(page, width, "plain-article");
    await expect(page.getByRole("link", { name: "查看证据" })).toHaveCount(0);
    await expect(page.locator("#post-review")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "查看评论" })).toHaveAttribute("href", "#post-discussion");
    const paragraph = page.locator("#post-body p").filter({ hasText: "我习惯在图旁边留两行" });
    await expect(paragraph).toHaveCSS("white-space", "pre-wrap");
    expect((await paragraph.textContent())!.split("\n")).toHaveLength(3);
    await noOverflow(page);
    await capture(page, `post-plain-${width}`);
  });
}

test("dark reader keeps gallery controls, captions, and text accessible at 320px and 200% type", async ({ page }) => {
  await openArticle(page, 320, "multiple-images", true);
  await page.addStyleTag({ content: "html {font-size: 200%}" });
  await noOverflow(page);
  await page.getByRole("button", { name: "放大查看：三段回调的教学示意图" }).press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "下一张" })).toBeInViewport();
  await dialog.getByRole("button", { name: "下一张" }).click();
  await expect(dialog).toHaveAccessibleName("转折点复查图");
  await dialog.getByRole("button", { name: "放大", exact: true }).click();
  await expect(dialog.getByText("125%")).toBeVisible();
  await noOverflow(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
