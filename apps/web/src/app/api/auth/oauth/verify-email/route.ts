import { NextResponse, type NextRequest } from "next/server";
import { safeReturnPath } from "@/lib/auth/forms";
import { authContinuationPath } from "@/lib/auth/return-path";
import { SOCIAL_EMAIL_PATH } from "@/lib/auth/social";
import {
  setSocialContinuation, SOCIAL_RETURN_COOKIE, socialRedirect, socialRequestOrigin, socialSupabaseClient,
} from "@/lib/auth/social-server";
import { publicSupabaseConfig } from "@/lib/env";

function rejectOrigin() {
  return NextResponse.json({ error: "请求来源无效，请刷新页面后重试。" }, { status: 403, headers: { "cache-control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const origin = socialRequestOrigin(request);
  if (!origin || !request.headers.has("origin")) return rejectOrigin();
  const form = await request.formData().catch(() => null);
  const requestedPath = form?.get("next");
  const path = safeReturnPath(typeof requestedPath === "string" ? requestedPath : null);
  const next = encodeURIComponent(path).length <= 3000 ? path : safeReturnPath(null);
  const activation = authContinuationPath("/activate-uid", next);
  const input = form?.get("email");
  const email = typeof input === "string" ? input.trim() : "";
  const fail = (reason: "invalid" | "unavailable") => socialRedirect(origin, `${activation}&email=${reason}`);
  if (!publicSupabaseConfig().configured) return socialRedirect(origin, authContinuationPath("/login", activation));
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("invalid");

  try {
    const response = socialRedirect(origin, `${activation}&email=sent`);
    const supabase = socialSupabaseClient(request, response, origin);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return socialRedirect(origin, authContinuationPath("/login", activation));
    if (user.email && user.email_confirmed_at) return socialRedirect(origin, activation);
    const profile = await supabase.from("profiles").select("account_status").eq("id", user.id).maybeSingle();
    if (profile.data?.account_status === "banned") return socialRedirect(origin, "/account-restricted");
    if (profile.error || profile.data?.account_status !== "active") return fail("unavailable");
    const { error } = await supabase.auth.updateUser({ email }, {
      emailRedirectTo: new URL(SOCIAL_EMAIL_PATH, origin).href,
    });
    if (error) return fail("unavailable");
    return setSocialContinuation(response, origin, next, 3600, SOCIAL_EMAIL_PATH);
  } catch {
    return fail("unavailable");
  }
}

export async function GET(request: NextRequest) {
  const origin = socialRequestOrigin(request, true);
  if (!origin) return rejectOrigin();
  const continuation = request.cookies.get(SOCIAL_RETURN_COOKIE)?.value;
  const activation = authContinuationPath("/activate-uid", safeReturnPath(continuation));
  const finish = (response: NextResponse) => setSocialContinuation(response, origin, "", 0, SOCIAL_EMAIL_PATH);
  const fail = () => finish(socialRedirect(origin, `${activation}&email=expired`));
  const code = request.nextUrl.searchParams.get("code");
  if (!continuation || !code || !publicSupabaseConfig().configured) return fail();

  try {
    const response = socialRedirect(origin, activation);
    const supabase = socialSupabaseClient(request, response, origin);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return finish(socialRedirect(origin, authContinuationPath("/login", activation)));
    const profile = await supabase.from("profiles").select("account_status").eq("id", user.id).maybeSingle();
    if (profile.data?.account_status === "banned") return finish(socialRedirect(origin, "/account-restricted"));
    if (profile.error || profile.data?.account_status !== "active") return fail();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || data.user?.id !== user.id || !data.user.email || !data.user.email_confirmed_at) return fail();
    return finish(response);
  } catch {
    return fail();
  }
}
