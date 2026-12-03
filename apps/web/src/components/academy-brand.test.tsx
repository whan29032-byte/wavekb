import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { AcademyBrand } from "./academy-brand";

async function optionalModule<T>(path: string): Promise<T | null> {
  return import(/* @vite-ignore */ path).catch(() => null) as Promise<T | null>;
}

afterEach(cleanup);

it("renders a text wordmark with a decorative wave and keeps the accessible home link", () => {
  render(<AcademyBrand />);
  const brand = screen.getByRole("link", { name: "学园都市首页" });
  expect(brand.getAttribute("href")).toBe("/");
  expect(brand.textContent).toBe("学园都市");
  expect(brand.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  expect(brand.querySelector("img")).toBeNull();
});

it("keeps the five section destinations in the Academy course workspace", async () => {
  const navigationModule = await optionalModule<{ ACADEMY_NAVIGATION: ReadonlyArray<{ href: string; label: string }> }>("./academy-navigation");

  expect(navigationModule?.ACADEMY_NAVIGATION).toEqual([
    { href: "/membership/plans", label: "订阅", section: "plans" },
    { href: "/courses", label: "课程", section: "courses" },
    { href: "/mentors", label: "导师", section: "mentors" },
    { href: "/tools", label: "工具", section: "tools" },
    { href: "/membership", label: "我的会员", section: "membership" },
  ]);
});
