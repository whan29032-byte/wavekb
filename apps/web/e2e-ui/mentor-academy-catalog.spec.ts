import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 1440]) {
  test(`mentor cards reflow and keep their detail links keyboard accessible at ${width}px`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/iframe.html?id=academy-mentor-catalog--published&viewMode=story");
    await expect(page.getByRole("heading", { level: 1, name: "订阅" })).toBeVisible();
    const sections = page.getByRole("navigation", { name: "订阅内容" });
    await expect(sections.getByRole("link", { name: "导师辅导" })).toHaveAttribute("aria-current", "page");
    await expect(sections.getByRole("link", { name: "会员方案" })).toHaveAttribute("href", "/subscribe");
    await expect(sections.getByRole("link", { name: "课程", exact: true })).toHaveAttribute("href", "/subscribe?tab=courses");
    await expect(page.getByRole("link", { name: "我的辅导", exact: true })).toHaveAttribute("href", "/login?next=%2Ftutoring");
    const directory = page.getByRole("region", { name: "导师目录" });
    const cards = directory.getByRole("article");
    await expect(cards).toHaveCount(2);
    await expect(cards.first().getByText("已开放下单")).toBeVisible();
    await expect(cards.last().getByText("暂未开放下单")).toBeVisible();
    await expect(cards.last().getByRole("link", { name: /查看方案/ })).toHaveAttribute("href", /mentors\/55555555-/);
    await expect(directory.getByText("88 USDT 起")).toBeVisible();
    await expect(cards.first().getByText("服务 30 天 · 每周可提问 3 次")).toBeVisible();
    await expect(page.getByRole("link", { name: "对照会员权益" })).toHaveAttribute("href", "/subscribe");
    const link = directory.getByRole("link", { name: /导师甲/ });
    await expect(link).toHaveAttribute("href", "/mentors/33333333-3333-4333-8333-333333333333");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const first = await cards.nth(0).boundingBox();
    const second = await cards.nth(1).boundingBox();
    expect(first && second).toBeTruthy();
    if (width >= 640) {
      expect(first!.y).toBeCloseTo(second!.y);
      expect(second!.x).toBeGreaterThan(first!.x);
      const firstPrice = await cards.first().getByText("88 USDT 起").boundingBox();
      const secondPrice = await cards.last().getByText("128 USDT 起").boundingBox();
      expect(secondPrice!.y).toBeCloseTo(firstPrice!.y, 0);
      if (width >= 1280) expect(width - second!.x - second!.width).toBeGreaterThan(280);
    } else {
      expect(second!.y).toBeGreaterThan(first!.y + first!.height);
    }
    await page.screenshot({ path: testInfo.outputPath(`mentor-catalog-${width}.png`), fullPage: true });
    await link.focus();
    await expect(link).toBeFocused();
    await expect(page.getByText("导师服务直接结算，到账后由导师确认")).toBeVisible();
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width <= 768) {
      const enlarged = await cards.first().boundingBox();
      expect((await cards.last().boundingBox())!.y).toBeGreaterThan(enlarged!.y + enlarged!.height);
    }
    expect(errors).toEqual([]);
  });
}

test("owner payout controls show exactly two independent address fields", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/iframe.html?id=academy-mentor-course-management--course-cover-editor&viewMode=story");
  const region = page.getByRole("region", { name: "USDT 收款地址" });
  const trc = region.getByRole("textbox", { name: "USDT TRC20 收款地址" });
  const bep = region.getByRole("textbox", { name: "USDT BEP20 收款地址" });
  await expect(region.getByRole("textbox")).toHaveCount(2);
  await trc.fill("TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7");
  await bep.fill("0x1234567890abcdef1234567890abcdef12345678");
  await expect(trc).toHaveValue("TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7");
  await expect(region.getByRole("button", { name: "保存 TRC20 地址" })).toBeEnabled();
  await expect(region.getByRole("button", { name: "保存 BEP20 地址" })).toBeEnabled();
});
