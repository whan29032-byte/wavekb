// @vitest-environment node
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsAreaForPath } from "@/lib/analytics/client";

const collector = readFileSync(new URL("../../public/site-analytics.js", import.meta.url), "utf8");
const accountVisit = { event: "page_view", area: "account", at: "2026-12-03T00:00:00.000Z" };

function browser({ optedOut = false, cookie = "" } = {}) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<object>>(async () => ({}));
  const data = new Map<string, string>();
  const storage = {
    getItem: vi.fn((key: string) => data.get(key) || null),
    setItem: vi.fn((key: string, value: string) => data.set(key, value)),
    removeItem: vi.fn((key: string) => data.delete(key)),
  };
  const window = {
    crypto: { randomUUID },
    localStorage: storage,
    sessionStorage: storage,
    wavekbAnalytics: undefined as undefined | ((event: Record<string, unknown>) => void),
    wavekbAnalyticsPending: [accountVisit],
    addEventListener: vi.fn<(type: string, listener: () => void) => void>(),
  };
  const document = {
    referrer: "https://www.google.com/search?q=source-secret",
    body: { dataset: { wavekbAnalytics: "on" } },
    cookie,
    addEventListener: vi.fn(),
  };
  runInNewContext(collector, {
    clearTimeout, document, fetch, location: new URL("https://wavekb.example/login?next=private"),
    navigator: { globalPrivacyControl: optedOut }, sessionStorage: storage, setTimeout, URL, window,
  });
  const flushOnExit = () => window.addEventListener.mock.calls.find(([type]) => type === "pagehide")?.[1]();
  return { document, fetch, flushOnExit, storage, window };
}

afterEach(() => vi.useRealTimers());

describe("first-party site analytics", () => {
  it("only counts known page areas and omits private, draft, and payment routes", () => {
    expect(analyticsAreaForPath("/")).toBe("home");
    expect(analyticsAreaForPath("/knowledge/books/book-name")).toBe("library");
    expect(analyticsAreaForPath("/community/post/id")).toBe("community");
    expect(analyticsAreaForPath("/membership/plans")).toBe("membership");
    expect(analyticsAreaForPath("/subscribe")).toBe("membership");
    expect(analyticsAreaForPath("/subscribe/private")).toBeNull();
    for (const path of ["/activate-uid", "/admin/analytics", "/community/post/id/edit", "/community/idea_sharing/new/", "/messages/id",
      "/member/12345", "/workbench/entries/id", "/account/discord-link", "/mentors/manage", "/membership", "/rewards", "/payment/receipt", "/recover"]) {
      expect(analyticsAreaForPath(path), path).toBeNull();
    }
  });

  it("delays and batches verified fields, with an origin-only referrer and no credentials", () => {
    vi.useFakeTimers();
    const page = browser();
    page.window.wavekbAnalytics?.({ ...accountVisit, event: "uid_activated", uid: 12345, text: "secret" });
    page.window.wavekbAnalytics?.({ ...accountVisit, event: "unsupported_event" });
    expect(page.fetch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5000);
    expect(page.fetch).toHaveBeenCalledTimes(1);
    const [url, request] = page.fetch.mock.calls[0]!;
    expect(url).toBe("/api/analytics/events");
    expect(request).toMatchObject({ method: "POST", credentials: "omit", keepalive: true, referrerPolicy: "origin" });
    const payload = JSON.parse(String(request.body));
    expect(payload.events).toEqual([
      { id: expect.any(String), ...accountVisit, source: "search" },
      { id: expect.any(String), ...accountVisit, event: "uid_activated", source: "search" },
    ]);
    expect(request.body).not.toContain("source-secret");
    expect(request.body).not.toContain("12345");
    expect(request.body).not.toContain("secret");
    page.flushOnExit();
    expect(page.fetch).toHaveBeenCalledTimes(1);
  });

  it("respects browser privacy signals before storing or transmitting identifiers", () => {
    vi.useFakeTimers();
    const page = browser({ optedOut: true, cookie: "wavekb-analytics-login=1" });
    vi.runAllTimers();
    page.flushOnExit();
    expect(page.fetch).not.toHaveBeenCalled();
    expect(page.window.wavekbAnalytics).toBeUndefined();
    expect(page.storage.setItem).not.toHaveBeenCalled();
  });

  it("consumes the short-lived social callback marker and flushes on page teardown", () => {
    vi.useFakeTimers();
    const page = browser({ cookie: "some-other-cookie=secret; wavekb-analytics-login=1" });
    expect(page.document.cookie).toBe("wavekb-analytics-login=; Path=/; Max-Age=0; SameSite=Lax; Secure");
    page.flushOnExit();
    const body = JSON.parse(String(page.fetch.mock.calls[0]?.[1].body));
    expect(body.events.map(({ event }: { event: string }) => event)).toEqual(["page_view", "login_completed"]);
    expect(JSON.stringify(body)).not.toContain("secret");
  });
});
