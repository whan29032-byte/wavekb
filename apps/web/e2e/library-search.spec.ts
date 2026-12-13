import { expect, test } from "@playwright/test";

test("a reader can resume an expanded search on return and reload without forwarding the query", async ({ page }) => {
  await page.goto("/knowledge#knowledge-search");
  const search = page.getByRole("region", { name: "搜索全部知识库" });
  const input = search.getByRole("searchbox");
  await input.fill("锯齿");
  await expect(search.getByRole("link").first()).toHaveAttribute("href", "/knowledge/questions/q-zigzag-flat");
  await expect(search.getByRole("link").nth(1)).toHaveAttribute("href", "/knowledge/unit-ewp-rule-zigzag");
  await search.getByRole("button", { name: /延伸阅读/ }).click();
  await expect(search.getByRole("heading", { name: "延伸阅读" })).toBeVisible();
  await search.getByRole("button", { name: /原书页/ }).click();
  await search.getByRole("button", { name: /查看更多结果/ }).click();
  const links = search.getByRole("link");
  const destination = links.nth(15);
  const href = await destination.getAttribute("href");
  expect(href).toMatch(/^\/knowledge\/books\/elliott-wave-principle-eleventh-edition#page-\d+$/);
  expect(new URL(page.url()).search).toBe("");
  await destination.click();
  await expect(page).toHaveURL(new URL(href!, page.url()).href);
  await page.goBack();
  for (const refresh of [false, true]) {
    if (refresh) await page.reload();
    await expect(input).toHaveValue("锯齿");
    await expect(search.getByRole("button", { name: /原书页/ })).toHaveAttribute("aria-pressed", "true");
    await expect(links).toHaveCount(24);
    await expect(destination).toBeFocused();
    await expect(destination).toBeInViewport();
  }
  await input.fill("没有这个词条");
  await expect(search.getByRole("link", { name: "按问题查阅" })).toHaveAttribute("href", /\?section=questions#core-questions$/);
});
