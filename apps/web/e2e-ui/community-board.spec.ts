import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
});

for (const width of [320, 390, 768, 1280, 1440]) {
  test(`board feed and keyboard posting choices at ${width}px`, async ({ page, browserName }) => {
    // On macOS, Option-Tab includes buttons and links in WebKit keyboard navigation.
    const tabKey = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/iframe.html?id=community-board--feed&viewMode=story");
    const main = page.getByRole("main");
    const board = main.getByRole("navigation", { name: "社区板块" });
    await expect(board.getByRole("link")).toHaveText(["提交案例", "思路分享", "公开复盘", "问题解答"]);
    await expect(board.getByRole("link", { name: "提交案例" })).toHaveAttribute("aria-current", "page");
    await expect(main.getByRole("link", { name: "发帖", exact: true })).toHaveAttribute("href", "/community/case_submission/new");
    const entries = main.getByRole("article");
    await expect(entries).toHaveCount(3);
    await expect(entries.first().getByRole("link", { name: /林舟/ })).toHaveAttribute("href", "/member/12345");
    await expect(entries.first().getByRole("link", { name: "参与讨论" })).toHaveAttribute("href", "/community/post/example-12345#post-discussion");
    await expect(entries.nth(1).locator("dt")).toHaveText(["首选", "备选", "失效条件"]);
    await expect(entries.last().getByRole("img")).toHaveCount(0);
    const pictures = main.getByRole("checkbox", { name: /本页只看有图帖（2）/ });
    const study = main.getByRole("complementary", { name: "波浪理论练习" });
    await expect(study.getByRole("link", { name: /锯齿还是平台/ })).toHaveAttribute("href", "/knowledge/questions/q-zigzag-flat");
    const title = entries.first().getByRole("heading");
    if (width === 390) expect((await title.boundingBox())!.y).toBeLessThan(290);
    await pictures.focus();
    await page.keyboard.press("Space");
    await expect(pictures).toBeChecked();
    await expect(entries).toHaveCount(2);
    await expect(entries.last().getByRole("link", { name: /海岸线/ })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(entries).toHaveCount(3);
    const trigger = main.getByRole("button", { name: "选择板块" });
    await trigger.press("Enter");
    const picker = main.getByRole("region", { name: "选择发帖板块" });
    await expect(picker).toBeVisible();
    await page.keyboard.press(tabKey);
    await expect(picker.getByRole("button", { name: "关闭选板" })).toBeFocused();
    for (const [index, destination] of ["case_submission", "idea_sharing", "video_sharing", "question_answers"].entries()) {
      const choice = picker.getByRole("link").nth(index);
      await page.keyboard.press(tabKey);
      await expect(choice).toBeFocused();
      await expect(choice).toHaveAttribute("href", `/community/${destination}/new`);
      await expect(choice).toBeInViewport({ ratio: .95 });
    }
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("long titles, author names, and board destinations reflow at 320px with double text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/iframe.html?id=community-board--long-text&viewMode=story");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await expect(page.getByRole("article").getByRole("heading")).toHaveText("很长的中文标题和连续符号".repeat(7));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "选择板块" }).click();
  const picker = page.getByRole("region", { name: "选择发帖板块" });
  await expect(picker).toBeVisible();
  expect(await picker.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const finalChoice = picker.getByRole("link").last();
  await finalChoice.focus();
  await expect(finalChoice).toBeInViewport({ ratio: .95 });
});

test("compact home previews keep the image beside the summary without inventing activity", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto("/iframe.html?id=community-post-card--home-preview&viewMode=story");
  const entry = page.getByRole("article");
  await expect(entry.getByRole("link")).toHaveCount(1);
  await expect(entry.getByText("提交案例")).toBeVisible();
  await expect(entry.locator("time")).toHaveAttribute("datetime", "2026-12-01");
  await expect(entry.getByRole("img")).toBeVisible();
  const title = await entry.getByRole("heading").boundingBox();
  const picture = await entry.getByRole("img").boundingBox();
  expect(picture!.x).toBeGreaterThan(title!.x + title!.width);
  expect(picture!.x + picture!.width).toBeLessThanOrEqual(320);
});

for (const width of [320, 390, 768, 1440]) {
  test(`signed-in local discussion examples share one summary and link per post at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/iframe.html?id=community-board--home-member&viewMode=story");
    const feed = page.getByRole("list", { name: "最近发布的帖子" });
    const posts = feed.getByRole("article");
    await expect(posts).toHaveCount(3);
    await expect(feed.getByRole("link")).toHaveCount(3);
    await expect(feed.getByRole("img")).toHaveCount(2);
    for (const [index, board] of ["问题解答", "提交案例", "思路分享"].entries()) {
      await expect(posts.nth(index).getByText(board)).toBeVisible();
    }
    for (const entry of await posts.all()) {
      await expect(entry.locator("time")).toBeVisible();
      await expect(entry.locator("p")).toHaveCount(1);
      await expect(entry.getByRole("heading", { level: 3 })).toBeVisible();
      expect(await entry.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    }
    await expect(posts.nth(1).getByText("第三浪延长，第四浪还在整理。")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "社区板块" }).getByRole("link")).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("a board without image previews can filter posts without fetching uploads", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => {
    if (request.url().includes("post-images")) requests.push(request.url());
  });
  await page.goto("/iframe.html?id=community-board--visitor&viewMode=story");
  const feed = page.getByRole("list", { name: "提交案例的帖子" });
  await expect(feed.getByRole("article")).toHaveCount(3);
  await page.getByRole("checkbox", { name: /本页只看有图帖/ }).check();
  await expect(feed.getByRole("article")).toHaveCount(2);
  await expect(feed.locator("img")).toHaveCount(0);
  expect(requests).toEqual([]);
  await page.goto("/iframe.html?id=community-board--text-only&viewMode=story");
  await expect(feed.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("checkbox", { name: /本页只看有图帖/ })).toHaveCount(0);
});

test("enlarged board labels fit phone and tablet widths", async ({ page }) => {
  await page.goto("/iframe.html?id=community-board--feed&viewMode=story");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const tabs = page.getByRole("navigation", { name: "社区板块" });
  await expect(tabs.getByRole("link")).toHaveCount(4);
  for (const width of [768, 640, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await tabs.evaluate(el => el.scrollWidth <= el.clientWidth), `${width}px`).toBe(true);
    expect(await tabs.getByRole("link").first().evaluate(el => {
      const label = el.querySelector("span")!;
      return label.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(label).lineHeight));
    }), `${width}px`).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
