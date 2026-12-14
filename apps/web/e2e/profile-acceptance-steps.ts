import { expect, type Page } from "@playwright/test";

// Exercise the identical owner-only navigation in Storybook and on the deployed profile.
export async function verifyOwnerShortcuts(page: Page) {
  const shortcuts = page.getByRole("navigation", { name: "个人中心快捷入口", exact: true });
  const destinations = [
    ["我的会员", "/membership"],
    ["会员订单", "/membership?view=orders#membership-orders"],
    ["我的辅导", "/tutoring"],
  ] as const;
  await expect(shortcuts.getByRole("link")).toHaveText(destinations.map(([label]) => label));
  for (const [name, href] of destinations) {
    const link = shortcuts.getByRole("link", { name, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", href);
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
}
