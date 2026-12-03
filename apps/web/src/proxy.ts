import { NextResponse, type NextRequest } from "next/server";
import { isBoardSlug } from "@wavekb/domain";
import { SOCIAL_CALLBACK_PATH, SOCIAL_EMAIL_PATH, SOCIAL_START_PATH } from "@/lib/auth/social";
import { updateSession } from "@/lib/supabase/proxy";
import { strategySnapshotIdPattern } from "@/lib/trading/public-strategy-contract";

export async function proxy(request: NextRequest) {
  if ([SOCIAL_START_PATH, SOCIAL_CALLBACK_PATH, SOCIAL_EMAIL_PATH].includes(request.nextUrl.pathname)) {
    // The OAuth routes own session and PKCE cookie writes.
    const response = NextResponse.next();
    response.headers.set("x-robots-tag", "noindex, nofollow");
    return response;
  }
  if (request.nextUrl.pathname === "/api/knowledge/library-index"
    || request.nextUrl.pathname === "/api/analytics/events"
    || /^\/api\/knowledge\/books\/[a-z0-9-]+\/spread\/\d+\/?$/.test(request.nextUrl.pathname)
    || /^\/api\/public-strategies\/[^/]+\/?$/.test(request.nextUrl.pathname)) {
    // Keep public cache responses independent from Supabase cookie refresh.
    const response = NextResponse.next();
    response.headers.set("x-robots-tag", "noindex, nofollow");
    return response;
  }
  const boardRoute = /^\/community\/([^/]+)\/?$/.exec(request.nextUrl.pathname);
  if (boardRoute) {
    let board = boardRoute[1];
    try { board = decodeURIComponent(board); } catch { /* Invalid encoding is not a board. */ }
    // A dynamic page can commit streaming headers before notFound() runs.
    // Validate this finite public route set before rendering; auth stays intact.
    if (!isBoardSlug(board)) {
      // Do not rewrite to a loopback URL: HTTPS termination + Next's localhost
      // normalization can turn an internal rewrite into an HTTPS self-proxy.
      // Static markup never interpolates the untrusted path or session data.
      return new NextResponse(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>板块不存在 | 学园都市</title><style>:root{color-scheme:light dark}body{margin:0;font:16px/1.6 system-ui,sans-serif}main{max-width:40rem;margin:15vh auto;padding:1.5rem}h1{font-size:1.5rem}a{color:inherit;text-underline-offset:.25em}</style></head><body><main><p>学园都市 · 404</p><h1>找不到这个社区板块</h1><p>请从已有社区板块继续浏览。</p><a href="/community/idea_sharing">返回社区</a></main></body></html>`, {
        status: 404,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex, nofollow" },
      });
    }
  }
  const { response, userId } = await updateSession(request);

  const postDetail = /^\/community\/post\/([^/]+)\/?$/.exec(request.nextUrl.pathname)?.[1];
  const canCheckPublicStrategy = postDetail !== undefined && strategySnapshotIdPattern.test(postDetail);
  // The detail page verifies the snapshot is public and attached to this exact
  // post before displaying it to a visitor.
  if (!userId && !canCheckPublicStrategy && /^\/community(?:\/|$)/.test(request.nextUrl.pathname)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }
  if (/^\/(?:api|admin|account(?:\/|$)|account-restricted|activate-uid|friends(?:\/|$)|login(?:\/|$)|member(?:\/|$)|messages(?:\/|$)|mentor\/manage(?:\/|$)|payment(?:\/|$)|profile(?:\/|$)|recover(?:\/|$)|register(?:\/|$)|rewards(?:\/|$)|tutoring(?:\/|$)|workbench(?:\/|$))/.test(request.nextUrl.pathname)
    || /^\/community\/[^/]+\/new\/?$/.test(request.nextUrl.pathname)
    || /^\/community\/post\/[^/]+\/edit\/?$/.test(request.nextUrl.pathname)) {
    response.headers.set("x-robots-tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon(?:/|$)|apple-icon|opengraph-image|manifest.webmanifest|robots.txt|sitemap.xml|offline.html|sw.js|sw-policy.js|site-analytics.js$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
