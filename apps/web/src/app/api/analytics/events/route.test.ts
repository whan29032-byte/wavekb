// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const origin = "https://wavekb.example";
const visitor = "10000000-0000-4000-8000-000000000001";
const session = "10000000-0000-4000-8000-000000000002";
const event = { id: "10000000-0000-4000-8000-000000000003", event: "page_view", area: "library", source: "direct" };
const upstream = vi.fn();

function request(overrides: { body?: string; headers?: Record<string, string> } = {}) {
  return new NextRequest(origin + "/api/analytics/events", {
    method: "POST",
    headers: { origin, "content-type": "text/plain", "sec-fetch-site": "same-origin", ...overrides.headers },
    body: overrides.body ?? JSON.stringify({ visitor, session, events: [{ ...event, at: new Date().toISOString(), query: "must not be sent" }] }),
  });
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_WAVEKB_ANALYTICS", "1");
  vi.stubEnv("ANALYTICS_INGEST_SECRET", "x".repeat(43));
  vi.stubEnv("AUTH_GATEWAY_INTERNAL_URL", "http://127.0.0.1:8787");
  vi.stubGlobal("fetch", upstream.mockReset().mockResolvedValue(new Response(null, { status: 204 })));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("forwards only the allowlisted event fields to the internal gateway", async () => {
  const response = await POST(request({ headers: { "x-forwarded-for": "192.0.2.2" } }));
  expect(response.status).toBe(204);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const [url, options] = upstream.mock.calls[0]!;
  expect(url).toBe("http://127.0.0.1:8787/_internal/site-analytics");
  expect(options.headers).toMatchObject({ "x-analytics-ip": "192.0.2.2" });
  expect(JSON.parse(options.body)).toEqual({
    visitor, session, events: [{ ...event, at: expect.any(String) }],
  });
});

it.each(["sec-gpc", "dnt"])("skips writes when %s opts out", async (header) => {
  expect((await POST(request({ headers: { [header]: "1" } }))).status).toBe(204);
  expect(upstream).not.toHaveBeenCalled();
});

it("rejects cross-origin, oversized, invalid and stale batches before transfer", async () => {
  expect((await POST(request({ headers: { origin: "https://other.example" } }))).status).toBe(403);
  expect((await POST(request({ body: "x".repeat(8193) }))).status).toBe(413);
  expect((await POST(request({ body: "\u007b" }))).status).toBe(400);
  const stale = { visitor, session, events: [{ ...event, at: "2021-01-01T00:00:00.000Z" }] };
  expect((await POST(request({ body: JSON.stringify(stale) }))).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
});

it("fails closed when disabled and degrades to an empty response on an upstream failure", async () => {
  upstream.mockRejectedValueOnce(new Error("gateway detail"));
  const response = await POST(request());
  expect(response.status).toBe(503);
  expect(await response.text()).toBe("");
  vi.stubEnv("ANALYTICS_INGEST_SECRET", "");
  expect((await POST(request())).status).toBe(404);
  expect(upstream).toHaveBeenCalledTimes(1);
});
