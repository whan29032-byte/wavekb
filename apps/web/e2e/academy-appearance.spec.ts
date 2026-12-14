import { expect, test } from "@playwright/test";

test("a fresh visitor gets light surfaces before hydration on a dark system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "light");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-theme", "wave");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(246, 249, 252)");
});

test("an explicit violet theme keeps its saved paper through system theme changes", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("wavekb:appearance:v1", JSON.stringify({ theme: "violet", mode: "system" })));
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/tools");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(250, 248, 255)");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(26, 21, 39)");
});

test("a legacy saved system preference still follows changes in the operating system", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("wavekb:appearance:v1", JSON.stringify({ theme: "sakura", mode: "system" })));
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-wavekb-mode", "system");
  await expect(root).toHaveAttribute("data-wavekb-theme", "sakura");
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveCSS("color-scheme", "dark");
});

test("dark applies to the common shell, persists through navigation and resets to light", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "展开主导航" }).click();
  const modeTrigger = page.getByRole("button", { name: "网站外观", exact: true });
  await modeTrigger.click();
  await page.getByRole("button", { name: "深色", exact: true }).click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.keyboard.press("Escape");
  await page.getByRole("navigation", { name: "主导航", exact: true }).getByRole("link", { name: "知识库", exact: true }).click();
  await expect(page).toHaveURL(/\/knowledge\/?$/);
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "dark");
  const secondTab = await context.newPage();
  await secondTab.goto("/tools");
  await expect(secondTab.locator("html")).toHaveAttribute("data-wavekb-mode", "dark");
  await secondTab.close();
  await modeTrigger.click();
  await page.getByRole("button", { name: "恢复默认" }).click();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "light");
});

test("storage-denied visitors can switch the current page without a reload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    const write = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (key === "wavekb:appearance:v1") throw new DOMException("Blocked", "SecurityError");
      return read.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key === "wavekb:appearance:v1") throw new DOMException("Blocked", "SecurityError");
      write.call(this, key, value);
    };
  });
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-wavekb-mode", "light");
  await page.getByRole("button", { name: "展开主导航" }).click();
  await page.getByRole("button", { name: "网站外观", exact: true }).click();
  await page.getByRole("button", { name: "深色", exact: true }).click();
  await expect(root).toHaveCSS("color-scheme", "dark");
});

test("the site header aligns with the directory and compact sign-in avoids the landscape", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/tools");
    const brand = page.getByRole("banner").getByRole("link", { name: "学园都市首页" });
    const heading = page.getByRole("heading", { level: 1, name: "工具" });
    expect(Math.abs((await heading.boundingBox())!.x - (await brand.boundingBox())!.x)).toBeLessThan(1);
    await page.goto("/login");
    const intro = page.getByRole("main").locator("header");
    const background = await intro.evaluate((el) => getComputedStyle(el).backgroundImage);
    if (width === 390) expect(background).toBe("none");
    else expect(background).toContain("academy-city-landscape.webp");
    await expect(page.getByRole("link", { name: "忘记密码" })).toHaveAttribute("href", /^\/recover/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
});
