import { expect, test } from "@playwright/test";

test("public local answers are traceable and never transmit the question", async ({ page }) => {
  await page.goto("/knowledge");
  await page.getByRole("main").getByRole("link", { name: "知识问答" }).click();
  await expect(page).toHaveURL(/\/knowledge\/ask$/);
  const input = page.getByRole("textbox", { name: "想核对哪条波浪规则？" });
  const question = "锯齿与平台怎么区分？";
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url(), request.postData() ?? ""));
  await input.fill(question);
  await input.press("Enter");
  const result = page.getByRole("region", { name: "匹配结果" });
  await expect(result).toBeFocused();
  await expect(result).toContainText("5-3-5");
  await expect(result).toContainText("90%");
  await expect(result).toContainText("条目出处 · 第10版");
  await expect(result.getByRole("link", { name: "第 57 页" })).toHaveAttribute("href", /eleventh-edition#page-57$/);
  await expect(page).toHaveURL(/\/knowledge\/ask$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await input.fill("今天可以买入黄金吗");
  await input.press("Enter");
  await expect(result).toContainText("没有找到有充分依据的答案");
  await expect(result.getByRole("article")).toHaveCount(0);
  await input.fill(question);
  await input.press("Enter");
  await result.getByRole("link", { name: "锯齿形调整浪规则" }).click();
  await expect(page.locator("#knowledge-section-0")).toBeInViewport();
  await expect(page.locator("#knowledge-section-0")).toContainText("5-3-5");
  for (const value of [question, "今天可以买入黄金吗"]) {
    expect(requests.join(" ")).not.toContain(value);
    expect(requests.join(" ")).not.toContain(encodeURIComponent(value));
  }
  expect(requests.join(" ")).not.toContain("/api/knowledge/library-index");
});

test("the comparison link opens the cited original page", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/knowledge/ask");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await page.getByRole("button", { name: "这段回调算锯齿还是平台？" }).click();
  await expect(page.getByRole("navigation", { name: "相关问题" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("link", { name: "第 57 页" }).click();
  await expect(page.locator("#page-57")).toBeInViewport();
  await expect(page.locator("#page-57")).toContainText("单锯齿形调整浪");
});
