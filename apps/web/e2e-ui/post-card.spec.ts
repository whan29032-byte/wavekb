import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
});

for (const width of [320, 390, 768, 1280, 1440]) {
  test(`board cover preserves the whole chart and opens the post at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/iframe.html?id=community-post-card--with-chart&viewMode=story");
    await page.getByRole("article").waitFor();
    const post = page.getByRole("link", { name: "这段回调的起点应该标在哪？" });
    const image = post.getByRole("img", { name: /数浪练习图/ });
    await expect(post).toHaveAttribute("href", "/community/post/sample");
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(image).toHaveCSS("object-fit", "contain");
    await expect(page.getByText("1 张图")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const titleBox = await post.getByRole("heading").boundingBox();
    const coverBox = await image.boundingBox();
    if (width < 640) expect(coverBox!.y).toBeGreaterThan(titleBox!.y + titleBox!.height);
    else expect(coverBox!.x).toBeGreaterThan(titleBox!.x + titleBox!.width);
    await page.getByRole("main").screenshot({ path: test.info().outputPath(`community-${width}.png`) });
    await post.focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /练习示例/ })).toBeFocused();
  });
}

for (const variant of ["text-only", "image-unavailable"]) {
  test(`board post remains readable and linked with ${variant}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/iframe.html?id=community-post-card--${variant}&viewMode=story`);
    const article = page.getByRole("article");
    await article.waitFor();
    await expect(article.getByRole("link", { name: "这段回调的起点应该标在哪？" })).toHaveAttribute("href", "/community/post/sample");
    await expect(article.locator("p")).toBeVisible();
    await expect(article.locator("img")).toHaveCount(0);
    await expect(article.locator("span.aspect-video")).toHaveCount(0);
  });
}
