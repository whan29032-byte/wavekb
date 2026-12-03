import { join } from "node:path";
import { expect, test } from "@playwright/test";
import sharp from "sharp";

const screens = [
  { screen: "membership", story: "membership-publicplans--test-purchase-preview", heading: "订阅" },
  { screen: "courses", story: "academy-course-catalog--published-offers", heading: "课程" },
  { screen: "mentors", story: "academy-mentor-catalog--published", heading: "导师" },
] as const;
const viewports = [
  { width: 320, height: 900 },
  { width: 390, height: 900 },
  { width: 768, height: 900 },
  { width: 1280, height: 900 },
  { width: 1440, height: 900 },
  { width: 2007, height: 783 },
];

function luminance(red: number, green: number, blue: number) {
  return [red, green, blue].reduce((sum, value, index) => {
    const srgb = value / 255;
    return sum + [0.2126, 0.7152, 0.0722][index] * (srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4);
  }, 0);
}

for (const viewport of viewports) {
  for (const entry of screens) {
    test(`${entry.screen} Academy storefront at ${viewport.width}×${viewport.height}`, async ({ page }, testInfo) => {
      const errors: string[] = [];
      const externalRequests: string[] = [];
      const legacyLandscapeRequests: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
      page.on("request", (request) => {
        if (/^https?:/.test(request.url()) && new URL(request.url()).hostname !== "127.0.0.1") externalRequests.push(request.url());
        if (request.url().includes("academy-city-landscape.png")) legacyLandscapeRequests.push(request.url());
      });
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await page.goto(`/iframe.html?id=${entry.story}&viewMode=story`);
      await expect(page.getByRole("heading", { level: 1, name: entry.heading })).toBeVisible();
      const shell = page.locator("main.academy-page-shell");
      await expect(shell).toHaveAttribute("data-academy-variant", "display");
      await expect(shell.locator(".academy-page-shell__landscape")).toHaveCount(0);
      await expect(shell).not.toHaveCSS("background-image", /academy-city-landscape\.png/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await expect(shell.locator(".academy-page-shell__footer").getByRole("listitem").filter({ hasText: /^USDT (TRC20|BEP20)$/ })).toHaveCount(2);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].filter((image) => image.getClientRects().length > 0).map((image) => image.decode()));
      });

      const screenshot = `academy-${entry.screen}-${viewport.width}x${viewport.height}.png`;
      const capture = process.env.ACADEMY_CAPTURE_DIR;
      await page.screenshot({ path: capture ? join(capture, screenshot) : testInfo.outputPath(screenshot), animations: "disabled" });

      const isCoursePage = entry.screen === "courses";
      const current = isCoursePage ? "page" : "location";
      const header = page.getByRole("banner");
      if (viewport.width < 1024) {
        expect((await header.boundingBox())?.height).toBeLessThanOrEqual(65);
        const trigger = page.getByRole("button", { name: "展开主导航" });
        await trigger.focus();
        await page.keyboard.press("Enter");
        const menu = page.getByRole("navigation", { name: "移动主导航" });
        const links = menu.getByRole("link");
        await expect(links).toHaveText(["知识库", "社区", "工具", "订阅"]);
        const subscription = menu.getByRole("link", { name: "订阅", exact: true });
        await expect(subscription).toHaveAttribute("href", "/courses");
        await expect(subscription).toHaveAttribute("aria-current", current);
        await expect(links.first()).toBeFocused();
        for (let index = 1; index < 4; index++) {
          await page.keyboard.press("Tab");
          await expect(links.nth(index)).toBeFocused();
        }
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
        await expect(trigger).toBeFocused();
      } else {
        const navigation = page.getByRole("navigation", { name: "主导航", exact: true });
        const activeNavLabel = isCoursePage ? "课程" : "订阅";
        await expect(navigation.getByRole("link", { name: activeNavLabel, exact: true })).toHaveAttribute("aria-current", current);
        await expect(navigation.getByRole("link", { name: activeNavLabel, exact: true })).toHaveAttribute("href", "/courses");
        await expect(header).toHaveCSS("position", isCoursePage ? "fixed" : "sticky");
      }
      if (entry.screen === "membership") {
        if (viewport.width === 320 || viewport.width === 2007) {
          const benefitSelector = ".academy-plan-card__body > span:last-child > span:first-child";
          const benefitRows = page.locator(benefitSelector);
          await expect(benefitRows).toHaveCount(2);
          for (const row of await benefitRows.all()) {
            const color = await row.evaluate((element) => getComputedStyle(element).color);
            const [red, green, blue] = color.match(/\d+/g)?.map(Number) ?? [];
            const foreground = luminance(red, green, blue);
            const underlying = await row.screenshot({ style: `${benefitSelector} { color: transparent !important; }` });
            const pixels = await sharp(underlying).removeAlpha().raw().toBuffer();
            let minimum = Infinity;
            for (let i = 0; i < pixels.length; i += 3) {
              const background = luminance(pixels[i], pixels[i + 1], pixels[i + 2]);
              minimum = Math.min(minimum, (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05));
            }
            expect(minimum, `plan benefits at ${viewport.width}px, including over the artwork`).toBeGreaterThanOrEqual(4.5);
            testInfo.annotations.push({ type: "contrast", description: `${(await row.textContent())}: ${minimum.toFixed(2)}:1` });
          }
        }
        const vip = page.getByRole("link", { name: "立即订阅 VIP 会员" });
        const svip = page.getByRole("link", { name: "立即订阅 SVIP 会员" });
        await expect(vip).toHaveAttribute("href", "/login?next=%2Fmembership%3Fplan%3Dvip%23membership-checkout");
        await expect(svip).toHaveAttribute("href", "/login?next=%2Fmembership%3Fplan%3Dsvip%23membership-checkout");
        await expect(shell.getByText(/USDT \/ 年/)).toHaveCount(2);
        await vip.focus();
        await expect(vip).toBeFocused();
        expect((await vip.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        await expect(page.locator("body")).not.toContainText(/0x11111111|TLa2f6VPqDgRE67v/);
        await expect(shell.getByRole("heading", { name: "导师目录" })).toHaveCount(0);
        await expect(shell.getByText(/导师服务 8 折/)).toBeVisible();
      }
      expect(errors).toEqual([]);
      expect(externalRequests).toEqual([]);
      expect(legacyLandscapeRequests).toEqual([]);
    });
  }
}
