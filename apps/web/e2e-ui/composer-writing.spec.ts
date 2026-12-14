import { expect, test } from "@playwright/test";
import sharp from "sharp";

// Local teaching diagram only. No account, upload or price feed.
const illustration = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="380" viewBox="0 0 960 380">
  <defs><pattern id="grid" width="64" height="56" patternUnits="userSpaceOnUse">
    <path d="M64 0H0V56" fill="none" stroke="#333452"/></pattern></defs>
  <rect width="960" height="380" fill="#171933"/><rect width="960" height="380" fill="url(#grid)"/>
  <path stroke="#726494" stroke-dasharray="8 6" d="M24 244H935M24 120H935"/>
  <path stroke="#a9e4d5" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"
    d="M24 184L90 85L130 122L186 45L254 164L284 141L330 244L394 176L430 194L496 120L562 233L600 192L690 300L765 160L803 201L932 54"/>
  <path stroke="#b39ef8" stroke-dasharray="10 8" stroke-width="3" fill="none" d="M186 45L330 244L496 120L690 300"/>
  <g font-family="sans-serif" text-anchor="middle" fill="#d6cbff" font-size="30" font-weight="bold">
    <circle cx="330" cy="244" r="8"/><text x="330" y="287">A</text>
    <circle cx="496" cy="120" r="8"/><text x="496" y="95">B</text>
    <circle cx="690" cy="300" r="8"/><text x="690" y="345">C</text>
  </g>
</svg>`;

for (const width of [320, 390, 768, 1280, 1440]) {
  test(`writing and previewing one illustrated post at ${width}px`, async ({ page, baseURL }, testInfo) => {
    const errors: string[] = [];
    const origin = new URL(baseURL!).origin;
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      const request = route.request();
      if (new URL(request.url()).origin === origin && request.method() === "GET") return route.continue();
      errors.push(`${request.method()} ${new URL(request.url()).origin}`);
      return route.abort();
    });
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: width === 320 || width === 1280 ? "dark" : "light", reducedMotion: "reduce" });
    await page.goto("/iframe.html?id=community-post-composer--new-post&viewMode=story");
    const writing = page.getByRole("textbox", { name: "正文", exact: true });
    await writing.waitFor();
    const title = "这段回调，B 浪终点放在哪里？";
    await page.getByLabel("标题", { exact: true }).fill(title);
    await writing.fill("我的判断\n\n图中的反弹先形成一个小高点，随后又向上延伸了一段。我把第二个高点标为 B。\n\n> 如果从前一个高点开始数，后面的结构还能成立吗？");
    // macOS binds document-start in a textarea to Command+Up.
    await writing.press(process.platform === "darwin" ? "Meta+ArrowUp" : "Control+Home");
    await expect(writing).toHaveJSProperty("selectionStart", 0);
    await page.getByRole("button", { name: "小标题" }).click();
    await expect(writing).toBeFocused();
    await expect(writing).toHaveValue(/^# 我的判断/);
    await page.locator("#post-images").setInputFiles({
      name: "exercise.png", mimeType: "image/png", buffer: await sharp(Buffer.from(illustration)).png().toBuffer(),
    });
    await page.getByLabel("待发布图片 1 说明").fill("练习图 · 我的 A、B、C 三个转折点");
    await page.getByLabel("待发布图片 1 说明").blur();
    await expect(page.getByRole("status")).toContainText("本机草稿已保存");
    const capture = async (stage: string) => {
      await page.mouse.move(0, 0);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((image) => image.decode()));
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: testInfo.outputPath(`composer-${stage}-${width}.png`), fullPage: true, animations: "disabled" });
    };
    await capture("edit");
    await page.getByRole("button", { name: "预览", exact: true }).click();
    const preview = page.getByRole("article", { name: "帖子预览" });
    await expect(preview.getByRole("heading", { name: title })).toBeVisible();
    await expect(preview.getByRole("heading", { name: "我的判断" })).toBeVisible();
    await expect(preview.getByRole("img")).toHaveAttribute("src", /^blob:/);
    await expect(preview.locator("blockquote")).toContainText("前一个高点");
    await expect(page.getByRole("button", { name: "发布内容" })).toHaveCount(0);
    await capture("preview");
    await page.getByRole("button", { name: "返回编辑" }).click();
    await expect(writing).toHaveValue(/^# 我的判断/);
    await expect(page.getByLabel("待发布图片 1 说明")).toHaveValue(/三个转折点/);
    if (width === 390 || width === 1440) {
      await page.locator("#post-images").setInputFiles({
        name: "another.png", mimeType: "image/png", buffer: await sharp(Buffer.from(illustration)).flop().png().toBuffer(),
      });
      await page.getByLabel("待发布图片 2 说明").fill("第二张练习图");
      await page.getByRole("button", { name: "前移图片 2" }).click();
      await expect(page.getByLabel("待发布图片 1 说明")).toHaveValue("第二张练习图");
      await page.getByRole("button", { name: "预览", exact: true }).click();
      await expect(preview.getByRole("img")).toHaveCount(2);
      await expect(preview.locator("figcaption").first()).toContainText("第二张练习图");
      await preview.getByRole("button", { name: /放大查看/ }).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}

test("the open friends panel leaves editing and saving reachable", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/iframe.html?id=community-post-composer--editing-with-friends&viewMode=story");
  const friends = page.getByRole("region", { name: "好友与聊天" });
  const mode = page.getByRole("button", { name: "专业分析", exact: true });
  const save = page.getByRole("button", { name: "保存修改" });
  await expect(friends).toBeVisible();
  await expect(mode).toBeEnabled();
  for (const width of [1280, 1024, 768, 641, 1440, 1920]) {
    await page.setViewportSize({ width, height: 720 });
    const panel = await friends.boundingBox();
    const editor = await page.locator("main form").boundingBox();
    expect(editor!.x + editor!.width, `editor at ${width}px`).toBeLessThanOrEqual(panel!.x);
    await mode.click();
    await expect(mode).toHaveAttribute("aria-pressed", "true");
    await save.click({ trial: true });
    await mode.click();
    await expect(mode).toHaveAttribute("aria-pressed", "false");
    await expect(friends).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await friends.evaluate((panel) => {
    panel.dataset.edge = "left";
    panel.style.left = "8px";
  });
  const leftPanel = await friends.boundingBox();
  expect((await page.locator("main form").boundingBox())!.x).toBeGreaterThanOrEqual(leftPanel!.x + leftPanel!.width);
  await page.getByRole("button", { name: "预览", exact: true }).click();
  await expect(page.getByRole("article", { name: "帖子预览" })).toBeVisible();
});

for (const width of [320, 1440]) {
  test(`professional editing round-trips without external embeds at ${width}px`, async ({ page, baseURL }) => {
    const external: string[] = [];
    const origin = new URL(baseURL!).origin;
    await page.route("**/*", (route) => {
      if (new URL(route.request().url()).origin === origin && route.request().method() === "GET") return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/iframe.html?id=community-post-composer--professional-editing&viewMode=story");
    const thesis = page.getByLabel("核心观点");
    await thesis.waitFor();
    const original = await thesis.inputValue();
    await expect(page.getByRole("button", { name: "专业分析" })).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "预览", exact: true }).click();
    await expect(page.getByRole("article", { name: "帖子预览" })).toContainText(original);
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "编辑", exact: true }).click();
    await expect(thesis).toHaveValue(original);
    await expect(page.getByRole("button", { name: "保存修改" })).toBeEnabled();
    expect(external).toEqual([]);
  });
}
