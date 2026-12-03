import { deepEqual, equal, match, notEqual } from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../config.ts";
import { AuthRateLimiter } from "../security/auth-rate-limit.ts";
import { ingestSiteAnalytics } from "./site-analytics.ts";

const key = "k".repeat(43);
const now = Date.parse("2026-12-03T10:00:00.000Z");
const config = loadConfig({
  SUPABASE_URL: "https://supabase.example",
  SUPABASE_SERVICE_ROLE_KEY: "service-fixture".repeat(2),
  SUPABASE_PUBLISHABLE_KEY: "publishable-fixture".repeat(2),
  AUTH_SITE_URL: "https://wavekb.example",
  AI_SECRET_MASTER_KEY: Buffer.alloc(32).toString("base64"),
  ANALYTICS_INGEST_SECRET: key,
});
const browser = "10000000-0000-4000-8000-000000000001";
const session = "10000000-0000-4000-8000-000000000002";
const page = { id: "10000000-0000-4000-8000-000000000003", event: "page_view", area: "library", source: "direct", at: new Date(now).toISOString() };
const batch = { visitor: browser, session, events: [page] };

test("only an authorized batch reaches the database and browser identifiers are pseudonymized", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(1));
  equal(await ingestSiteAnalytics(config, undefined, "incorrect", "192.0.2.1", batch, now), 401);
  equal(await ingestSiteAnalytics(config, undefined, key, "192.0.2.1", { ...batch, events: [] }, now), 400);
  equal(fetch.mock.callCount(), 0);
  equal(await ingestSiteAnalytics(config, undefined, key, "192.0.2.1", batch, now), 204);
  const [url, options] = fetch.mock.calls[0]!.arguments as unknown as [string, RequestInit];
  equal(url, "https://supabase.example/rest/v1/rpc/record_site_analytics");
  const [saved] = JSON.parse(String(options.body)).p_events;
  match(saved.visitor, /^[a-f0-9]{64}$/);
  match(saved.session, /^[a-f0-9]{64}$/);
  notEqual(saved.visitor, saved.session);
  deepEqual(saved, { ...page, visitor: saved.visitor, session: saved.session });
});

test("excessive batches from the same gateway IP are refused before reaching storage", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(1));
  const limits = new AuthRateLimiter(Buffer.alloc(32), () => now);
  for (let index = 0; index < 120; index += 1) limits.consume("analytics_batches", limits.subject("192.0.2.1"), 120, 60000);
  equal(await ingestSiteAnalytics(config, limits, key, "192.0.2.1", batch, now), 429);
  equal(fetch.mock.callCount(), 0);
});
