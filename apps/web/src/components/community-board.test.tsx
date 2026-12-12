import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { CommunityBoard } from "./community-board";

afterEach(cleanup);
const defaults = { entries: [], total: 0, hasNext: false, configured: true, page: 1 };

it("keeps direct posting and offers exactly four guided writing destinations", () => {
  render(<CommunityBoard {...defaults} board="video_sharing" page={2} />);
  expect(screen.getByRole("link", { name: "发帖" }).getAttribute("href")).toBe("/community/video_sharing/new");
  const trigger = screen.getByRole("button", { name: "选择板块" });
  const picker = document.getElementById(trigger.getAttribute("popovertarget")!);
  expect(picker?.getAttribute("popover")).toBe("auto");
  const choices = within(picker!).getAllByRole("link", { hidden: true });
  expect(choices.map((link) => link.getAttribute("href"))).toEqual([
    "/community/case_submission/new", "/community/idea_sharing/new",
    "/community/video_sharing/new", "/community/question_answers/new",
  ]);
  expect(choices[2].textContent).toContain("公开复盘当前板块");
  expect(within(screen.getByRole("navigation", { name: "社区板块" })).getByRole("link", { current: "page" }).textContent).toBe("公开复盘");
});

it("preserves a single direct post link on an empty board and hides posting when disconnected", () => {
  const { rerender } = render(<CommunityBoard {...defaults} board="question_answers" />);
  expect(screen.getByRole("link", { name: "发帖" }).getAttribute("href")).toBe("/community/question_answers/new");
  rerender(<CommunityBoard {...defaults} board="question_answers" configured={false} />);
  expect(screen.queryByRole("link", { name: "发帖" })).toBeNull();
  expect(screen.queryByRole("button", { name: "选择板块" })).toBeNull();
  expect(screen.getByRole("heading", { name: "暂无板块数据" })).toBeTruthy();
});
