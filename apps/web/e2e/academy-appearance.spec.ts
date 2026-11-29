import { expect, test } from "@playwright/test";

test("a fresh visitor gets dark surfaces before hydration on a light system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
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

test("light applies to the common shell, persists through navigation and resets to dark", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const modeTrigger = page.getByRole("button", { name: "网站外观", exact: true });
  await modeTrigger.click();
  await page.getByRole("button", { name: "明亮", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "light");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "展开主导航" }).click();
  await page.getByRole("navigation", { name: "移动主导航" }).getByRole("link", { name: "知识库", exact: true }).click();
  await expect(page).toHaveURL(/\/knowledge\/?$/);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "light");
  const secondTab = await context.newPage();
  await secondTab.goto("/tools");
  await expect(secondTab.locator("html")).toHaveAttribute("data-wavekb-mode", "light");
  await secondTab.close();
  await modeTrigger.click();
  await page.getByRole("button", { name: "恢复默认" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "dark");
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
  await expect(root).toHaveAttribute("data-wavekb-mode", "dark");
  await page.getByRole("button", { name: "网站外观", exact: true }).click();
  await page.getByRole("button", { name: "明亮", exact: true }).click();
  await expect(root).toHaveCSS("color-scheme", "light");
});
