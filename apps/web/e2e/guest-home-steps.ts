import { expect, type Page } from "@playwright/test";

export async function verifyGuestHomeAccount(page: Page) {
  await expect(page).toHaveURL("/");
  const header = page.getByRole("banner");
  if (page.viewportSize()!.width < 960) {
    await header.getByRole("button", { name: "展开主导航", exact: true }).click();
  }
  // The discussion section also links to login, with its own return destination.
  const login = header.getByRole("link", { name: "登录", exact: true });
  await expect(login).toBeVisible();
  await expect(login).toHaveAttribute("href", "/login");
  await expect(header.getByRole("button", { name: "退出登录", exact: true })).toHaveCount(0);
  return login;
}
