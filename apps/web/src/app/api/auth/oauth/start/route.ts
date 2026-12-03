import { NextResponse, type NextRequest } from "next/server";
import { publicSupabaseConfig } from "@/lib/env";
import { safeReturnPath } from "@/lib/auth/forms";
import { SOCIAL_CALLBACK_PATH, SOCIAL_PROVIDERS } from "@/lib/auth/social";
import { setSocialContinuation, socialFailure, socialRedirect, socialRequestOrigin, socialSupabaseClient } from "@/lib/auth/social-server";

export async function POST(request: NextRequest) {
  const origin = socialRequestOrigin(request);
  if (!origin || !request.headers.has("origin")) {
    return NextResponse.json({ error: "请求来源无效，请刷新页面后重试。" }, { status: 403, headers: { "cache-control": "no-store" } });
  }
  const form = await request.formData().catch(() => null);
  const provider = SOCIAL_PROVIDERS.find(({ id }) => id === form?.get("provider"));
  const requestedPath = form?.get("next");
  const returnPath = safeReturnPath(typeof requestedPath === "string" ? requestedPath : null);
  const next = encodeURIComponent(returnPath).length <= 3000 ? returnPath : safeReturnPath(null);
  const { url, configured } = publicSupabaseConfig();
  const fail = () => socialFailure(origin, next, "unavailable");
  if (!provider || !configured) return fail();

  try {
    const response = socialRedirect(origin, "/login");
    const supabase = socialSupabaseClient(request, response, origin);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: provider.id,
      options: { redirectTo: new URL(SOCIAL_CALLBACK_PATH, origin).href, skipBrowserRedirect: true },
    });
    if (error || !data.url) return fail();
    const authorization = new URL(data.url);
    if (authorization.origin !== new URL(url).origin || !authorization.pathname.endsWith("/auth/v1/authorize")) return fail();

    response.headers.set("location", authorization.href);
    return setSocialContinuation(response, origin, next, 600);
  } catch {
    return fail();
  }
}
