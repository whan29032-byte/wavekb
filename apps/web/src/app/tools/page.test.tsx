import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import ToolsPage from "./page";

afterEach(cleanup);

it("links the Academy tools hub to every existing product surface without recreating it", () => {
  render(<ToolsPage />);
  expect(screen.getByRole("heading", { level: 1, name: "工具" })).toBeDefined();
  expect(screen.getByRole("link", { name: "查波浪规则" }).getAttribute("href")).toBe("/knowledge/ask");
  expect(screen.getAllByRole("link")).toHaveLength(7);
  const directory = screen.getByRole("navigation", { name: "工具入口" });
  expect(within(directory).getAllByRole("link").map((link) => [
    link.getAttribute("href"),
    link.querySelector('[data-home-glyph][aria-hidden="true"]')?.getAttribute("data-home-glyph"),
  ])).toEqual([
    ["/knowledge", "library"],
    ["/community/idea_sharing", "discussion"],
    ["/workbench", "analysis"],
    ["/leaderboard", "leaderboard"],
    ["/rewards", "rewards"],
    ["/research", "report"],
  ]);
});
