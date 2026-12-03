import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import RootLayout from "./layout";
import { AcademyPageShell } from "@/components/academy-page-shell";

vi.mock("@/components/academy-brand", () => ({
  ACADEMY_BRAND_NAME: "学园都市 / ACADEMY CITY",
  AcademyBrand: () => <span>学园都市 / ACADEMY CITY</span>,
}));
vi.mock("@/components/site-header", () => ({ SiteHeader: () => <header>站点导航</header> }));
vi.mock("@/components/social-desktop", () => ({ SocialDesktop: () => <aside aria-label="在线社交" /> }));
const env = vi.hoisted(() => ({ config: vi.fn(() => ({ configured: false })) }));
vi.mock("@/lib/env", async (original) => ({ ...await original<typeof import("@/lib/env")>(), publicSupabaseConfig: env.config }));
vi.mock("@/components/pwa-registration", () => ({ PwaRegistration: () => null }));

function renderLayout(children: ReactNode) {
  const html = renderToStaticMarkup(<RootLayout>{children}</RootLayout>);
  return new DOMParser().parseFromString(html, "text/html");
}

it("renders a light fallback even before the appearance script runs", () => {
  expect(renderLayout(<h1>学园都市</h1>).documentElement.dataset.wavekbMode).toBe("light");
});

it("keeps public navigation usable with no configured social backend", () => {
  const document = renderLayout(<h1>订阅</h1>);
  expect(document.querySelector("header")?.textContent).toBe("站点导航");
  expect(document.querySelector("[aria-label=在线社交]")).toBeNull();
});

it.each([
  ["Academy shell", <AcademyPageShell key="academy" title="工具"><p>工具入口</p></AcademyPageShell>],
  ["legacy route", <main key="legacy"><h1>旧页面</h1></main>],
])("keeps the skip-link target and one main landmark for a %s", (_routeKind, children) => {
  const document = renderLayout(children);
  const skipLink = document.querySelector<HTMLAnchorElement>(".skip-link");
  const target = document.querySelector(skipLink?.hash ?? "#missing");

  expect(skipLink?.getAttribute("href")).toBe("#wavekb-main");
  expect(target?.getAttribute("tabindex")).toBe("-1");
  expect(target?.querySelector("main")).toBe(document.querySelector("main"));
  expect(document.querySelectorAll("main")).toHaveLength(1);
});
