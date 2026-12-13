import { join } from "node:path";
import { expect, test } from "@playwright/test";
import sharp from "sharp";

const screens = [
  { screen: "membership", story: "membership-publicplans--test-purchase-preview", section: "会员方案" },
  { screen: "courses", story: "academy-course-catalog--published-offers", section: "课程" },
  { screen: "mentors", story: "academy-mentor-catalog--published", section: "导师辅导" },
] as const;
const publicLinks = ["知识库", "社区", "工具", "订阅"];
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
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("订阅");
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

      const header = page.getByRole("banner");
      await expect(header).toHaveAttribute("data-academy-chrome", "top");
      await expect(header).toHaveCSS("position", "sticky");
      if (viewport.width < 1024) {
        expect((await header.boundingBox())?.height).toBeLessThanOrEqual(65);
        const trigger = page.getByRole("button", { name: "展开主导航" });
        await trigger.focus();
        await page.keyboard.press("Enter");
        const menu = page.getByRole("navigation", { name: "移动主导航" });
        const links = menu.getByRole("link");
        await expect(links).toHaveText(publicLinks);
        const active = menu.getByRole("link", { name: "订阅", exact: true });
        await expect(active).toHaveAttribute("href", "/subscribe");
        await expect(active).toHaveAttribute("aria-current", "page");
        await expect(links.first()).toBeFocused();
        for (let index = 1; index < publicLinks.length; index++) {
          await page.keyboard.press("Tab");
          await expect(links.nth(index)).toBeFocused();
        }
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
        await expect(trigger).toBeFocused();
      } else {
        const navigation = page.getByRole("navigation", { name: "主导航", exact: true });
        await expect(navigation.getByRole("link")).toHaveText(publicLinks);
        const tools = navigation.getByRole("link", { name: "工具", exact: true });
        const subscribe = navigation.getByRole("link", { name: "订阅", exact: true });
        await expect(tools).toHaveAttribute("href", "/tools");
        await expect(subscribe).toHaveAttribute("href", "/subscribe");
        await tools.focus();
        await page.keyboard.press("Tab");
        await expect(subscribe).toBeFocused();
        await expect(subscribe).toHaveAttribute("aria-current", "page");
      }
      const sections = shell.getByRole("navigation", { name: "订阅内容" });
      await expect(sections.getByRole("link")).toHaveText(["会员方案", "导师辅导", "课程"]);
      const plans = sections.getByRole("link", { name: "会员方案" });
      const mentors = sections.getByRole("link", { name: "导师辅导" });
      const courses = sections.getByRole("link", { name: "课程", exact: true });
      await expect(plans).toHaveAttribute("href", "/subscribe");
      await expect(mentors).toHaveAttribute("href", "/subscribe?tab=mentors");
      await expect(courses).toHaveAttribute("href", "/subscribe?tab=courses");
      await expect(sections.locator('[aria-current="page"]')).toHaveText(entry.section);
      await plans.focus();
      for (const link of [mentors, courses]) {
        await page.keyboard.press("Tab");
        await expect(link).toBeFocused();
      }
      for (const link of [mentors, plans]) {
        await page.keyboard.press("Shift+Tab");
        await expect(link).toBeFocused();
      }
      if (entry.screen === "courses") {
        await expect(shell.getByRole("link", { name: "我的课程与辅导", exact: true })).toHaveAttribute("href", "/login?next=%2Ftutoring");
        await expect(shell.getByRole("navigation", { name: "学园入口" })).toHaveCount(0);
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
