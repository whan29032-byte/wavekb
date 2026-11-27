import type { ComponentType } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

async function optionalModule<T>(path: string): Promise<T | null> {
  return import(/* @vite-ignore */ path).catch(() => null) as Promise<T | null>;
}

afterEach(cleanup);

it("ships a truthful empty course catalog until real mentor offers are connected", async () => {
  const routeModule = await optionalModule<{ default: ComponentType }>("./page");

  expect(routeModule).not.toBeNull();
  if (!routeModule) return;

  render(<routeModule.default />);
  expect(screen.getByRole("heading", { level: 1, name: "课程" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 2, name: "当前暂无可购买课程" })).toBeDefined();
  expect(screen.getByText(/导师发布并上架课程后/)).toBeDefined();
  expect(screen.queryByRole("button", { name: /购买|报名/ })).toBeNull();
  expect(screen.getByRole("link", { name: "查看导师方案" }).getAttribute("href")).toBe("/mentors");
});
