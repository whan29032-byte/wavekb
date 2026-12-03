import { isIP } from "node:net";
import { ANALYTICS_BATCH_BYTES, ANALYTICS_FORWARD_PATH, analyticsSecret, parseAnalyticsBatch } from "@wavekb/domain/analytics";
import type { NextRequest } from "next/server";
import { analyticsEnabled } from "@/lib/analytics/settings";
import { gatewayRequestOrigin } from "@/lib/auth/gateway-origin";

function finish(status: number) {
  return new Response(null, { status, headers: { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
}

async function readBatch(request: NextRequest) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > ANALYTICS_BATCH_BYTES) {
      void reader.cancel().catch(() => undefined);
      return 413;
    }
    text += decoder.decode(value, { stream: true });
  }
  return parseAnalyticsBatch(JSON.parse(text + decoder.decode()));
}

export async function POST(request: NextRequest) {
  const secret = analyticsSecret(process.env.ANALYTICS_INGEST_SECRET);
  if (!analyticsEnabled() || !secret) return finish(404);
  if (request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1") return finish(204);
  if (!request.headers.has("origin") || !gatewayRequestOrigin(request.headers, request.nextUrl.origin, "")) return finish(403);
  if (!/^(text\/plain|application\/json)(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) return finish(415);
  if (Number(request.headers.get("content-length")) > ANALYTICS_BATCH_BYTES) return finish(413);
  const batch = await readBatch(request).catch(() => null);
  if (batch === 413) return finish(413);
  if (!batch) return finish(400);

  const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  try {
    const gateway = (process.env.AUTH_GATEWAY_INTERNAL_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
    const response = await fetch(gateway + ANALYTICS_FORWARD_PATH, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${secret}`,
        ...(forwarded && isIP(forwarded) ? { "x-analytics-ip": forwarded } : {}),
      },
      body: JSON.stringify(batch),
    });
    return finish(response.status === 204 || response.status === 429 ? response.status : 503);
  } catch {
    return finish(503);
  }
}
