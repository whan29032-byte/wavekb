import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { parseAnalyticsBatch } from "@wavekb/domain/analytics";
import type { GatewayConfig } from "../config.ts";
import type { AuthRateLimiter } from "../security/auth-rate-limit.ts";
import { SupabaseRest } from "../storage/supabase-rest.ts";

let writesInFlight = 0;

export async function ingestSiteAnalytics(
  config: GatewayConfig,
  limiter: AuthRateLimiter | undefined,
  token: string,
  forwardedIp: string | undefined,
  input: unknown,
  now: number,
) {
  const secret = config.ANALYTICS_INGEST_SECRET;
  if (!secret) return 404;
  const expected = Buffer.from(secret);
  const supplied = Buffer.from(token);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return 401;
  const ip = forwardedIp && isIP(forwardedIp) ? forwardedIp : "unknown";
  if (limiter && !limiter.consume("analytics_batches", limiter.subject(ip), 120, 60000).allowed) return 429;
  const batch = parseAnalyticsBatch(input, now);
  if (!batch) return 400;
  if (writesInFlight >= 8) return 429;

  const browser = createHmac("sha256", secret).update(`visitor:${batch.visitor}`).digest("hex");
  const session = createHmac("sha256", secret).update(`session:${batch.visitor}:${batch.session}`).digest("hex");
  writesInFlight += 1;
  try {
    await new SupabaseRest(config).request("/rest/v1/rpc/record_site_analytics", {
      method: "POST",
      signal: AbortSignal.timeout(3000),
      body: { p_events: batch.events.map((event) => ({ ...event, visitor: browser, session })) },
    });
    return 204;
  } catch {
    return 503;
  } finally {
    writesInFlight -= 1;
  }
}
