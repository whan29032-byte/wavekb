import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { HomeResources } from "./home-resources";

afterEach(cleanup);

it("links each subscription tab and both personal services from the home subscription region", () => {
  render(<HomeResources />);
  const region = within(screen.getByRole("region", { name: "订阅" }));
  expect(region.getByRole("heading", { level: 2 }).textContent).toBe("订阅");
  const learning = within(region.getByRole("navigation", { name: "订阅" }));
  expect(learning.getAllByRole("link").map((link) => [
    link.querySelector("strong")?.textContent, link.getAttribute("href"),
  ])).toEqual([
    ["会员方案", "/subscribe"],
    ["导师辅导", "/subscribe?tab=mentors"],
    ["课程", "/subscribe?tab=courses"],
    ["我的辅导", "/tutoring"],
    ["我的会员", "/membership"],
  ]);
  expect(learning.getByRole("link", { name: /^课程/ }).textContent).toContain("授课导师");
  expect(screen.getByRole("link", { name: "浏览工具" }).getAttribute("href")).toBe("/tools");
});
