import { expect, test } from "@playwright/test";
import sharp from "sharp";

for (const width of [320, 390, 1280]) {
  test(`reply and attach multiple images without losing a draft at ${width}px`, async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    const unexpected: string[] = [];
    await page.route("**/*", (route) => {
      const req = route.request();
      if (new URL(req.url()).origin === origin && req.method() === "GET") return route.continue();
      unexpected.push(req.method());
      return route.abort();
    });
    await page.setViewportSize({ width, height: 920 });
    await page.goto("/iframe.html?id=community-chart-comment--compare-counts&viewMode=story");
    const editor = page.getByRole("textbox", { name: "发表评论" });
    await editor.waitFor();
    if (width === 320) await page.addStyleTag({ content: "html{font-size:200%}" });
    await editor.fill("这里有两个高点，我会对照这两张图来看。");
    const reply = page.getByRole("button", { name: "回复", exact: true });
    await reply.press("Enter");
    await expect(editor).toBeFocused();
    const upload = page.locator("#commentImages");
    const buffer = await sharp({ create: { width: 240, height: 90, channels: 3, background: "#6752a7" } }).png().toBuffer();
    const images = ["图一.png", "图二.png", "图三.png"].map(name => ({ name, mimeType: "image/png", buffer }));
    await upload.setInputFiles(images[0]);
    await upload.setInputFiles(images[1]);
    await expect(page.getByText(/已选 2\/4/)).toBeVisible();
    await expect(page.getByRole("img", { name: images[0].name })).toHaveCSS("object-fit", "contain");
    await upload.setInputFiles(images);
    await expect(page.getByRole("alert")).toContainText("已保留 2 张");
    await page.getByRole("button", { name: "移除图片 1" }).click();
    await expect(page.getByRole("img", { name: images[1].name })).toBeVisible();
    await page.getByRole("button", { name: "取消回复" }).click();
    await expect(reply).toBeFocused();
    await expect(editor).toHaveValue("这里有两个高点，我会对照这两张图来看。");
    await expect(page.getByText(/已选 1\/4/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    expect(unexpected).toEqual([]);
  });
}
