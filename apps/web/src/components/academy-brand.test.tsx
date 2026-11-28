import type { ComponentType } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

async function optionalModule<T>(path: string): Promise<T | null> {
  return import(/* @vite-ignore */ path).catch(() => null) as Promise<T | null>;
}

afterEach(cleanup);

it("renders the new neon lockup with the permanent bilingual accessible name", async () => {
  const brandModule = await optionalModule<{ AcademyBrand: ComponentType }>("./academy-brand");

  expect(brandModule).not.toBeNull();
  if (!brandModule) return;

  render(<brandModule.AcademyBrand />);
  const logo = screen.getByRole("img", { name: "学园都市 / ACADEMY CITY" });
  const renderedSource = logo.getAttribute("src") ?? "";
  const assetSource = new URL(renderedSource, "https://wavekb.com").searchParams.get("url") ?? renderedSource;
  expect(assetSource).toBe("/images/brand/academy-city-neon-logo.png");
  expect(screen.getByRole("link", { name: "学园都市 / ACADEMY CITY 首页" }).getAttribute("href")).toBe("/");
});

it("publishes one fixed five-item navigation contract for desktop and mobile shells", async () => {
  const navigationModule = await optionalModule<{ ACADEMY_NAVIGATION: ReadonlyArray<{ href: string; label: string }> }>("./academy-navigation");

  expect(navigationModule?.ACADEMY_NAVIGATION).toEqual([
    { href: "/membership/plans", label: "订阅", section: "plans" },
    { href: "/courses", label: "课程", section: "courses" },
    { href: "/mentors", label: "导师", section: "mentors" },
    { href: "/tools", label: "工具", section: "tools" },
    { href: "/membership", label: "我的会员", section: "membership" },
  ]);
});
