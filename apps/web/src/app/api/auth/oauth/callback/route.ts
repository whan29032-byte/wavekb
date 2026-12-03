import { NextResponse, type NextRequest } from "next/server";
import { analyticsSecret } from "@wavekb/domain/analytics";
import { analyticsEnabled } from "@/lib/analytics/settings";
import { publicSupabaseConfig } from "@/lib/env";
import { safeReturnPath } from "@/lib/auth/forms";
import { authContinuationPath } from "@/lib/auth/return-path";
import type { SOCIAL_ERRORS } from "@/lib/auth/social";
import {
  setSocialContinuation, SOCIAL_RETURN_COOKIE, socialFailure, socialRedirect, socialRequestOrigin, socialSupabaseClient,
} from "@/lib/auth/social-server";

export async function GET(request: NextRequest) {
  const origin = socialRequestOrigin(request, true);
  if (!origin) {
    return NextResponse.json({ error: "登录回调来源无效。" }, { status: 403, headers: { "cache-control": "no-store" } });
  }
  const continuation = request.cookies.get(SOCIAL_RETURN_COOKIE)?.value;
  const next = safeReturnPath(continuation);
  const finish = (response: NextResponse) => setSocialContinuation(response, origin, "", 0);
  const fail = (reason: keyof typeof SOCIAL_ERRORS) => finish(socialFailure(origin, next, reason));
  if (!continuation) return fail("expired");

  const query = request.nextUrl.searchParams;
  if (query.get("error") === "access_denied" || query.get("error_code") === "access_denied") return fail("cancelled");
  if (query.has("error") || query.has("error_code") || !publicSupabaseConfig().configured) return fail("unavailable");
  const code = query.get("code");
  if (!code) return fail("expired");

  try {
    const response = socialRedirect(origin, next);
    const supabase = socialSupabaseClient(request, response, origin);
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user || !data.session) return fail("expired");
    const profile = await supabase.from("profiles").select("public_uid,account_status").eq("id", data.user.id).maybeSingle();
    if (profile.data?.account_status === "banned") return finish(socialRedirect(origin, "/account-restricted"));
    if (profile.error || profile.data?.account_status !== "active") return fail("unavailable");

    if (profile.data.public_uid == null) {
      response.headers.set("location", new URL(authContinuationPath("/activate-uid", next), origin).href);
    }
    if (analyticsEnabled() && analyticsSecret(process.env.ANALYTICS_INGEST_SECRET)
      && request.headers.get("sec-gpc") !== "1" && request.headers.get("dnt") !== "1") {
      response.cookies.set("wavekb-analytics-login", "1", {
        path: "/", maxAge: 60, sameSite: "lax", secure: origin.startsWith("https:"),
      });
    }
    return finish(response);
  } catch {
    return fail("unavailable");
  }
}
