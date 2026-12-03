// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOCIAL_RETURN_COOKIE } from "@/lib/auth/social-server";
import { SOCIAL_CALLBACK_PATH, SOCIAL_START_PATH } from "@/lib/auth/social";
import { GET as callback } from "./callback/route";
import { POST as start } from "./start/route";

const sdk = vi.hoisted(() => ({
  client: vi.fn(),
  authorize: vi.fn(),
  exchange: vi.fn(),
  profiles: vi.fn(),
  select: vi.fn(),
  matchUser: vi.fn(),
  profile: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({ createServerClient: sdk.client }));
vi.mock("@/lib/env", () => ({
  publicSupabaseConfig: () => ({ configured: true, url: "https://supabase.example", key: "test-key" }),
}));

const site = "https://wavekb.example";
const supabase = "https://supabase.example";
const next = "/community/post/test-post?page=2#post-discussion";
const defaultNext = "/community/idea_sharing";
const userId = "00000000-0000-4000-8000-000000000001";
const verifierCookies = [
  { name: "sb-fixture-auth-token-flow-test1234-code-verifier.0", value: "test-verifier" },
  { name: "sb-fixture-auth-token-flows-code-verifier", value: "test-flow-index" },
];
const recoveryCookie = { name: "sb-fixture-auth-token-code-verifier", value: "test-recovery-verifier" };
const sessionCookie = { name: "mock-session", value: "test-session", options: { path: "/" } };
const oauthCookie = (name: string) => `wavekb-oauth-${name}`;

type CookieAdapter = {
  getAll: () => { name: string; value: string }[];
  setAll: (cookies: { name: string; value: string; options: { path: string; sameSite?: "lax"; maxAge?: number } }[]) => void;
};

function startRequest(provider: string, returnPath = next, headers: HeadersInit = { origin: site }) {
  return new NextRequest(`${site}${SOCIAL_START_PATH}`, {
    method: "POST",
    headers,
    body: new URLSearchParams({ provider, next: returnPath }),
  });
}

function callbackRequest(returnPath: string | null = next, query = "code=fixture-code") {
  const cookies = verifierCookies.map(({ name, value }) => `${oauthCookie(name)}=${value}`);
  cookies.push(`${recoveryCookie.name}=${recoveryCookie.value}`);
  if (returnPath !== null) cookies.push(`${SOCIAL_RETURN_COOKIE}=${encodeURIComponent(returnPath)}`);
  return new NextRequest(`${site}${SOCIAL_CALLBACK_PATH}?${query}`, {
    headers: { cookie: cookies.join("; "), "sec-fetch-site": "cross-site" },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_GATEWAY_PUBLIC_ORIGIN", site);
  sdk.authorize.mockImplementation(async ({ provider }: { provider: string }) => ({
    data: { url: `${supabase}/auth/v1/authorize?provider=${encodeURIComponent(provider)}` },
    error: null,
  }));
  sdk.exchange.mockResolvedValue({ data: { user: { id: userId }, session: { access_token: "test-session" } }, error: null });
  sdk.profiles.mockReturnValue({ select: sdk.select });
  sdk.select.mockReturnValue({ eq: sdk.matchUser });
  sdk.matchUser.mockReturnValue({ maybeSingle: sdk.profile });
  sdk.profile.mockResolvedValue({ data: { public_uid: 12345, account_status: "active" }, error: null });
  sdk.client.mockImplementation((_url, _key, { cookies }: { cookies: CookieAdapter }) => ({
    auth: {
      async signInWithOAuth(options: { provider: string }) {
        const authorization = await sdk.authorize(options);
        if (!authorization.error) {
          cookies.setAll(verifierCookies.map((cookie) => ({
            ...cookie, options: { path: "/", sameSite: "lax", maxAge: 3600 },
          })));
        }
        return authorization;
      },
      async exchangeCodeForSession(code: string) {
        const exchange = await sdk.exchange(code, cookies.getAll());
        if (!exchange.error && exchange.data?.session) {
          cookies.setAll([
            ...verifierCookies.map(({ name }) => ({ name, value: "", options: { path: "/", maxAge: 0 } })),
            sessionCookie,
          ]);
        }
        return exchange;
      },
    },
    from: sdk.profiles,
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("starting OAuth", () => {
  it.each(["google", "discord", "custom:telegram", "x"])("uses the %s provider and scoped continuation cookie", async (provider) => {
    const response = await start(startRequest(provider));

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${supabase}/auth/v1/authorize?provider=${encodeURIComponent(provider)}`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(sdk.authorize).toHaveBeenCalledExactlyOnceWith({
      provider,
      options: { redirectTo: `${site}${SOCIAL_CALLBACK_PATH}`, skipBrowserRedirect: true },
    });
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)).toMatchObject({
      value: next, path: SOCIAL_CALLBACK_PATH, httpOnly: true, sameSite: "lax", secure: true, maxAge: 600,
    });
    for (const { name, value } of verifierCookies) {
      expect(response.cookies.get(name)).toBeUndefined();
      expect(response.cookies.get(oauthCookie(name))).toMatchObject({
        value, path: "/api/auth/oauth", httpOnly: true, sameSite: "lax", secure: true, maxAge: 600,
      });
    }
  });

  it("uses the SDK's PKCE challenge and isolates its verifier without making a network request", async () => {
    const blockedFetch = vi.fn(() => { throw new Error("Unexpected network request from OAuth start"); });
    vi.stubGlobal("fetch", blockedFetch);
    const { createServerClient } = await vi.importActual<typeof import("@supabase/ssr")>("@supabase/ssr");
    sdk.client.mockImplementationOnce(createServerClient);

    const response = await start(startRequest("google"));
    const authorization = new URL(response.headers.get("location")!);

    expect(authorization.origin).toBe(supabase);
    expect(authorization.pathname).toBe("/auth/v1/authorize");
    expect(authorization.searchParams.get("redirect_to")).toBe(`${site}${SOCIAL_CALLBACK_PATH}`);
    expect(authorization.searchParams.get("code_challenge_method")).toBe("s256");
    expect(authorization.searchParams.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const verifiers = response.cookies.getAll().filter(({ name }) => /-code-verifier(?:\.\d+)?$/.test(name));
    expect(verifiers.length).toBeGreaterThan(0);
    for (const cookie of verifiers) {
      expect(cookie.name).toMatch(/^wavekb-oauth-/);
      expect(cookie).toMatchObject({ path: "/api/auth/oauth", httpOnly: true, secure: true, maxAge: 600 });
    }
    expect(blockedFetch).not.toHaveBeenCalled();
  });

  it.each<HeadersInit>([
    { origin: "https://other.example" },
    { origin: site, "sec-fetch-site": "cross-site" },
    {},
  ])("rejects cross-origin or missing-origin starts: %j", async (headers) => {
    const response = await start(startRequest("google", next, headers));

    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(sdk.client).not.toHaveBeenCalled();
  });

  it("sanitizes the next value before writing the continuation cookie", async () => {
    const response = await start(startRequest("google", "https://other.example/"));

    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)?.value).toBe(defaultNext);
  });

  it("rejects an authorization response from outside the configured Auth service", async () => {
    sdk.authorize.mockResolvedValue({ data: { url: "https://other.example/auth/v1/authorize" }, error: null });
    const response = await start(startRequest("google"));

    expect(response.headers.get("location")).toBe(`${site}/login?next=${encodeURIComponent(next)}&social=unavailable`);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});

describe("finishing OAuth", () => {
  it("preserves the new session and the original query and anchor for an active member", async () => {
    const response = await callback(callbackRequest());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${site}${next}`);
    expect(response.cookies.get(sessionCookie.name)).toMatchObject({ value: sessionCookie.value, path: "/" });
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)).toMatchObject({ value: "", path: SOCIAL_CALLBACK_PATH, maxAge: 0 });
    expect(sdk.exchange).toHaveBeenCalledExactlyOnceWith("fixture-code", expect.arrayContaining(verifierCookies));
    expect(sdk.exchange.mock.calls[0][1]).not.toContainEqual(recoveryCookie);
    for (const { name } of verifierCookies) {
      expect(response.cookies.get(oauthCookie(name))).toMatchObject({ value: "", path: "/api/auth/oauth", maxAge: 0 });
    }
    expect(sdk.profiles).toHaveBeenCalledExactlyOnceWith("profiles");
    expect(sdk.select).toHaveBeenCalledExactlyOnceWith("public_uid,account_status");
    expect(sdk.matchUser).toHaveBeenCalledExactlyOnceWith("id", userId);
  });

  it("keeps the session and next value when UID activation is required", async () => {
    sdk.profile.mockResolvedValue({ data: { public_uid: null, account_status: "active" }, error: null });
    const response = await callback(callbackRequest());

    expect(response.headers.get("location")).toBe(`${site}/activate-uid?next=${encodeURIComponent(next)}`);
    expect(response.cookies.get(sessionCookie.name)?.value).toBe(sessionCookie.value);
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)?.maxAge).toBe(0);
  });

  it("discards a newly exchanged session for a banned account", async () => {
    sdk.profile.mockResolvedValue({ data: { public_uid: 12345, account_status: "banned" }, error: null });
    const response = await callback(callbackRequest());

    expect(response.headers.get("location")).toBe(`${site}/account-restricted`);
    expect(response.cookies.get(sessionCookie.name)).toBeUndefined();
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)?.maxAge).toBe(0);
  });

  it("expires a callback with no continuation without exchanging the code", async () => {
    const response = await callback(callbackRequest(null));

    expect(response.headers.get("location")).toBe(`${site}/login?next=${encodeURIComponent(defaultNext)}&social=expired`);
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)?.maxAge).toBe(0);
    expect(sdk.client).not.toHaveBeenCalled();
  });

  it("keeps a successful callback on site even when the continuation cookie has an offsite value", async () => {
    const response = await callback(callbackRequest("//other.example/"));

    expect(response.headers.get("location")).toBe(`${site}${defaultNext}`);
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)?.maxAge).toBe(0);
  });

  it("reports provider cancellation without exchanging a code", async () => {
    const response = await callback(callbackRequest(next, "error=access_denied"));

    expect(response.headers.get("location")).toBe(`${site}/login?next=${encodeURIComponent(next)}&social=cancelled`);
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)?.maxAge).toBe(0);
    expect(sdk.client).not.toHaveBeenCalled();
  });
});
