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
  const learning = page.getByRole("main").getByRole("navigation", { name: "订阅", exact: true });
  await expect(learning.getByRole("link", { name: /^会员方案/ })).toHaveAttribute("href", "/subscribe");
  await expect(page.getByRole("link", { name: /免费会员/ })).toHaveCount(0);
  const header = page.getByRole("banner");
  if (page.viewportSize()!.width < 960) await header.getByRole("button", { name: "展开主导航", exact: true }).click();
  await header.getByRole("link", { name: "登录", exact: true }).click();
  await page.getByRole("link", { name: "创建账号", exact: true }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("加入学园都市");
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

test("guest home puts questions and books before public practice and keeps the original quote available", async ({ page, request }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  const hero = main.locator("[data-nyatwa-hero]");
  await expect(hero.getByRole("heading", { level: 1 })).toHaveText("艾略特波浪理论社区");
  await expect(hero.getByText(/^读原书、查规则，用一张图练习数浪。/)).toBeVisible();
  await expect(hero.getByRole("link", { name: "查规则", exact: true })).toHaveAttribute("href", "/knowledge#knowledge-search");
  const compose = main.locator("#home-community").getByRole("link", { name: "发帖", exact: true });
  await expect(compose).toHaveAttribute("href", "/community/idea_sharing/new");
  const guestEntry = await request.get((await compose.getAttribute("href"))!, { maxRedirects: 0 });
  expect(guestEntry.headers()["location"]).toMatch(/\/login\?next=%2Fcommunity%2Fidea_sharing%2Fnew$/);
  expect(await main.evaluate((element) => Array.from(element.querySelectorAll("section[aria-labelledby]")).slice(0, 5).map((section) => section.getAttribute("aria-labelledby")))).toEqual([
    "home-title", "home-question-title", "research-title", "home-community-title", "home-research-cta",
  ]);
  const shortcuts = hero.getByRole("navigation", { name: "首页入口" });
  await expect(shortcuts.getByRole("link")).toHaveText(["从第一章读起", "查规则"]);
  await expect(shortcuts.getByRole("link", { name: "从第一章读起" })).toBeInViewport({ ratio: 1 });
  const discussions = main.getByRole("region", { name: "公开练习", exact: true });
  const boards = discussions.getByRole("navigation", { name: "社区板块", exact: true });
  await expect(boards.getByRole("link")).toHaveCount(4);
  for (const slug of ["case_submission", "idea_sharing", "video_sharing", "question_answers"]) {
    await expect(boards.locator(`a[href="/community/${slug}"]`)).toBeVisible();
  }
  await expect(discussions.getByText(/^登录后可以看帖子/)).toBeVisible();
  await expect(discussions.getByRole("link", { name: "登录", exact: true })).toHaveAttribute("href", "/login?next=%2F%23home-community");
  await expect(discussions.locator('a[href^="/community/post/"]')).toHaveCount(0);
  const questions = main.getByRole("region", { name: "从问题学起", exact: true });
  await expect(questions.locator('a[href="/knowledge/questions/q-zigzag-flat"]')).toBeVisible();
  await expect(questions.getByRole("link", { name: "去提问", exact: true })).toHaveAttribute("href", "/community/question_answers/new");
  const library = main.getByRole("region", { name: "原书导读", exact: true });
  await expect(library.getByRole("link", { name: /原书第11版/ })).toHaveAttribute("href", "/knowledge/books/elliott-wave-principle-eleventh-edition");
  await expect(library.getByRole("link", { name: "图书馆", exact: true })).toHaveAttribute("href", "/knowledge/books");
  const reading = library.getByRole("navigation", { name: "原书阅读方式" });
  await expect(reading.getByRole("link", { name: /^按页读原书/ })).toHaveAttribute("href", "/knowledge/books/elliott-wave-principle-eleventh-edition#book-text");
  await expect(reading.getByRole("link", { name: /^按章节查阅/ })).toHaveAttribute("href", "/knowledge/books/elliott-wave-principle-tenth-edition?section=chapters#core-chapters");
  const tools = main.getByRole("navigation", { name: "常用工具" });
  await expect(tools.getByRole("link", { name: /^交易工作台/ })).toHaveAttribute("href", "/workbench");
  await expect(tools.getByRole("link", { name: /^机构研报/ })).toHaveAttribute("href", "/research");
  const learning = main.getByRole("navigation", { name: "订阅", exact: true });
  const destinations = [
    ["会员方案", "/subscribe"], ["导师辅导", "/subscribe?tab=mentors"], ["课程", "/subscribe?tab=courses"],
    ["我的辅导", "/tutoring"], ["我的会员", "/membership"],
  ] as const;
  await expect(learning.getByRole("link")).toHaveCount(destinations.length);
  for (const [index, [label, href]] of destinations.entries()) {
    const link = learning.getByRole("link").nth(index);
    await expect(link).toHaveAccessibleName(new RegExp("^" + label));
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", href);
  }
  const directory = main.getByRole("region", { name: "站外资源" });
  await expect(directory.getByText("暂无站外推荐。", { exact: true }).or(directory.getByRole("heading", { level: 3 }).first())).toBeVisible();
  const toolsGroup = main.getByRole("region", { name: "工具", exact: true });
  const learningGroup = main.getByRole("region", { name: "订阅", exact: true });
  await expect(toolsGroup).toHaveAttribute("data-nyatwa-scene", "tools");
  await expect(learningGroup).toHaveAttribute("data-nyatwa-scene", "learning");
  await expect(directory).toHaveAttribute("data-nyatwa-scene", "resources");
  for (const group of [toolsGroup, learningGroup]) {
    const title = group.getByRole("heading");
    expect(await title.evaluate((el) => Boolean(el.compareDocumentPosition(el.closest("section")!.querySelector("nav")!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  }
  const quote = main.locator("q");
  await expect(quote).toBeHidden();
  await main.getByText("关于市场的循环", { exact: true }).press("Enter");
  await expect(quote).toBeVisible();
  await expect(quote).toHaveText("一代过去，一代又来。地却永远长存。日头出来，日头落下，急归所出之地。风往南刮，又向北转，不住地旋转，而且返回转行原道。江河都往海里流，海却不满。江河从何处流，仍归还何处……已有的事，后必再有。已行的事，后必再行。日光之下并无新事。");

  await page.goto("/#home-questions");
  const menu = page.getByRole("button", { name: "展开主导航", exact: true });
  await expect(page.locator("#home-questions")).toBeInViewport();
  await expect(menu).toBeInViewport();
  const header = (await page.getByRole("banner").boundingBox())!;
  expect((await page.locator("#home-questions").boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
});

test("home menu is modal, keyboard operable and keeps established destinations", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("button", { name: "展开主导航", exact: true, includeHidden: true });
  const dialog = page.getByRole("dialog", { name: "网站导航", exact: true });
  const navigation = dialog.getByRole("navigation", { name: "主导航", exact: true });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(dialog).toBeHidden();
  await menu.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(page.locator("dialog:modal")).toHaveCount(1);
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(dialog.getByRole("button", { name: "关闭主导航", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "网站外观", exact: true })).toBeVisible();
  if (page.viewportSize()!.width < 960) await expect(dialog.getByRole("link", { name: "登录", exact: true })).toHaveAttribute("href", "/login");
  const destinations = [["知识库", "/knowledge"], ["社区", "/community/idea_sharing"], ["工具", "/tools"], ["订阅", "/subscribe"]] as const;
  await expect(navigation.getByRole("link")).toHaveCount(destinations.length);
  for (const [index, [label, href]] of destinations.entries()) {
    const link = navigation.getByRole("link").nth(index);
    await expect(link).toHaveAccessibleName(label);
    await expect(link).toHaveAttribute("href", href);
  }
  await expect(navigation.getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(navigation.getByRole("link", { name: "社区", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();
  await menu.press("Enter");
  await navigation.getByRole("link", { name: "订阅", exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/subscribe$/);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("订阅");
});

test("the home action opens the knowledge search and loads the index only when needed", async ({ page }) => {
  let requests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/knowledge/library-index") requests++;
  });
  await page.goto("/");
  const launch = page.getByRole("main").getByRole("link", { name: "查规则", exact: true });
  await launch.focus();
  await launch.press("Enter");
  const search = page.getByRole("dialog", { name: "搜索知识库" });
  await expect(search).toBeInViewport();
  const input = search.getByRole("searchbox", { name: "搜索知识标题和正文" });
  await expect(input).toBeFocused();
  expect(requests).toBe(0);
  await input.fill("名义价格与定值价格应并行检查");
  await expect(search.getByRole("link", { name: /名义价格与定值价格应并行检查/ })).toHaveAttribute("href", "/knowledge/unit-ewp-method-nominal-vs-real");
  expect(requests).toBe(1);
  expect(new URL(page.url()).search).toBe("");
  expect(await page.evaluate(() => history.state?.librarySearch)).toBeUndefined();
  await page.keyboard.press("Escape");
  await expect(launch).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await search.getByRole("button", { name: "关闭搜索" }).click();
  await expect(search).toBeHidden();
});

test("knowledge book cards reflow at 320px with 200% text and remain keyboard operable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/knowledge");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });

  const shelf = page.getByRole("region", { name: "选择一本书", exact: true });
  const books = shelf.getByRole("link", { name: /封面/ });
  await expect(books).toHaveCount(4);
  for (const book of await books.all()) {
    await expect(book.getByRole("heading", { level: 3 })).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await books.first().focus();
  await expect(books.first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/knowledge\/books\/elliott-wave-principle-eleventh-edition$/, { timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("原书第11版");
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

test("Academy branding and the default light appearance render without narrowing navigation", async ({ page, request }, testInfo) => {
  await page.emulateMedia({ colorScheme: "dark" });
  if (test.info().project.name === "mobile-chromium") await page.setViewportSize({ width: 320, height: 780 });
  const header = page.getByRole("banner");
  const footer = page.getByRole("contentinfo");
  async function expectBrandLogo(chrome: typeof header) {
    const wordmark = chrome.getByRole("link", { name: "学园都市首页", exact: true });
    await expect(wordmark).toHaveAttribute("href", "/");
    const image = wordmark.getByRole("img", { name: "学园都市 / ACADEMY CITY" });
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute("viewBox", "0 0 40 40");
    await expect(wordmark.locator("img")).toHaveCount(0);
    await expect(wordmark.getByText("学园都市", { exact: true })).toBeVisible();
    const caption = wordmark.locator("[lang=en]");
    if (page.viewportSize()!.width >= 1024) await expect(caption).toBeVisible();
    else await expect(caption).toBeHidden();
    expect(await wordmark.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const box = (await wordmark.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(116);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "light");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expectBrandLogo(header);
  await expectBrandLogo(footer);
  const headerFits = await header.evaluate((element) => element.scrollWidth <= window.innerWidth);
  expect(headerFits).toBe(true);
  const shortcuts = header.getByRole("navigation", { name: "首页快捷导航" });
  if (await page.evaluate(() => matchMedia("(min-width: 960px)").matches)) {
    await expect(shortcuts.getByRole("link")).toHaveText(["知识库", "社区", "工具", "订阅"]);
    await expect(shortcuts.getByRole("link", { name: "社区", exact: true })).toHaveAttribute("href", "/community/idea_sharing");
    await expect(header.getByRole("link", { name: "登录" })).toHaveAttribute("href", "/login");
    await expect(header.getByRole("link", { name: "搜索" })).toHaveAttribute("href", "/knowledge#knowledge-search");
    await expect(header.getByRole("link", { name: "我的辅导" })).toHaveAttribute("href", "/tutoring");
  } else {
    await expect(shortcuts).toBeHidden();
    await expect(header.getByRole("link", { name: "社区", exact: true })).toHaveAttribute("href", "#home-community");
  }
  await expect(header.getByRole("button")).toHaveCount(1);
  await expect(header.getByRole("button", { name: "展开主导航", exact: true })).toBeInViewport();
  const logoAsset = await request.get("/images/brand/academy-city-neon-logo.webp");
  expect(logoAsset.headers()["content-type"]).toContain("image/webp");
  expect((await logoAsset.body()).subarray(8, 12).toString("ascii")).toBe("WEBP");
  const icon = await request.get("/icon/192");
  expect(icon.ok()).toBe(true);
  expect(icon.headers()["content-type"]).toContain("image/png");
  expect((await icon.body()).subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  await page.screenshot({ path: testInfo.outputPath("academy-home.png"), animations: "disabled" });

  await page.goto("/tools");
  await expectBrandLogo(header);
  await expectBrandLogo(footer);
  const logo = (await header.getByRole("link", { name: "学园都市首页" }).boundingBox())!;
  const nextControl = header.locator(".academy-site-header__navigation:visible, .academy-site-header__controls:visible").first();
  expect(logo.x + logo.width).toBeLessThanOrEqual((await nextControl.boundingBox())!.x);
  await header.getByRole("link", { name: "学园都市首页" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the compact crystal leaves room for the directory and enlarged navigation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/knowledge/books");
  const brand = page.getByRole("banner").getByRole("link", { name: "学园都市首页" });
  await expect(brand.getByRole("img", { name: "学园都市 / ACADEMY CITY" })).toBeVisible();
  await expect(brand.getByText("学园都市", { exact: true })).toBeHidden();
  await expect(page.getByRole("link", { name: "浏览图书目录" })).toBeInViewport();
  await brand.focus();
  await expect(brand).toBeFocused();
  await expect(brand).toHaveCSS("outline-style", "solid");
  await brand.press("Enter");
  await expect(page).toHaveURL(/\/$/);
  await expect(brand.getByText("学园都市", { exact: true })).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  for (const width of [640, 960, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    const menu = page.getByRole("button", { name: "展开主导航" });
    await expect(menu).toBeInViewport({ ratio: 1 });
    expect(await brand.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
});

test("appearance changes the full color system and survives reload", async ({ page }) => {
  await page.goto("/");
  const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background"));
  await page.getByRole("button", { name: "展开主导航", exact: true }).click();
  await page.getByRole("button", { name: "网站外观", exact: true }).click();
  await page.getByRole("button", { name: /星夜紫/ }).click();
  const primary = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--theme-accent").trim());
  expect(primary).toBe("#6551a8");
  await page.getByRole("button", { name: "深色" }).click();
  const after = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background"));
  expect(after).not.toBe(before);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-theme", "star");
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "dark");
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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("登录学园都市");
});

test("account creation and recovery routes are available", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "创建账号" })).toBeVisible();
  await expect(page.getByRole("link", { name: "忘记密码" })).toBeVisible();
  await page.getByRole("link", { name: "创建账号" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("加入学园都市");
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
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("登录学园都市");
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

test("subscription switches between membership, mentors and courses using the keyboard", async ({ page }) => {
  await page.goto("/subscribe");
  const main = page.getByRole("main");
  const sections = main.getByRole("navigation", { name: "订阅内容" });
  const plans = sections.getByRole("link", { name: "会员方案", exact: true });
  const mentors = sections.getByRole("link", { name: "导师辅导", exact: true });
  const courses = sections.getByRole("link", { name: "课程", exact: true });
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("订阅");
  await expect(sections.getByRole("link")).toHaveText(["会员方案", "导师辅导", "课程"]);
  await expect(plans).toHaveAttribute("href", "/subscribe");
  await expect(mentors).toHaveAttribute("href", "/subscribe?tab=mentors");
  await expect(courses).toHaveAttribute("href", "/subscribe?tab=courses");
  await expect(plans).toHaveAttribute("aria-current", "page");
  await expect(main.getByRole("link", { name: "会员订单" })).toHaveAttribute("href", "/login?next=%2Fmembership%3Fview%3Dorders%23membership-orders");
  await plans.focus();
  await page.keyboard.press("Tab");
  await expect(mentors).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/subscribe\?tab=mentors$/);
  await expect(mentors).toHaveAttribute("aria-current", "page");
  await expect(plans).not.toHaveAttribute("aria-current", "page");
  await expect(main.getByRole("link", { name: "我的辅导" })).toHaveAttribute("href", "/login?next=%2Ftutoring");
  await expect(main.getByRole("region", { name: "导师目录" })).toBeVisible();
  await mentors.focus();
  await page.keyboard.press("Tab");
  await expect(courses).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/subscribe\?tab=courses$/);
  await expect(sections.locator('a[aria-current="page"]')).toHaveText("课程");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://wavekb.com/subscribe?tab=courses");
  await expect(main.getByRole("link", { name: "我的课程与辅导", exact: true })).toHaveAttribute("href", "/login?next=%2Ftutoring");
  await expect(main.getByRole("region", { name: "导师目录" })).toHaveCount(0);
  await courses.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(mentors).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/subscribe\?tab=mentors$/);
  await expect(mentors).toHaveAttribute("aria-current", "page");
  await plans.press("Enter");
  await expect(page).toHaveURL(/\/subscribe$/);
  await expect(plans).toHaveAttribute("aria-current", "page");
  await expect(mentors).not.toHaveAttribute("aria-current", "page");
  await expect(main.getByRole("region", { name: "导师目录" })).toHaveCount(0);
  await page.goBack();
  await expect(mentors).toHaveAttribute("aria-current", "page");
  await page.reload();
  await expect(mentors).toHaveAttribute("aria-current", "page");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://wavekb.com/subscribe?tab=mentors");
});

test.describe("subscription without client scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("all three sections stay usable at 320px and double text size", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto("/subscribe?tab=mentors");
    const sections = page.getByRole("navigation", { name: "订阅内容" });
    for (const name of ["导师辅导", "课程", "会员方案"]) {
      if (name !== "导师辅导") await sections.getByRole("link", { name, exact: true }).click();
      await expect(sections.locator('a[aria-current="page"]')).toHaveText(name);
      // With page scripts disabled there is no style load event for addStyleTag.
      await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
      await expect(page.locator("html")).toHaveCSS("font-size", "32px");
      await expect(sections.getByRole("link")).toHaveCount(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(320);
      for (const card of await page.locator(".academy-plan-card, .academy-course-panel__content, .academy-mentor-card").all()) {
        expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth), name).toBeLessThanOrEqual(1);
      }
    }
  });
});

for (const [path, label, canonical] of [
  ["/mentors", "导师辅导", "/subscribe?tab=mentors"],
  ["/membership/plans", "会员方案", "/subscribe"],
  ["/courses", "课程", "/subscribe?tab=courses"],
] as const) {
  test(`legacy public catalog ${path} retains its matching subscription content`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://wavekb.com${canonical}`);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("订阅");
    const sections = main.getByRole("navigation", { name: "订阅内容" });
    await expect(sections.locator('a[aria-current="page"]')).toHaveText(label);
    if (path === "/mentors") {
      const directory = main.getByRole("region", { name: "导师目录" });
      await expect(directory.getByRole("list", { name: "导师列表" }).or(directory.getByText(/暂时无法读取导师目录|暂无已上架的导师/))).toBeVisible();
      await expect(main.getByText("导师服务直接结算，到账后由导师确认", { exact: true })).toBeVisible();
    } else if (path === "/courses") {
      const catalog = main.getByRole("region", { name: "课程目录" });
      const fallback = main.getByRole("heading", { name: /^(当前暂无可购买课程|课程目录暂时无法读取)$/ });
      await expect(catalog.or(fallback)).toBeVisible();
      await expect(main.getByRole("link", { name: "我的课程与辅导", exact: true })).toHaveAttribute("href", "/login?next=%2Ftutoring");
      await expect(main.getByRole("navigation", { name: "学园入口" })).toHaveCount(0);
      await expect(main.getByRole("region", { name: "导师目录" })).toHaveCount(0);
    } else {
      await expect(main.getByText("仅支持 USDT · 一次性付款 · 不自动续费", { exact: true })).toBeVisible();
      await expect(main.getByRole("region", { name: "导师目录" })).toHaveCount(0);
    }
  });
}

test("knowledge search opens a fully migrated article", async ({ page }) => {
  await page.goto("/knowledge");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("知识库");
  await page.getByLabel("搜索知识标题和正文").fill("购买力指数");
  await page.getByRole("link", { name: /名义价格与定值价格应并行检查/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("名义价格与定值价格应并行检查");
  await expect(page.getByRole("heading", { name: "类型与使用边界" })).toBeVisible();
  await expect(page.getByText(/知识类型：METHOD/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "原书来源", exact: true })).toBeVisible();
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
    const cover = page.getByRole("link", { name: title, exact: true }).locator("img");
    await cover.scrollIntoViewIfNeeded();
    await expect(cover).toBeVisible();
    await expect(cover).toHaveCSS("object-fit", "contain");
    await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  }
  await page.locator('a[href="/knowledge/books/elliott-wave-natural-law"]').click();
  const naturalPdf = page.getByRole("link", { name: "查看 学园都市蒸馏 PDF" });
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
  await expect(page.getByRole("link", { name: "查看 学园都市蒸馏 PDF" })).toHaveAttribute("href", "/assets/books/chan-theory-complete-distilled.pdf");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.goto("/knowledge");
  await page.getByLabel("搜索知识标题和正文").fill("缠中说禅");
  const chanBookResult = page.getByRole("region", { name: "搜索全部知识库" }).locator('a[href="/knowledge/books/chan-theory-complete"]');
  await expect(chanBookResult).toHaveCount(1);
  await chanBookResult.click();
  await expect(page).toHaveURL(/\/knowledge\/books\/chan-theory-complete$/);
});

test("shared search works on interior pages and the mobile menu stays compact", async ({ page }, testInfo) => {
  await page.goto("/subscribe?tab=courses");
  const banner = page.getByRole("banner");
  const search = banner.getByRole("link", { name: "搜索知识库", exact: true });
  if (testInfo.project.name === "mobile-chromium") {
    await expect(search).toBeHidden();
    await banner.getByRole("button", { name: "展开主导航" }).click();
    await expect(banner.getByRole("navigation", { name: "移动主导航" }).getByRole("link")).toHaveCount(4);
    return;
  }
  await expect(search).toHaveAttribute("href", "/knowledge#knowledge-search");
  await search.press("Enter");
  const dialog = page.getByRole("dialog", { name: "搜索知识库" });
  await expect(dialog.getByRole("searchbox")).toBeFocused();
  await dialog.getByRole("searchbox").fill("平台形");
  await expect(dialog.getByRole("status")).toContainText("条结果");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(search).toBeFocused();
  await page.keyboard.press("Control+k");
  await dialog.getByRole("link", { name: /这段回调算锯齿还是平台/ }).click();
  await expect(page).toHaveURL(/\/knowledge\/questions\/q-zigzag-flat$/);
  await expect(dialog).toBeHidden();
});
