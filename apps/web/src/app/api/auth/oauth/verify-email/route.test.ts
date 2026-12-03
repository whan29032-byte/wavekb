// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOCIAL_EMAIL_PATH } from "@/lib/auth/social";
import { SOCIAL_RETURN_COOKIE } from "@/lib/auth/social-server";
import { GET, POST } from "./route";

const sdk = vi.hoisted(() => ({
  client: vi.fn(),
  user: vi.fn(),
  profile: vi.fn(),
  update: vi.fn(),
  exchange: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({ createServerClient: sdk.client }));
vi.mock("@/lib/env", () => ({
  publicSupabaseConfig: () => ({ configured: true, url: "https://supabase.example", key: "test-key" }),
}));

const site = "https://wavekb.example";
const email = "member@example.test";
const userId = "email-less-member";
const confirmedAt = "2026-12-03T00:00:00.000Z";
const next = "/community/post/example?page=2#post-discussion";
const activation = `/activate-uid?next=${encodeURIComponent(next)}`;
const verifier = { name: "sb-fixture-auth-token-flow-test1234-code-verifier.0", value: "test-verifier" };
const emailVerifierName = `wavekb-email-verification-${verifier.name}`;
const socialVerifier = { name: `wavekb-oauth-${verifier.name}`, value: "sign-in-verifier" };
const sessionCookie = { name: "mock-session", value: "test-session" };

type CookieAdapter = {
  getAll: () => { name: string; value: string }[];
  setAll: (cookies: { name: string; value: string; options: { path: string; sameSite?: "lax" } }[]) => void;
};

function sendRequest(origin = site) {
  return new NextRequest(`${site}${SOCIAL_EMAIL_PATH}`, {
    method: "POST",
    headers: { origin },
    body: new URLSearchParams({ email: ` ${email} `, next }),
  });
}

function verifyRequest() {
  return new NextRequest(`${site}${SOCIAL_EMAIL_PATH}?code=fixture-code`, {
    headers: {
      cookie: `${SOCIAL_RETURN_COOKIE}=${encodeURIComponent(next)}; ${emailVerifierName}=${verifier.value}; ${socialVerifier.name}=${socialVerifier.value}`,
      "sec-fetch-site": "cross-site",
    },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_GATEWAY_PUBLIC_ORIGIN", site);
  sdk.user.mockResolvedValue({ data: { user: { id: userId } }, error: null });
  sdk.profile.mockResolvedValue({ data: { account_status: "active" }, error: null });
  sdk.update.mockResolvedValue({ data: { user: { id: userId, new_email: email } }, error: null });
  sdk.exchange.mockResolvedValue({
    data: { user: { id: userId, email, email_confirmed_at: confirmedAt }, session: { access_token: "test-token" } },
    error: null,
  });
  sdk.client.mockImplementation((_url, _key, { cookies }: { cookies: CookieAdapter }) => ({
    auth: {
      getUser: sdk.user,
      async updateUser(attributes: object, options: object) {
        const result = await sdk.update(attributes, options);
        if (!result.error) cookies.setAll([{ ...verifier, options: { path: "/", sameSite: "lax" } }]);
        return result;
      },
      async exchangeCodeForSession(code: string) {
        const result = await sdk.exchange(code, cookies.getAll());
        if (!result.error && result.data?.session) cookies.setAll([{ ...sessionCookie, options: { path: "/" } }]);
        return result;
      },
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: sdk.profile }) }) }),
  }));
});

afterEach(() => vi.unstubAllEnvs());

describe("starting email verification for UID activation", () => {
  it("returns unauthenticated users to login without changing an email", async () => {
    sdk.user.mockResolvedValue({ data: { user: null }, error: null });
    const response = await POST(sendRequest());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${site}/login?next=${encodeURIComponent(activation)}`);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(sdk.profile).not.toHaveBeenCalled();
    expect(sdk.update).not.toHaveBeenCalled();
  });

  it("does not replace a verified address supplied by an existing identity", async () => {
    sdk.user.mockResolvedValue({ data: { user: { id: userId, email: "verified@example.test", email_confirmed_at: confirmedAt } }, error: null });
    const response = await POST(sendRequest());

    expect(response.headers.get("location")).toBe(`${site}${activation}`);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(sdk.update).not.toHaveBeenCalled();
  });

  it("rejects a cross-origin email request before starting an authenticated client", async () => {
    const response = await POST(sendRequest("https://other.example"));

    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(sdk.client).not.toHaveBeenCalled();
  });

  it("requests a verification link for an active member from the same origin", async () => {
    const response = await POST(sendRequest());

    expect(response.headers.get("location")).toBe(`${site}${activation}&email=sent`);
    expect(sdk.update).toHaveBeenCalledExactlyOnceWith({ email }, { emailRedirectTo: `${site}${SOCIAL_EMAIL_PATH}` });
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)).toMatchObject({ value: next, path: SOCIAL_EMAIL_PATH, httpOnly: true, sameSite: "lax", secure: true, maxAge: 3600 });
    expect(response.cookies.get(emailVerifierName)).toMatchObject({ value: verifier.value, path: SOCIAL_EMAIL_PATH, httpOnly: true, secure: true, maxAge: 3600 });
    expect(response.cookies.get(verifier.name)).toBeUndefined();
  });
});

describe("finishing email verification", () => {
  it("blocks an account suspended after the link was sent before exchanging the code", async () => {
    sdk.profile.mockResolvedValue({ data: { account_status: "banned" }, error: null });
    const response = await GET(verifyRequest());

    expect(response.headers.get("location")).toBe(`${site}/account-restricted`);
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)?.maxAge).toBe(0);
    expect(response.cookies.get(sessionCookie.name)).toBeUndefined();
    expect(sdk.exchange).not.toHaveBeenCalled();
  });

  it.each([
    { id: "another-member", email, email_confirmed_at: confirmedAt },
    { id: userId, email, email_confirmed_at: undefined },
  ])("discards an exchanged session if it doesn't prove this user's address: %j", async (user) => {
    sdk.exchange.mockResolvedValue({ data: { user, session: { access_token: "test-token" } }, error: null });
    const response = await GET(verifyRequest());

    expect(response.headers.get("location")).toBe(`${site}${activation}&email=expired`);
    expect(response.cookies.get(sessionCookie.name)).toBeUndefined();
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)?.maxAge).toBe(0);
  });

  it("commits only the verified matching user's session and returns to the existing UID flow", async () => {
    const response = await GET(verifyRequest());

    expect(response.headers.get("location")).toBe(`${site}${activation}`);
    expect(response.cookies.get(sessionCookie.name)?.value).toBe(sessionCookie.value);
    expect(response.cookies.get(SOCIAL_RETURN_COOKIE)).toMatchObject({ path: SOCIAL_EMAIL_PATH, maxAge: 0 });
    expect(sdk.exchange).toHaveBeenCalledExactlyOnceWith("fixture-code", expect.arrayContaining([verifier]));
    expect(sdk.exchange.mock.calls[0][1]).not.toContainEqual(socialVerifier);
    expect(sdk.exchange.mock.calls[0][1]).not.toContainEqual({ name: verifier.name, value: socialVerifier.value });
  });
});
