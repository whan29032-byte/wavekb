import { expect, test } from "@playwright/test";

test("privacy and terms are public, connected to the footer and readable without horizontal overflow", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const [path, title] of [["/privacy", "隐私政策"], ["/terms", "服务条款"]]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("2026-10-11-youtube-v1", { exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "网站数据与服务说明" }).getByRole("link", { name: "隐私政策" })).toHaveAttribute("href", "/privacy");
    await expect(page.getByRole("navigation", { name: "网站数据与服务说明" }).getByRole("link", { name: "服务条款" })).toHaveAttribute("href", "/terms");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});

test("guests use the original registration flow without separate free membership marketing", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("button", { name: "展开主导航" });
  if (await menu.isVisible()) await menu.click();
  await expect(page.getByRole("link", { name: "会员方案", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "登录", exact: true }).click();
  await page.getByRole("link", { name: "创建账号", exact: true }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("加入 WaveKB");
  await expect(page.getByRole("link", { name: "已有账号，返回登录" })).toHaveAttribute("href", "/login");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test("VIP's private destination survives the original registration and login links", async ({ page }) => {
  await page.goto("/membership");
  await expect(page).toHaveURL(/\/login\?next=%2Fmembership$/);
  await expect(page.getByRole("link", { name: "创建账号", exact: true })).toHaveAttribute("href", "/register?next=%2Fmembership");
  await page.getByRole("link", { name: "创建账号", exact: true }).click();
  await expect(page.getByRole("link", { name: "已有账号，返回登录" })).toHaveAttribute("href", "/login?next=%2Fmembership");
});

test("membership AI status requires the current authenticated account", async ({ request }) => {
  const response = await request.get("/api/ai/user/membership-ai");
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toEqual({ error: "authentication_required" });
});

test("home shows the approved quote and community cards and keeps established navigation", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("大约2000年前，有个人说过一些话，其真理响彻了几个世纪：");
  await expect(main.locator("q")).toHaveText("一代过去，一代又来。地却永远长存。日头出来，日头落下，急归所出之地。风往南刮，又向北转，不住地旋转，而且返回转行原道。江河都往海里流，海却不满。江河从何处流，仍归还何处……已有的事，后必再有。已行的事，后必再行。日光之下并无新事。");
  const boards = main.getByRole("complementary", { name: "社区板块" });
  await expect(boards.getByRole("link")).toHaveCount(4);
  await expect(boards.getByRole("link", { name: /^公开复盘/ })).toHaveAttribute("href", "/community/video_sharing");
  await expect(main.getByText("知识条目", { exact: true })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "进入社区" })).toHaveCount(0);
  const mobileMenu = page.getByRole("button", { name: "展开主导航" });
  const isMobile = await mobileMenu.isVisible();
  if (isMobile) await mobileMenu.click();
  const navigation = page.getByRole("navigation", { name: isMobile ? "移动主导航" : "主导航", exact: true });
  await expect(navigation).toBeVisible();
  const destinations = [["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"], ["订阅", "/membership/plans"]] as const;
  await expect(navigation.getByRole("link")).toHaveText(destinations.map(([label]) => label));
  for (const [label, href] of destinations) {
    await expect(navigation.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
  }
  await expect(page.getByRole("heading", { name: "X 波浪理论研究者" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Discord 波浪理论社区" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("subscription connects the existing member plans and separate mentor directory", async ({ page }) => {
  if (test.info().project.name === "mobile-chromium") await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/");
  const mobileMenu = page.getByRole("button", { name: "展开主导航" });
  if (await mobileMenu.isVisible()) await mobileMenu.click();
  await page.getByRole("banner").getByRole("link", { name: "订阅", exact: true }).click();
  await expect(page).toHaveURL(/\/membership\/plans$/);
  await expect(page.getByRole("heading", { level: 1, name: "会员方案" })).toBeVisible();
  const destinations = page.getByRole("main").getByRole("navigation", { name: "订阅服务" });
  const plans = destinations.getByRole("link", { name: "会员方案" });
  const mentors = destinations.getByRole("link", { name: "导师" });
  await expect(plans).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "导师目录", exact: true })).toHaveCount(0);
  await expect(page.getByRole("main")).toHaveCSS("background-image", /academy-city-landscape\.png/);
  for (const link of [plans, mentors]) {
    expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await mentors.click();
  await expect(page).toHaveURL(/\/mentors$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/和导师一起拆解|导师专区尚未连接 Supabase/);
  await expect(mentors).toHaveAttribute("aria-current", "page");
  await expect(plans).not.toHaveAttribute("aria-current", /.+/);
  await expect(page.getByRole("main")).toHaveCSS("background-image", /academy-city-landscape\.png/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await plans.click();
  await expect(page).toHaveURL(/\/membership\/plans$/);
});

test("tools offers six original destinations in a responsive single-link card grid", async ({ page }) => {
  const response = await page.goto("/tools");
  expect(response?.status()).toBe(200);
  const tools = page.getByRole("navigation", { name: "工具入口" });
  const links = tools.getByRole("link");
  await expect(links).toHaveCount(6);
  for (const [label, href] of [["知识库", "/knowledge"], ["研究社区", "/community/idea_sharing"], ["交易工作台", "/workbench"], ["交易收益榜", "/leaderboard"], ["积分商城", "/rewards"], ["机构研报", "/research"]] as const) {
    await expect(tools.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
  }
  for (const [width, columns] of [[320, 1], [768, 2], [1440, 3]] as const) {
    await page.setViewportSize({ width, height: 900 });
    const boxes = await Promise.all((await links.all()).map(async (link) => (await link.boundingBox())!));
    expect(boxes.filter((box) => Math.abs(box.y - boxes[0].y) < 1)).toHaveLength(columns);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await links.first().press("Tab");
  await expect(links.nth(1)).toBeFocused();
  await expect(links.nth(1)).toHaveCSS("outline-style", "solid");
});

test("Academy branding and the default dark appearance render without narrowing navigation", async ({ page, request }, testInfo) => {
  await page.emulateMedia({ colorScheme: "light" });
  if (test.info().project.name === "mobile-chromium") await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  for (const role of ["banner", "contentinfo"] as const) {
    const logo = page.getByRole(role).getByRole("link", { name: "学园都市首页" });
    await expect(logo).toHaveAttribute("href", "/");
    const image = logo.getByRole("img", { name: "学园都市 / ACADEMY CITY" });
    await expect(image).toBeVisible();
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  }
  const headerFits = await page.getByRole("banner").evaluate((header) => header.scrollWidth <= window.innerWidth);
  expect(headerFits).toBe(true);
  const login = page.getByRole("banner").getByRole("link", { name: "登录", exact: true });
  await expect(login).toBeVisible();
  expect(await login.evaluate((node) => {
    const text = Array.from(node.childNodes).find((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim());
    const range = document.createRange();
    if (!text) return false;
    range.selectNodeContents(text);
    return range.getClientRects().length === 1 && node.getBoundingClientRect().right <= window.innerWidth;
  })).toBe(true);
  const icon = await request.get("/icon/192");
  expect(icon.ok()).toBe(true);
  expect(icon.headers()["content-type"]).toContain("image/png");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath("academy-home.png"), animations: "disabled" });
});

test("appearance changes the full color system and survives reload", async ({ page }) => {
  await page.goto("/");
  const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background"));
  await page.getByRole("button", { name: "网站外观", exact: true }).click();
  await page.getByRole("button", { name: /星夜紫/ }).click();
  const primary = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--theme-accent").trim());
  expect(primary).toBe("#6551a8");
  await page.getByRole("button", { name: "明亮" }).click();
  const after = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background"));
  expect(after).not.toBe(before);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-theme", "star");
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "light");
});

test("unknown community boards return a real not-found page", async ({ page }) => {
  const response = await page.goto("/community/not-a-board");
  expect(response?.status()).toBe(404);
});

test("invalid boards remain 404 behind HTTPS termination without a loopback rewrite", async ({ request }) => {
  const response = await request.get("/community/not-a-board", { headers: { Host: "wavekb.com", "X-Forwarded-Proto": "https" } });
  expect(response.status()).toBe(404);
  expect(await response.text()).toContain("找不到这个社区板块");
});

test("public member profiles are anonymous-readable and protect social actions", async ({ page }) => {
  await page.goto("/member/33333");
  await expect(page).toHaveURL(/\/member\/33333$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("[data-profile-hero]")).toBeVisible();
  await expect(page.locator("[data-profile-identity] .identity-nameplate")).toContainText("UID 33333");
  const equippedStyle = await page.locator("[data-profile-identity] .identity-nameplate").getAttribute("data-nameplate");
  const ownPostCards = page.getByRole("region", { name: "公开研究", exact: true }).getByRole("article");
  for (const card of await ownPostCards.all()) await expect(card.locator('.identity-nameplate[aria-label="UID 33333"]')).toHaveAttribute("data-nameplate", equippedStyle!);
  const profileGeometry = await page.evaluate(() => {
    const cover = document.querySelector<HTMLElement>("[data-profile-cover]")!.getBoundingClientRect();
    const avatar = document.querySelector<HTMLElement>("[data-profile-avatar] .identity-avatar-frame")!.getBoundingClientRect();
    const overlapTarget = document.elementFromPoint(avatar.left + avatar.width / 2, Math.max(avatar.top + 8, cover.bottom - 8));
    return {
      coverHeight: cover.height,
      coverBottom: cover.bottom,
      avatarTop: avatar.top,
      avatarBottom: avatar.bottom,
      avatarOwnsOverlap: Boolean(overlapTarget?.closest("[data-profile-avatar]")),
    };
  });
  expect(profileGeometry.coverHeight).toBeGreaterThanOrEqual(180);
  expect(profileGeometry.coverHeight).toBeLessThanOrEqual(220);
  expect(profileGeometry.avatarTop).toBeLessThan(profileGeometry.coverBottom);
  expect(profileGeometry.avatarBottom).toBeGreaterThan(profileGeometry.coverBottom);
  expect(profileGeometry.avatarOwnsOverlap).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  const follow = page.getByRole("link", { name: "关注", exact: true });
  await expect(follow).toHaveAttribute("href", "/login?next=%2Fmember%2F33333");
  await follow.click();
  await expect(page).toHaveURL(/\/login\?next=%2Fmember%2F33333/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("登录 WaveKB");
});

test("account creation and recovery routes are available", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "创建账号" })).toBeVisible();
  await expect(page.getByRole("link", { name: "忘记密码" })).toBeVisible();
  await page.getByRole("link", { name: "创建账号" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("加入 WaveKB");
  await expect(page.getByLabel("昵称")).toBeVisible();
  await page.goto("/recover");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("重置密码");
  await expect(page.getByLabel("注册邮箱")).toBeVisible();
});

test("UID activation API rejects anonymous requests", async ({ request }) => {
  const response = await request.get("/api/auth/uid-selection/status");
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toEqual({ error: "登录状态已失效，请重新登录。" });
});

// Each route has its own budget and failure evidence; do not hide a late failure
// behind sixteen sequential navigations sharing one test timeout.
for (const route of [
  "/member/profile", "/friends", "/messages", "/workbench",
  "/workbench/entries/new", "/workbench/analysis/new?step=0", "/workbench/ai",
  "/tutoring", "/mentor/manage", "/tutoring/not-a-thread", "/rewards",
  "/admin/users", "/admin/rewards", "/admin/directory", "/admin/mentors", "/admin/ai",
  "/membership", "/admin/memberships",
]) {
  test(`anonymous access to ${route} remains private`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(route)}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("登录 WaveKB");
  });
}

test("admin API rejects anonymous requests before contacting the gateway", async ({ request }) => {
  const response = await request.get("/api/admin/users");
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toEqual({ error: "authentication_required" });
});

test("post deletion API rejects anonymous requests before contacting the gateway", async ({ request }) => {
  const response = await request.post("/api/community/posts/11111111-1111-4111-8111-111111111111/delete", { data: {} });
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toEqual({ error: "authentication_required" });
});

test("AI API rejects anonymous requests before contacting the gateway", async ({ request }) => {
  const response = await request.get("/api/ai/user/ai-connections");
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toEqual({ error: "authentication_required" });
});

test("mentor catalog is public and degrades safely without preview credentials", async ({ page }) => {
  await page.goto("/mentors");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/和导师一起拆解|导师专区尚未连接 Supabase/);
  await expect(page.getByText("导师确认收款后发放权益").or(page.getByText("配置预览环境后即可读取导师目录"))).toBeVisible();
});

test("knowledge search opens a fully migrated article", async ({ page }) => {
  await page.goto("/knowledge");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("知识库");
  await page.getByLabel("搜索知识标题和正文").fill("购买力指数");
  await page.getByRole("link", { name: /名义价格与定值价格应并行检查/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("名义价格与定值价格应并行检查");
  await expect(page.getByRole("heading", { name: "类型与使用边界" })).toBeVisible();
  await expect(page.getByText(/知识类型：METHOD/)).toBeVisible();
  await expect(page.getByText("原书来源", { exact: true })).toBeVisible();
  const sourceSummary = page.getByText(/查看第11版原书来源页/);
  await sourceSummary.click();
  const sourceImage = page.getByRole("button", { name: /放大查看：第11版原书来源/ }).first();
  await expect(sourceImage).toBeVisible();
  await sourceImage.click();
  await expect(page.getByRole("dialog", { name: /第11版原书来源/ })).toBeVisible();
  await page.getByRole("button", { name: "放大", exact: true }).click();
  await expect(page.getByText("125%", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: /第11版原书来源/ })).toHaveCount(0);
  const imageResponse = await page.request.get("/assets/source-pages/page-269.png");
  expect(imageResponse.status()).toBe(200);
  expect(imageResponse.headers()["content-type"]).toMatch(/^image\/png/);
});

test("extension shelf publishes the two supplied distillations with PDF MIME types", async ({ page }) => {
  await page.goto("/knowledge/books");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("知识库图书");
  await expect(page.locator('a[href="/knowledge/books/elliott-wave-natural-law"]')).toBeVisible();
  await expect(page.locator('a[href="/knowledge/books/chan-theory-complete"]')).toBeVisible();
  for (const title of ["艾略特波浪理论：自然法则", "缠中说禅 CHM 整本文集蒸馏"]) {
    const cover = page.getByRole("img", { name: `${title}封面`, exact: true });
    await cover.scrollIntoViewIfNeeded();
    await expect(cover).toBeVisible();
    await expect(cover).toHaveCSS("object-fit", "contain");
    await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  }
  await page.locator('a[href="/knowledge/books/elliott-wave-natural-law"]').click();
  const naturalPdf = page.getByRole("link", { name: "查看 WaveKB 蒸馏 PDF" });
  await expect(naturalPdf).toHaveAttribute("href", "/assets/books/elliott-wave-natural-law-distilled.pdf");
  await expect(naturalPdf).toHaveAttribute("target", "_blank");
  const naturalResponse = await page.request.get("/assets/books/elliott-wave-natural-law-distilled.pdf");
  expect(naturalResponse.status()).toBe(200);
  expect(naturalResponse.headers()["content-type"]).toMatch(/^application\/pdf/);
  const chanResponse = await page.request.get("/assets/books/chan-theory-complete-distilled.pdf");
  expect(chanResponse.status()).toBe(200);
  expect(chanResponse.headers()["content-type"]).toMatch(/^application\/pdf/);
  await page.goto("/knowledge/books/chan-theory-complete");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("缠中说禅 CHM 整本文集蒸馏");
  await expect(page.getByRole("link", { name: "查看 WaveKB 蒸馏 PDF" })).toHaveAttribute("href", "/assets/books/chan-theory-complete-distilled.pdf");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.goto("/knowledge");
  await page.getByLabel("搜索知识标题和正文").fill("缠中说禅");
  const chanBookResult = page.getByRole("region", { name: "搜索全部知识库" }).locator('a[href="/knowledge/books/chan-theory-complete"]');
  await expect(chanBookResult).toHaveCount(1);
  await chanBookResult.click();
  await expect(page).toHaveURL(/\/knowledge\/books\/chan-theory-complete$/);
});
