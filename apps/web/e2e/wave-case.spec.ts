import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const example = "/knowledge/questions/q-zigzag-flat";

async function capture(page: Page, name: string) {
  const output = process.env.WAVE_CASE_CAPTURE_DIR;
  if (output) await page.screenshot({ animations: "disabled", scale: "css", path: join(output, name + ".png") });
}

async function expectNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
}

for (const width of [320, 390, 768, 1280, 1440]) {
  for (const mode of ["light", "dark"]) {
    test(`guest follows the annotated case at ${width}px in ${mode} mode`, async ({ page }, testInfo) => {
      const touch = testInfo.project.use.hasTouch;
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await page.addInitScript((mode) => localStorage.setItem("wavekb:appearance:v1", JSON.stringify({ mode, theme: "wave" })), mode);
      await page.goto("/");
      const link = page.locator("[data-nyatwa-hero]").getByRole("link", { name: /看完整图解/ });
      await expect(link).toHaveAttribute("href", example);
      await expect(link).toBeInViewport({ ratio: 1 });
      await expectNoOverflow(page);
      if (!touch) await capture(page, `home-${width}-${mode}`);
      if (touch) await link.tap();
      else await link.press("Enter");
      const study = page.getByRole("region", { name: "这段反弹够高吗？" });
      const raw = study.getByRole("radio", { name: "看原图" });
      await expect(raw).toBeChecked();
      const point = study.locator("fieldset").getByText("B 84");
      await expect(point).toBeHidden();
      await expect(study.getByText("先找两个转折点。")).toBeVisible();
      if (touch) await study.getByText("标出三浪", { exact: true }).tap();
      else await raw.press("ArrowRight");
      await expect(study.getByRole("radio", { name: "标出三浪" })).toBeChecked();
      await expect(point).toBeVisible();
      await expect(study.getByText("90% 线 · 96")).toBeHidden();
      if (touch) await study.getByText("检验平台", { exact: true }).tap();
      else await page.keyboard.press("ArrowRight");
      await expect(study.getByRole("radio", { name: "检验平台" })).toBeChecked();
      await expect(study.getByText("90% 线 · 96")).toBeVisible();
      await expect(study.getByText(/60%，低于平台形/)).toBeVisible();
      await expectNoOverflow(page);
      await study.scrollIntoViewIfNeeded();
      if (!touch) await capture(page, `case-${width}-${mode}`);
      await expect(study.getByRole("link", { name: /去社区提问/ })).toHaveAttribute("href", "/community/question_answers/new?count=5-8");
      await study.getByRole("link", { name: /核对两种浪形/ }).click();
      await expect(page.locator("#question-stage-rule_exclusion")).toBeInViewport();
    });
  }
}

test("library search connects the home question and the rule without dropping later results", async ({ page }, testInfo) => {
  await page.goto("/knowledge#knowledge-search");
  const search = page.getByRole("region", { name: "搜索全部知识库" });
  const input = search.getByRole("searchbox");
  const results = search.getByRole("link");
  await input.fill("这段回调算锯齿还是平台？");
  await expect(results.first()).toHaveAttribute("href", example);
  await input.fill("锯齿");
  await expect(search.locator('a[href="/knowledge/unit-ewp-rule-zigzag"]')).toBeVisible();
  await expect(results.first()).toHaveAttribute("href", example);
  await expectNoOverflow(page);
  await search.evaluate((element) => element.scrollIntoView({ block: "start", behavior: "instant" }));
  await capture(page, "search-" + testInfo.project.name);
  const count = await results.count();
  await search.getByRole("button", { name: /查看更多结果/ }).click();
  await expect(results.nth(count)).toBeFocused();
  await page.reload();
  await expect(input).toHaveValue("锯齿");
  await results.first().click();
  await expect(page.getByRole("heading", { name: "这段反弹够高吗？" })).toBeVisible();
});

test("guests can compare counts before login and keep the annotation through the return URL", async ({ page }, testInfo) => {
  await page.goto("/#home-community");
  const exampleLink = page.getByRole("link", { name: /试试两种标法/ });
  await expect(exampleLink).toBeVisible();
  await exampleLink.click();
  const comparison = page.locator("#compare-counts");
  await expect(comparison).toBeVisible();
  await expect(comparison).toContainText("46.7%");
  await comparison.getByLabel("A 浪终点").selectOption("5");
  await comparison.getByLabel("B 浪终点").selectOption("6");
  await expect(comparison).toContainText("回撤 40%");
  await expectNoOverflow(page);
  await comparison.scrollIntoViewIfNeeded();
  await capture(page, "compare-" + testInfo.project.name);
  await comparison.getByRole("link", { name: /带着我的标法/ }).click();
  await expect(page).toHaveURL(url => url.pathname === "/login" && url.searchParams.get("next") === "/community/question_answers/new?count=5-6");
});

test("the reader chooses which public page returns to the home shelf", async ({ page }) => {
  await page.goto(example);
  const pin = page.getByRole("button", { name: "存到首页", exact: true });
  await pin.click();
  await expect(page.getByRole("button", { name: /已存到首页/ })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  const shelf = page.getByRole("navigation", { name: "我的阅读清单" });
  await expect(shelf.getByRole("link")).toHaveAttribute("href", example);
  await shelf.getByRole("link").click();
  await page.getByRole("button", { name: /已存到首页/ }).click();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await page.goto("/");
  await expect(shelf).toHaveCount(0);
});

test.describe("server-rendered case", () => {
  test.use({ javaScriptEnabled: false, serviceWorkers: "block" });

  test("keeps the graph and controls usable without scripts or cloud assets at 200% text", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.route("**/images/nyatwa/cloud-*.webp", (route) => route.abort());
    await page.goto("/");
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await expectNoOverflow(page);
    await page.getByRole("link", { name: /看完整图解/ }).click();
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    const study = page.getByRole("region", { name: "这段反弹够高吗？" });
    await study.getByText("检验平台", { exact: true }).click();
    await expect(study.getByText("90% 线 · 96")).toBeVisible();
    await expect(study.getByText(/60%，低于平台形/)).toBeVisible();
    await expectNoOverflow(page);
  });
});
