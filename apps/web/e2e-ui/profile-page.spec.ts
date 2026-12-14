import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

async function openProfile(page: Page, story: string) {
  await page.goto(`/iframe.html?id=member-profile-page--${story}&viewMode=story`);
  await expect(page.locator("[data-profile-hero]")).toBeVisible();
}

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route("**/*", (route) => {
    const request = route.request();
    return new URL(request.url()).origin === origin && request.method() === "GET" ? route.continue() : route.abort();
  });
});

for (const width of [320, 390, 768, 1440]) {
  test(`owner and visitor have distinct profile tools at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: width === 320 || width === 768 ? "dark" : "light" });
    await openProfile(page, "owner");
    const actions = page.locator("[data-profile-actions]");
    await expect(actions.getByRole("link", { name: "编辑资料" })).toHaveAttribute("href", "/member/profile");
    await expect(page.getByRole("region", { name: "个人研究统计" })).toContainText("仅自己可见");
    const output = process.env.PROFILE_CAPTURE_DIR;
    if (output && (width === 390 || width === 1440)) {
      await page.screenshot({ path: join(output, `profile-owner-${width}.png`), animations: "disabled" });
    }
    const post = page.getByRole("link", { name: "发帖" });
    await post.press("Enter");
    await expect(page.getByRole("dialog").getByRole("link")).toHaveCount(4);
    await page.keyboard.press("Escape");
    await expect(post).toBeFocused();
    await expect(actions.getByRole("link", { name: "开通 / 管理 VIP" })).toHaveCount(0);
    const shortcuts = page.getByRole("navigation", { name: "个人中心快捷入口" });
    await expect(shortcuts.getByRole("link")).toHaveText(["我的会员", "会员订单", "我的辅导"]);
    await expect(shortcuts.getByRole("link", { name: "我的会员" })).toHaveAttribute("href", "/membership");
    await expect(shortcuts.getByRole("link", { name: "会员订单" })).toHaveAttribute("href", "/membership?view=orders#membership-orders");
    await expect(shortcuts.getByRole("link", { name: "我的辅导" })).toHaveAttribute("href", "/tutoring");
    for (const link of await shortcuts.getByRole("link").all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (width === 1440) {
      const edits = (await actions.getByRole("link", { name: "编辑资料" }).boundingBox())!;
      const workspace = (await actions.getByRole("link", { name: "交易工作台" }).boundingBox())!;
      expect(edits.y).toBeCloseTo(workspace.y);
    }
    await fits(page);
    await openProfile(page, "visitor");
    await expect(actions.getByRole("link", { name: "关注" })).toHaveAttribute("href", "/login?next=%2Fmember%2F28419");
    await expect(page.getByRole("region", { name: "公开研究" }).getByRole("article")).toHaveCount(2);
    await expect(page.getByText(/研究积分|我的好友|仅自己可见|编辑资料|我的会员|会员订单|我的辅导/)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "发帖" })).toHaveCount(0);
    await fits(page);
  });

  test(`profile editor previews text, images and theme without submitting at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openProfile(page, "settings");
    const preview = page.getByRole("region", { name: "个人名片实时预览" });
    const name = page.getByRole("textbox", { name: "昵称" });
    await name.fill("听潮新记");
    await expect(preview.getByRole("heading", { name: "听潮新记" })).toBeVisible();
    await page.getByRole("textbox", { name: "关注市场" }).fill("原油、黄金，原油");
    await expect(preview.getByText("原油、黄金")).toBeVisible();
    await page.getByRole("button", { name: "波浪蓝" }).click();
    await expect(preview.locator("[data-profile-cover]")).toHaveAttribute("data-tone", "wave-blue");
    await expect(page.getByText("有未保存的修改")).toBeVisible();
    const avatar = page.locator("#profile-avatar");
    await avatar.setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("example") });
    await expect(page.getByRole("alert")).toContainText("头像只支持");
    const image = await preview.screenshot();
    await avatar.setInputFiles({ name: "avatar.png", mimeType: "image/png", buffer: image });
    await expect(preview.getByRole("img")).toBeVisible();
    await page.getByRole("button", { name: "撤回头像更换" }).click();
    await expect(preview.getByRole("img")).toHaveCount(0);
    await page.locator("#profile-cover").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: image });
    await expect(page.getByRole("button", { name: "波浪蓝" })).toBeDisabled();
    await page.getByRole("button", { name: "撤回背景更换" }).click();
    await expect(page.getByRole("button", { name: "波浪蓝" })).toBeEnabled();
    await name.fill("短");
    await page.getByRole("button", { name: "保存资料" }).click();
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("heading", { name: "YouTube 频道" })).toHaveCount(0);
    await page.getByText("管理 YouTube 频道与同步").click();
    await expect(page.getByRole("heading", { name: "YouTube 频道" })).toBeVisible();
    await fits(page);
  });
}

test("featured nameplate copies the numeric UID only and handles denied clipboard access", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: async (value: string) => {
        if (document.body.dataset.attempt) throw new Error("denied");
        document.body.dataset.attempt = value;
      },
    } });
  });
  await openProfile(page, "black-gold");
  const plate = page.locator("[data-profile-identity] [data-featured]");
  await expect(plate).toHaveText("UID 33333");
  await expect(plate).toHaveAttribute("data-nameplate", "blackgold");
  await expect(page.locator("article [data-compact]")).toHaveText(["UID 33333", "UID 33333"]);
  const copy = page.getByRole("button", { name: "复制 UID" });
  await copy.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-attempt", "33333");
  await expect(page.getByText("已复制")).toBeVisible();
  await copy.click();
  const manual = page.getByRole("status").filter({ hasText: "请手动复制 33333" });
  await manual.getByText("33333", { exact: true }).click();
  await expect(copy).not.toBeFocused();
  await expect(manual).toBeVisible();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("33333");
});

test("long profiles, empty posts and settings fit double text on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const story of ["long-profile", "settings"]) {
    await openProfile(page, story);
    await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
    await expect(page.locator("html")).toHaveCSS("font-size", "32px");
    await fits(page);
    if (story === "long-profile") {
      await expect(page.getByText(/还没有公开帖子/)).toBeVisible();
      await expect(page.getByText(/暂时无法读取研究统计/)).toBeVisible();
      await expect(page.getByRole("navigation", { name: "分页" })).toHaveCount(0);
    }
  }
});

for (const width of [390, 1440]) {
  test(`learning shortcuts resume on this browser without exposing saves on a visitor page at ${width}px`, async ({ page, browserName }) => {
    await page.setViewportSize({ width, height: 844 });
    const href = "/knowledge/books/elliott-wave-principle-eleventh-edition#page-57";
    await page.addInitScript((url) => {
      localStorage.setItem("wavekb:reading-shelf:v1", JSON.stringify([
        { href: url, title: "艾略特波浪理论 · 第 57 页", pageCount: 321 },
        { href: "/knowledge/questions/q-zigzag-flat", title: "平台形与锯齿形" },
        { href: "/tutoring", title: "私人订单" },
      ]));
    }, href);
    await openProfile(page, "owner");
    const shelf = page.getByRole("region", { name: "我的学习" });
    const resume = shelf.getByRole("link", { name: /继续阅读/ });
    await expect(resume).toHaveAttribute("href", href);
    await expect(shelf.locator("progress")).toHaveAttribute("value", "57");
    await expect(shelf.locator("progress")).toHaveAttribute("max", "321");
    await expect(shelf.getByText("私人订单")).toHaveCount(0);
    if (width === 390) {
      await page.getByRole("link", { name: "我的学习", exact: true }).press("Enter");
      await expect(shelf).toBeFocused();
      await page.keyboard.press(browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab");
      await expect(resume).toBeFocused();
    }
    await expect(resume).toBeInViewport({ ratio: .95 });
    await fits(page);
    await openProfile(page, "visitor");
    await expect(shelf).toHaveCount(0);
    await expect(page.getByText("平台形与锯齿形")).toHaveCount(0);
  });
}
