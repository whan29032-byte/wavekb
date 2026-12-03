import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import ToolsPage from "./page";

afterEach(cleanup);

it("links the Academy tools hub to every existing product surface without recreating it", () => {
  render(<ToolsPage />);
  expect(screen.getByRole("heading", { level: 1, name: "工具" })).toBeDefined();
  expect(screen.getAllByRole("link").map((link) => [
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
