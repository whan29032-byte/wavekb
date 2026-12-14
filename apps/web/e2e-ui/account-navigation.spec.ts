import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  expect(["127.0.0.1", "localhost", "[::1]"]).toContain(new URL(origin).hostname);
  await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
});

for (const width of [320, 390]) {
  for (const variant of ["home", "interior"] as const) {
    test(`signed-in ${variant} account menu reflows and returns focus at ${width}px with 200% text`, async ({ page }) => {
      const height = 667;
      await page.setViewportSize({ width, height });
      await page.goto(`/iframe.html?id=shell-site-header--signed-in-${variant}&viewMode=story`, { waitUntil: "domcontentloaded" });

      const header = page.getByRole("banner");
      await expect(header).toHaveAttribute("data-academy-chrome", variant === "home" ? "landing" : "top", { timeout: 20_000 });
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await expect(page.locator("html")).toHaveCSS("font-size", "32px");
      if (variant === "home") await header.getByRole("button", { name: "展开主导航" }).click();
      const trigger = header.locator('summary[aria-label="账户菜单"]');
      await expect(trigger).toBeVisible();
      await trigger.focus();
      await page.keyboard.press("Enter");

      const panel = header.getByRole("navigation", { name: "账户导航" });
      await expect(panel).toBeVisible();
      const [headerBox, menuBox, triggerBox] = await Promise.all([header.boundingBox(), panel.boundingBox(), trigger.boundingBox()]);
      expect(menuBox!.x).toBeGreaterThanOrEqual(8);
      expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(width - 8);
      if (variant === "interior") expect(menuBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height);
      else expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(triggerBox!.y);
      expect(menuBox!.y).toBeGreaterThanOrEqual(0);
      expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(height);
      expect(triggerBox!.width).toBeGreaterThanOrEqual(44);
      expect(triggerBox!.height).toBeGreaterThanOrEqual(44);
      expect(await panel.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(await panel.evaluate((element) => element.clientWidth));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

      const profile = panel.getByRole("link", { name: /个人中心/ });
      const signOut = panel.getByRole("button", { name: "退出登录" });
      await expect(profile).toHaveAttribute("href", "/member/123456");
      await expect(profile.getByText("UID 123456", { exact: true })).toBeVisible();
      await expect(signOut).toBeEnabled();
      for (const action of [profile, signOut]) {
        const bounds = await action.boundingBox();
        expect(bounds!.height).toBeGreaterThanOrEqual(44);
        expect(bounds!.width).toBeGreaterThanOrEqual(44);
        await page.keyboard.press("Tab");
        await expect(action).toBeFocused();
      }

      await page.keyboard.press("Shift+Tab");
      await expect(profile).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  }
}

test("leaving the account disclosure closes it inside the homepage menu", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto("/iframe.html?id=shell-site-header--signed-in-home&viewMode=story", { waitUntil: "domcontentloaded" });
  const menuTrigger = page.getByRole("button", { name: "展开主导航" });
  await expect(menuTrigger).toBeVisible({ timeout: 20_000 });
  await menuTrigger.click();
  const dialog = page.getByRole("dialog", { name: "网站导航" });
  const account = page.locator('summary[aria-label="账户菜单"]');
  const accountPanel = page.getByRole("navigation", { name: "账户导航" });
  const appearance = dialog.getByRole("button", { name: "网站外观" });

  await account.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(accountPanel.getByRole("link", { name: /个人中心/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(accountPanel.getByRole("button", { name: "退出登录" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(accountPanel.getByRole("link", { name: /个人中心/ })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(account).toBeFocused();
  await expect(accountPanel).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(appearance).toBeFocused();
  await expect(accountPanel).toBeHidden();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(menuTrigger).toBeFocused();
});

test("opens appearance inside the modal and dismisses the two layers in order", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/iframe.html?id=shell-site-header--signed-in-home&viewMode=story", { waitUntil: "domcontentloaded" });
  const trigger = page.getByRole("button", { name: "展开主导航" });
  await expect(trigger).toBeVisible({ timeout: 20_000 });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "网站导航" });
  const appearance = dialog.getByRole("button", { name: "网站外观" });
  await appearance.click();

  const panel = dialog.getByRole("region", { name: "网站外观设置" });
  await expect(panel).toBeFocused();
  await panel.getByRole("button", { name: "深色", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-wavekb-mode", "dark");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(appearance).toBeFocused();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
