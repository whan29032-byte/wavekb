import type { ComponentType } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

async function optionalModule<T>(path: string): Promise<T | null> {
  return import(/* @vite-ignore */ path).catch(() => null) as Promise<T | null>;
}

afterEach(cleanup);

it("links the Academy tools hub to every existing product surface without recreating it", async () => {
  const routeModule = await optionalModule<{ default: ComponentType }>("./page");

  expect(routeModule).not.toBeNull();
  if (!routeModule) return;

  render(<routeModule.default />);
  expect(screen.getByRole("heading", { level: 1, name: "工具" })).toBeDefined();
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
    "/knowledge",
    "/community/idea_sharing",
    "/workbench",
    "/leaderboard",
    "/rewards",
    "/research",
  ]);
});
