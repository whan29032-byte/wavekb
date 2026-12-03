import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicSupabaseConfig } from "@/lib/env";
import { gatewayRequestOrigin } from "./gateway-origin";
import { authContinuationPath } from "./return-path";
import { SOCIAL_CALLBACK_PATH, SOCIAL_EMAIL_PATH, type SOCIAL_ERRORS } from "./social";

export const SOCIAL_RETURN_COOKIE = "wavekb-oauth-next";
const VERIFIER_PREFIX = "wavekb-oauth-";
const VERIFIER_COOKIE = /-code-verifier(?:\.\d+)?$/;

export function socialRequestOrigin(request: NextRequest, callback = false) {
  const headers = new Headers(request.headers);
  // The provider returns via a top-level cross-site GET.
  if (callback) headers.delete("sec-fetch-site");
  const origin = gatewayRequestOrigin(headers, request.nextUrl.origin, "");
  if (!origin) return null;
  const canonicalOrigin = process.env.AUTH_GATEWAY_PUBLIC_ORIGIN?.trim();
  if (!canonicalOrigin) return origin;
  if (origin === gatewayRequestOrigin(headers, request.nextUrl.origin, canonicalOrigin)) return origin;

  const { hostname } = new URL(origin);
  const local = ["localhost", "127.0.0.1", "[::1]"];
  return local.includes(hostname) && local.includes(request.nextUrl.hostname) ? origin : null;
}

export function socialRedirect(origin: string, path: string) {
  return NextResponse.redirect(new URL(path, origin), {
    status: 303,
    headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
}

export function socialFailure(origin: string, next: string, reason: keyof typeof SOCIAL_ERRORS) {
  return socialRedirect(origin, `${authContinuationPath("/login", next)}&social=${reason}`);
}

export function setSocialContinuation(response: NextResponse, origin: string, next: string, maxAge: number, path = SOCIAL_CALLBACK_PATH) {
  response.cookies.set(SOCIAL_RETURN_COOKIE, next, {
    path,
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:"),
    maxAge,
  });
  return response;
}

export function socialSupabaseClient(request: NextRequest, response: NextResponse, origin: string) {
  const { url, key } = publicSupabaseConfig();
  const verifyEmail = request.nextUrl.pathname === SOCIAL_EMAIL_PATH;
  const verifierPrefix = verifyEmail ? "wavekb-email-verification-" : VERIFIER_PREFIX;
  return createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll().flatMap(({ name, value }) => {
        if (!VERIFIER_COOKIE.test(name)) return [{ name, value }];
        return name.startsWith(verifierPrefix) ? [{ name: name.slice(verifierPrefix.length), value }] : [];
      }),
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          // Keep social PKCE separate from email signup and password recovery.
          if (VERIFIER_COOKIE.test(name)) {
            response.cookies.set(verifierPrefix + name, value, {
              ...options,
              path: verifyEmail ? SOCIAL_EMAIL_PATH : "/api/auth/oauth",
              secure: origin.startsWith("https:"),
              httpOnly: true,
              maxAge: value ? (verifyEmail ? 3600 : 600) : 0,
            });
          } else {
            response.cookies.set(name, value, options);
          }
        }
      },
    },
  });
}
