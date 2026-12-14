import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { HomeFeatureScenes } from "./home-feature-scenes";

afterEach(cleanup);

it.each([true, false])("prioritizes study for visitors and discussion for members (guest=%s)", guest => {
  const { container } = render(<HomeFeatureScenes guest={guest} recentDiscussions={<p>当前可读内容</p>} />);
  const headings = [...container.querySelectorAll("h2")].slice(0, 3).map(heading => heading.textContent);
  expect(headings).toEqual(guest ? ["从问题学起", "原书导读", "公开练习"] : ["最近讨论", "从问题学起", "原书导读"]);
  const community = within(screen.getByRole("region", { name: guest ? "公开练习" : "最近讨论" }));
  expect(community.getByText("当前可读内容")).toBeDefined();
  expect(community.getByRole("link", { name: "发帖" }).getAttribute("href")).toBe("/community/idea_sharing/new");
  const guide = within(screen.getByRole("navigation", { name: "原书导读页码" }));
  expect(guide.getAllByRole("link").map(link => link.getAttribute("href")?.split("#")[1])).toEqual(["page-31", "page-57", "page-60"]);
});
