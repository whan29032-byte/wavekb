import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PublicStrategySnapshot } from "@wavekb/domain/trading-review";
import { ANALYTICS_BATCH_BYTES, ANALYTICS_FORWARD_PATH } from "@wavekb/domain/analytics";
import { UserAdministrationApi } from "./admin/user-administration.ts";
import { AuthApi } from "./auth/auth-api.ts";
import { loadConfig, type GatewayConfig } from "./config.ts";
import { SupabaseGatewayApi } from "./routes/gateway-api.ts";
import { ingestSiteAnalytics } from "./routes/site-analytics.ts";
import { AuthRateLimiter } from "./security/auth-rate-limit.ts";
import { SupabaseRest } from "./storage/supabase-rest.ts";
import { ChartSharingService, readPublicStrategySnapshot, SupabaseChartSharingStore } from "./trading/chart-sharing-service.ts";
import { youtubeRoute, type YouTubeRouteApi } from "./youtube/routes.ts";
import { loadYouTubeSyncConfig } from "./youtube/config.ts";
import { GoogleYouTubeProvider } from "./youtube/provider.ts";
import { YouTubeService } from "./youtube/service.ts";
import {
  createExchangeConnectionService,
  type ExchangeConnectionService,
} from "./trading/connection-service.ts";
import {
  createTradingWorkbenchService,
  type TradingWorkbenchService,
} from "./trading/workbench-service.ts";
import type { TradingSyncService } from "./trading/sync-service.ts";
import { isPublicTradingProviderError } from "./trading/provider-error-codes.ts";
import { createTradingSyncService } from "./trading-worker.ts";

export type ServerDeps = {
  config: GatewayConfig;
  now?: () => Date;
  api?: GatewayApi;
  authApi?: AuthRouteApi;
  userAdministrationApi?: AdminUsersApi;
  authRateLimiter?: AuthRateLimiter;
  youtubeApi?: YouTubeRouteApi;
  exchangeConnections?: ExchangeConnectionService;
  tradingWorkbench?: TradingWorkbenchService;
  chartSharing?: Pick<ChartSharingService, "createPreview" | "publish">;
  readPublicStrategy?: (id: string) => Promise<PublicStrategySnapshot | null>;
  strategyMetric?: (event: "strategy_preview" | "strategy_publish", values: {
    status: number; error?: string; bytes?: number; candles?: number; replayed?: boolean;
  }) => void;
  tradingSync?: Pick<TradingSyncService, "syncConnection">;
};

export type GatewayUser = { id: string; role: string; publicUid?: number };
export type GatewayApi = {
  authorize(token: string): Promise<GatewayUser | null>;
  listDirectoryResources(includeInactive?: boolean): Promise<unknown[]>;
  createDirectoryResource(
    input: Record<string, unknown>,
    actor: GatewayUser,
  ): Promise<unknown>;
  updateDirectoryResource(
    resourceId: string,
    input: Record<string, unknown>,
    actor: GatewayUser,
  ): Promise<unknown>;
  deleteDirectoryResource(
    resourceId: string,
    actor: GatewayUser,
  ): Promise<void>;
  deleteOwnPost(postId: string, actor: GatewayUser): Promise<string[]>;
  dashboard(): Promise<Record<string, unknown>>;
  listProviders(): Promise<unknown[]>;
  createProvider(input: Record<string, unknown>, actor: GatewayUser): Promise<unknown>;
  listUserConnections(ownerId: string): Promise<unknown[]>;
  membershipAiStatus?(ownerId: string): Promise<Record<string, unknown>>;
  createUserConnection(ownerId: string, input: Record<string, unknown>): Promise<unknown>;
  setDefaultUserConnection(ownerId: string, connectionId: string): Promise<unknown>;
  rotateUserConnectionSecret(
    ownerId: string,
    connectionId: string,
    input: Record<string, unknown>,
  ): Promise<unknown>;
  enqueueJob(ownerId: string, analysisId: string, input: Record<string, unknown>): Promise<unknown>;
  enqueueTradeReviewJob?(ownerId: string, cycleId: string, input: Record<string, unknown>): Promise<unknown>;
  getJob(ownerId: string, jobId: string): Promise<unknown>;
  listTradingLeaderboard?(): Promise<unknown[]>;
  getExchangeConnection?(ownerId: string): Promise<unknown>;
  createExchangeConnection?(ownerId: string, input: Record<string, unknown>): Promise<unknown>;
  syncExchangeConnection?(ownerId: string): Promise<unknown>;
  setExchangeConnectionPublic?(ownerId: string, enabled: boolean): Promise<unknown>;
  disconnectExchangeConnection?(ownerId: string): Promise<unknown>;
  listAdminExchangeConnections?(limit?: number): Promise<unknown[]>;
  disableAdminExchangeConnection?(actorId: string, connectionId: string, reason: string): Promise<unknown>;
  setAdminExchangeDisplayEquity?(actorId: string, connectionId: string, displayEquity: string | null, reason: string): Promise<unknown>;
};

export type AuthRouteApi = {
  login(identifier: string, password: string): Promise<unknown>;
  selectionState(token: string): Promise<unknown>;
  startSelection(token: string): Promise<unknown>;
  refreshSelection(token: string): Promise<unknown>;
  selectCandidate(token: string, uid: unknown): Promise<unknown>;
  completeSelection(token: string): Promise<unknown>;
};

export type AdminUsersApi = {
  summary(actor: GatewayUser): Promise<Record<string, unknown>>;
  listUsers(
    actor: GatewayUser,
    input: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
  setStatus(
    actor: GatewayUser,
    targetId: unknown,
    input: Record<string, unknown>,
  ): Promise<unknown>;
  setMute(
    actor: GatewayUser,
    targetId: unknown,
    input: Record<string, unknown>,
  ): Promise<unknown>;
  setRole(
    actor: GatewayUser,
    targetId: unknown,
    input: Record<string, unknown>,
  ): Promise<unknown>;
  setUid(
    actor: GatewayUser,
    targetId: unknown,
    input: Record<string, unknown>,
  ): Promise<unknown>;
  listAudit(
    actor: GatewayUser,
    input: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
};

type InjectRequest = {
  method?: string;
  url: string;
  payload?: unknown;
  headers?: Record<string, string>;
};
type InjectResponse = {
  statusCode: number;
  body: string;
  headers: Record<string, string>;
  json: () => unknown;
};

export type GatewayServer = {
  inject(request: InjectRequest): Promise<InjectResponse>;
  listen(options: { port: number; host: string }): Promise<void>;
  close(): Promise<void>;
};

function healthPayload(deps: ServerDeps): object {
  let deployment: string | null = null;
  try {
    const candidate = readFileSync("DEPLOYMENT_VERSION", "utf8").trim();
    if (/^[0-9a-f]{40}$/.test(candidate)) deployment = candidate;
  } catch {
    const candidate = String(process.env.DEPLOYMENT_VERSION || "").trim();
    if (/^[0-9a-f]{40}$/.test(candidate)) deployment = candidate;
  }
  return {
    ok: true,
    service: "elliott-wave-ai-gateway",
    deployment,
    features: {
      trading_workbench_v2: deps.config.TRADING_WORKBENCH_V2_ENABLED,
      ...(deps.config.TRADING_PUBLIC_STRATEGIES_ENABLED ? { trading_public_strategies: true } : {}),
      trading_fill_chart: deps.config.TRADING_FILL_CHART_ENABLED && deps.config.TRADING_FILL_CHART_PILOT_UIDS.length === 0,
      ...(deps.config.TRADING_FILL_CHART_ENABLED && deps.config.TRADING_FILL_CHART_PILOT_UIDS.length > 0
        ? { trading_fill_chart_pilot: true }
        : {}),
    },
    time: (deps.now ?? (() => new Date()))().toISOString(),
  };
}

function bearer(headers: Record<string, string>): string {
  return headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1] ?? "";
}

type RouteResult = {
  statusCode: number;
  body: object;
  headers?: Record<string, string>;
};

const AUTH_HEADERS = Object.freeze({
  "cache-control": "no-store",
  pragma: "no-cache",
  "x-content-type-options": "nosniff",
});

function authResult(
  statusCode: number,
  body: object,
  headers: Record<string, string> = {},
): RouteResult {
  return {
    statusCode,
    body,
    headers: { ...AUTH_HEADERS, ...headers },
  };
}

function authFailure(error: unknown): RouteResult {
  const candidate = error as { code?: string; statusCode?: number; message?: string };
  const code = String(candidate?.code || candidate?.message || "service_unavailable");
  const allowed = new Set([
    "invalid_request",
    "invalid_credentials",
    "authentication_required",
    "email_confirmation_required",
    "uid_activation_required",
    "uid_selection_invalid",
    "uid_selection_expired",
    "uid_refresh_exhausted",
    "uid_unavailable",
    "read_only_ack_required",
    "invalid_api_key",
    "invalid_secret_key",
    "invalid_exchange_label",
    "exchange_connection_not_found",
    "exchange_connection_failed",
    "exchange_secret_missing",
    "exchange_secret_invalid",
    "exchange_sync_failed",
    "invalid_exchange_credentials",
    "invalid_trading_provider",
    "trading_provider_disabled",
    "exchange_accounts_invalid",
    "exchange_account_selection_invalid",
    "account_unavailable",
    "credential_accounts_mismatch",
    "public_amounts_consent_required",
    "sync_service_unavailable",
    "trade_cycle_not_found",
    "stale_trade_cycle_revision",
    "invalid_trade_review",
    "invalid_trade_chart_query",
    "invalid_trade_chart_request",
    "invalid_trade_chart_state",
    "invalid_trade_chart_annotation",
    "invalid_trade_chart_annotation_images",
    "request_too_large",
    "trade_chart_invalid_state_price_type",
    "trade_chart_fill_not_owned",
    "trade_chart_cycle_not_owned",
    "trade_chart_account_restricted",
    "stale_trade_chart_state",
    "stale_trade_chart_annotation",
    "invalid_trade_cycle_id",
    "invalid_trade_review_request",
    "trade_not_found",
    "invalid_execution_mode",
    "ai_request_conflict",
    "managed_ai_disabled",
    "binance_1021",
    "binance_1022",
    "binance_2014",
    "binance_2015",
    "binance_unavailable",
    "binance_multi_asset_not_supported",
    "binance_transfer_asset_not_supported",
    "binance_income_window_too_large",
    "binance_invalid_equity",
    "binance_invalid_wallet_balance",
    "binance_invalid_unrealized_pnl",
    "binance_invalid_income",
    "reason_required",
    "uid_already_assigned",
    "account_banned",
    "rate_limited",
    "service_unavailable",
  ]);
  return authResult(
    Number(candidate?.statusCode || 503),
    {
      error: allowed.has(code) || isPublicTradingProviderError(code)
        ? code
        : "service_unavailable",
    },
  );
}

function routeFailure(error: unknown): RouteResult {
  const candidate = error as { statusCode?: number; message?: string };
  const code = String(candidate?.message || "");
  const chartStatus = new Map<string, number>([
    ["invalid_trade_chart_state", 400],
    ["invalid_trade_chart_annotation", 400],
    ["invalid_trade_chart_annotation_images", 400],
    ["trade_chart_fill_not_owned", 404],
    ["trade_chart_cycle_not_owned", 404],
    ["trade_chart_account_restricted", 403],
    ["stale_trade_chart_state", 409],
    ["stale_trade_chart_annotation", 409],
  ]);
  const allowed = new Set([
    "public_strategy_source_not_found",
    "public_strategy_preview_not_found",
    "public_strategy_preview_expired",
    "public_strategy_preview_stale",
    "public_strategy_preview_consumed",
    "public_strategy_publish_forbidden",
    "public_strategy_publish_invalid",
    "public_strategy_selection_invalid",
    "public_strategy_range_invalid",
    "public_strategy_range_too_large",
    "public_strategy_coverage_unavailable",
    "public_strategy_coverage_invalid",
    "public_strategy_indicator_unavailable",
    "public_strategy_indicator_data_unavailable",
    "public_strategy_indicator_output_invalid",
    "public_strategy_indicator_output_missing",
    "public_strategy_source_invalid",
    "public_strategy_amount_invalid",
    "public_strategy_payload_too_large",
    "public_strategy_text_unsafe",
    "public_strategy_drawing_outside_range",
    "public_strategy_unavailable",
    "ai_connection_required",
    "invalid_provider_url",
    "provider_host_not_allowed",
    "provider_name_conflict",
    "provider_save_failed",
    "invalid_image_input",
    "admin_required",
    "administration_failed",
    "user_not_found",
    "invalid_request",
    "invalid_status",
    "invalid_role",
    "invalid_uid",
    "invalid_mute_until",
    "invalid_platform",
    "invalid_resource_url",
    "invalid_avatar_url",
    "invalid_resource_name",
    "invalid_sort_order",
    "resource_not_found",
    "directory_failed",
    "invalid_post_id",
    "post_delete_failed",
    "reason_too_long",
    "cannot_ban_self",
    "cannot_mute_self",
    "cannot_change_own_role",
    "user_is_banned",
    "uid_unavailable",
    "read_only_ack_required",
    "invalid_api_key",
    "invalid_secret_key",
    "invalid_exchange_label",
    "exchange_connection_not_found",
    "exchange_connection_failed",
    "exchange_secret_missing",
    "exchange_secret_invalid",
    "exchange_sync_failed",
    "exchange_sync_gap_too_large",
    "invalid_exchange_credentials",
    "invalid_trading_provider",
    "trading_provider_disabled",
    "exchange_accounts_invalid",
    "exchange_account_selection_invalid",
    "account_unavailable",
    "credential_accounts_mismatch",
    "public_amounts_consent_required",
    "sync_service_unavailable",
    "trade_cycle_not_found",
    "stale_trade_cycle_revision",
    "invalid_trade_review",
    "invalid_trade_chart_query",
    "invalid_trade_chart_request",
    "invalid_trade_chart_state",
    "invalid_trade_chart_annotation",
    "invalid_trade_chart_annotation_images",
    "request_too_large",
    "trade_chart_invalid_state_price_type",
    "trade_chart_fill_not_owned",
    "trade_chart_cycle_not_owned",
    "trade_chart_account_restricted",
    "stale_trade_chart_state",
    "stale_trade_chart_annotation",
    "binance_1021",
    "binance_1022",
    "binance_2014",
    "binance_2015",
    "binance_unavailable",
    "binance_multi_asset_not_supported",
    "binance_transfer_asset_not_supported",
    "binance_income_window_too_large",
    "binance_invalid_equity",
    "binance_invalid_wallet_balance",
    "binance_invalid_unrealized_pnl",
    "binance_invalid_income",
    "exness_invalid_api_key",
    "exness_invalid_signature",
    "exness_permission_denied",
    "exness_rate_limited",
    "exness_unavailable",
    "exness_invalid_private_key",
    "exness_credentials_required",
    "exness_account_ids_required",
    "exness_invalid_account_ids",
    "exness_discovery_not_allowed",
    "exness_access_point_not_allowed",
    "exness_read_only_scope_required",
    "exness_account_trading_disabled",
    "reason_required",
  ]);
  return authResult(
    Number(candidate?.statusCode || chartStatus.get(code) || 500),
    {
      error: allowed.has(code) || isPublicTradingProviderError(code)
        ? code
        : "request_failed",
    },
  );
}

function authOriginAllowed(config: GatewayConfig, headers: Record<string, string>): boolean {
  const origin = String(headers.origin || "").trim().toLowerCase();
  return !origin || config.ALLOWED_WEB_ORIGINS.includes(origin);
}

function canUseTradeChart(config: GatewayConfig, actor: GatewayUser): boolean {
  return config.TRADING_FILL_CHART_ENABLED && (config.TRADING_FILL_CHART_PILOT_UIDS.length === 0
    || (actor.publicUid !== undefined && config.TRADING_FILL_CHART_PILOT_UIDS.includes(actor.publicUid)));
}

const shareWritePath = /^\/v1\/user\/trading-trades\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/(share-preview|share-publish)$/i;
const publicSnapshotPath = /^\/v1\/public\/strategy-snapshots\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const shareRequestLimit = 64 * 1024;

function clientIp(headers: Record<string, string>): string {
  const chain = String(headers["x-forwarded-for"] || "unknown").split(",");
  return chain.at(-1)?.trim() || "unknown";
}

async function authRoute(
  deps: ServerDeps,
  method: string,
  path: string,
  headers: Record<string, string>,
  payload: unknown,
): Promise<RouteResult | null> {
  if (!path.startsWith("/api/auth/")) return null;
  if (!deps.config.AUTH_FEATURE_ENABLED || !deps.authApi) {
    return authResult(503, { error: "service_unavailable" });
  }
  if (!authOriginAllowed(deps.config, headers)) {
    return authResult(403, { error: "invalid_request" });
  }

  const input = payload && typeof payload === "object"
    ? payload as Record<string, unknown>
    : {};
  const limiter = deps.authRateLimiter;
  const ip = clientIp(headers);

  try {
    if (method === "POST" && path === "/api/auth/login") {
      if (!limiter) return authResult(503, { error: "service_unavailable" });
      const decision = limiter.consume(
        "auth-login-ip",
        limiter.subject(ip),
        deps.config.AUTH_LOGIN_LIMIT_PER_15_MINUTES,
        15 * 60 * 1000,
      );
      if (!decision.allowed) {
        return authResult(
          429,
          { error: "rate_limited" },
          { "retry-after": String(decision.retryAfterSeconds) },
        );
      }
      const identifier = String(input.identifier || "").trim();
      const password = String(input.password || "");
      if (!identifier || !password) {
        return authResult(400, { error: "invalid_request" });
      }
      return authResult(200, {
        session: await deps.authApi.login(identifier, password),
      });
    }

    const token = bearer(headers);
    if (!token) return authResult(401, { error: "authentication_required" });

    if (method === "GET" && path === "/api/auth/uid-selection/status") {
      return authResult(200, {
        selection: await deps.authApi.selectionState(token),
      });
    }

    if (
      method === "POST"
      && new Set([
        "/api/auth/uid-selection/start",
        "/api/auth/uid-selection/refresh",
        "/api/auth/uid-selection/select",
        "/api/auth/uid-selection/complete",
      ]).has(path)
    ) {
      if (!limiter) return authResult(503, { error: "service_unavailable" });
      const decision = limiter.consume(
        "uid-selection-ip",
        limiter.subject(ip),
        deps.config.AUTH_UID_ACTION_LIMIT_PER_HOUR,
        60 * 60 * 1000,
      );
      if (!decision.allowed) {
        return authResult(
          429,
          { error: "rate_limited" },
          { "retry-after": String(decision.retryAfterSeconds) },
        );
      }
      if (path.endsWith("/start")) {
        return authResult(200, { selection: await deps.authApi.startSelection(token) });
      }
      if (path.endsWith("/refresh")) {
        return authResult(200, { selection: await deps.authApi.refreshSelection(token) });
      }
      if (path.endsWith("/select")) {
        return authResult(200, {
          selection: await deps.authApi.selectCandidate(token, input.uid),
        });
      }
      return authResult(200, {
        selection: await deps.authApi.completeSelection(token),
      });
    }
    return authResult(404, { error: "invalid_request" });
  } catch (error) {
    return authFailure(error);
  }
}

async function actorFor(deps: ServerDeps, headers: Record<string, string>): Promise<GatewayUser | null> {
  if (!deps.api) return null;
  const token = bearer(headers);
  return token ? deps.api.authorize(token) : null;
}

async function route(
  deps: ServerDeps,
  method: string,
  target: string,
  headers: Record<string, string>,
  payload: unknown,
): Promise<RouteResult> {
  const requestUrl = new URL(target, "http://gateway.local");
  const path = requestUrl.pathname;
  const query = Object.fromEntries(requestUrl.searchParams.entries());
  if (method === "GET" && path === "/health") {
    return { statusCode: 200, body: healthPayload(deps) };
  }
  if (method === "POST" && path === ANALYTICS_FORWARD_PATH) {
    const status = await ingestSiteAnalytics(deps.config, deps.authRateLimiter, bearer(headers), headers["x-analytics-ip"], payload, (deps.now?.() ?? new Date()).getTime());
    return authResult(status, {});
  }
  const snapshotId = path.match(publicSnapshotPath)?.[1];
  if (snapshotId) {
    if (method !== "GET" || !deps.config.TRADING_PUBLIC_STRATEGIES_ENABLED || requestUrl.search) {
      return authResult(404, { error: "not_found" });
    }
    if (!deps.readPublicStrategy) return authResult(503, { error: "public_strategy_unavailable" });
    const snapshot = await deps.readPublicStrategy(snapshotId.toLowerCase());
    if (!snapshot) return authResult(404, { error: "not_found" });
    const etag = `"${snapshot.projection_digest}"`;
    const cache = { etag, "cache-control": "public, max-age=0, must-revalidate", "x-content-type-options": "nosniff" };
    const candidates = headers["if-none-match"]?.split(",").map((value) => value.trim().replace(/^W\//, ""));
    if (candidates?.some((value) => value === etag || value === "*")) return { statusCode: 304, body: {}, headers: cache };
    return { statusCode: 200, body: snapshot, headers: cache };
  }
  const auth = await authRoute(deps, method, path, headers, payload);
  if (auth) return auth;
  const api = deps.api;
  if (!api) return { statusCode: 503, body: { error: "gateway_not_configured" } };
  if (method === "GET" && path === "/api/directory") {
    return {
      statusCode: 200,
      body: { resources: await api.listDirectoryResources(false) },
      headers: { "cache-control": "public, max-age=60, stale-while-revalidate=300" },
    };
  }
  if (method === "GET" && path === "/api/trading-leaderboard") {
    if (!api.listTradingLeaderboard) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return {
      statusCode: 200,
      body: { entries: await api.listTradingLeaderboard() },
      headers: { "cache-control": "no-store" },
    };
  }
  const shareAction = path.match(shareWritePath);
  const actor = await actorFor(deps, headers);
  if (!actor && shareAction) return authResult(401, { error: "authentication_required" });
  if (!actor) return { statusCode: 401, body: { error: "authentication_required" } };
  if (path.startsWith("/v1/youtube/")) {
    if (!authOriginAllowed(deps.config, headers)) return { statusCode: 403, body: { error: "invalid_request" } };
    return youtubeRoute(deps.youtubeApi, actor.id, method, path, payload);
  }
  if (path.startsWith("/v1/admin/") && actor.role !== "admin") {
    return { statusCode: 403, body: { error: "admin_required" } };
  }
  const administration = deps.userAdministrationApi;
  if (method === "GET" && path === "/v1/admin/users/summary") {
    if (!administration) {
      return { statusCode: 503, body: { error: "administration_unavailable" } };
    }
    return { statusCode: 200, body: await administration.summary(actor) };
  }
  if (method === "GET" && path === "/v1/admin/users") {
    if (!administration) {
      return { statusCode: 503, body: { error: "administration_unavailable" } };
    }
    return { statusCode: 200, body: await administration.listUsers(actor, query) };
  }
  const userActionMatch = path.match(
    /^\/v1\/admin\/users\/([^/]+)\/(status|mute|role|uid)$/,
  );
  if (method === "POST" && userActionMatch?.[1] && userActionMatch?.[2]) {
    if (!administration) {
      return { statusCode: 503, body: { error: "administration_unavailable" } };
    }
    const targetId = decodeURIComponent(userActionMatch[1]);
    const input = (payload ?? {}) as Record<string, unknown>;
    const action = userActionMatch[2];
    const user = action === "status"
      ? await administration.setStatus(actor, targetId, input)
      : action === "mute"
      ? await administration.setMute(actor, targetId, input)
      : action === "role"
      ? await administration.setRole(actor, targetId, input)
      : await administration.setUid(actor, targetId, input);
    return { statusCode: 200, body: { user } };
  }
  if (method === "GET" && path === "/v1/admin/moderation-audit") {
    if (!administration) {
      return { statusCode: 503, body: { error: "administration_unavailable" } };
    }
    return { statusCode: 200, body: await administration.listAudit(actor, query) };
  }
  const postDeleteMatch = path.match(/^\/v1\/community\/posts\/([^/]+)\/delete$/);
  if (method === "POST" && postDeleteMatch?.[1]) {
    const storagePaths = await api.deleteOwnPost(
      decodeURIComponent(postDeleteMatch[1]),
      actor,
    );
    return { statusCode: 200, body: { deleted: true, storage_paths: storagePaths } };
  }
  if (method === "GET" && path === "/v1/admin/directory") {
    return {
      statusCode: 200,
      body: { resources: await api.listDirectoryResources(true) },
    };
  }
  if (method === "POST" && path === "/v1/admin/directory") {
    return {
      statusCode: 201,
      body: {
        resource: await api.createDirectoryResource(
          (payload ?? {}) as Record<string, unknown>,
          actor,
        ),
      },
    };
  }
  const directoryMatch = path.match(/^\/v1\/admin\/directory\/([^/]+)$/);
  if (method === "POST" && directoryMatch?.[1]) {
    return {
      statusCode: 200,
      body: {
        resource: await api.updateDirectoryResource(
          decodeURIComponent(directoryMatch[1]),
          (payload ?? {}) as Record<string, unknown>,
          actor,
        ),
      },
    };
  }
  const directoryDeleteMatch = path.match(/^\/v1\/admin\/directory\/([^/]+)\/delete$/);
  if (method === "POST" && directoryDeleteMatch?.[1]) {
    await api.deleteDirectoryResource(
      decodeURIComponent(directoryDeleteMatch[1]),
      actor,
    );
    return { statusCode: 200, body: { deleted: true } };
  }
  if (method === "GET" && path === "/v1/admin/dashboard") {
    return { statusCode: 200, body: await api.dashboard() };
  }
  if (method === "GET" && path === "/v1/admin/providers") {
    return { statusCode: 200, body: { providers: await api.listProviders() } };
  }
  if (method === "POST" && path === "/v1/admin/providers") {
    return {
      statusCode: 201,
      body: { provider: await api.createProvider((payload ?? {}) as Record<string, unknown>, actor) },
    };
  }
  if (method === "GET" && path === "/v1/user/ai-connections") {
    return {
      statusCode: 200,
      body: { connections: await api.listUserConnections(actor.id) },
    };
  }
  if (method === "GET" && path === "/v1/user/trading-workbench") {
    if (!deps.tradingWorkbench) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return { statusCode: 200, body: { workbench: await deps.tradingWorkbench.getDashboard(actor.id, query) }, headers: { "cache-control": "no-store" } };
  }
  if (method === "GET" && path === "/v1/user/trading-chart-access") {
    const enabled = canUseTradeChart(deps.config, actor);
    return authResult(200, {
      enabled,
      ...(deps.config.TRADING_PUBLIC_STRATEGIES_ENABLED && enabled ? { share_enabled: true } : {}),
    });
  }
  if (shareAction?.[1]) {
    if (method !== "POST" || requestUrl.search || !deps.config.TRADING_PUBLIC_STRATEGIES_ENABLED || !canUseTradeChart(deps.config, actor)) {
      return authResult(404, { error: "not_found" });
    }
    if (!authOriginAllowed(deps.config, headers)) return authResult(403, { error: "invalid_request" });
    if (!deps.chartSharing || !deps.authRateLimiter) return authResult(503, { error: "public_strategy_unavailable" });
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return authResult(400, { error: "invalid_request" });
    if (Buffer.byteLength(JSON.stringify(payload), "utf8") > shareRequestLimit) return authResult(413, { error: "request_too_large" });
    const preview = shareAction[2]?.toLowerCase() === "share-preview";
    const limiter = deps.authRateLimiter;
    const decision = limiter.consume(preview ? "strategy_preview" : "strategy_publish",
      limiter.subject(actor.id), preview ? 12 : 8, 60_000);
    if (!decision.allowed) return authResult(429, { error: "rate_limited" }, { "retry-after": String(decision.retryAfterSeconds) });
    const id = shareAction[1].toLowerCase();
    try {
      if (preview) {
        const result = await deps.chartSharing.createPreview(actor.id, id, payload);
        deps.strategyMetric?.("strategy_preview", {
          status: 201, bytes: Buffer.byteLength(JSON.stringify(result.projection), "utf8"), candles: result.projection.candles.length,
        });
        return authResult(201, result);
      }
      const result = await deps.chartSharing.publish(actor.id, id, payload);
      const status = result.replayed ? 200 : 201;
      deps.strategyMetric?.("strategy_publish", { status, replayed: result.replayed });
      return authResult(status, result);
    } catch (error) {
      const result = routeFailure(error);
      const { error: reason } = result.body as { error: string };
      deps.strategyMetric?.(preview ? "strategy_preview" : "strategy_publish", { status: result.statusCode, error: reason });
      return result;
    }
  }
  const tradeChartMatch = path.match(/^\/v1\/user\/trading-trades\/([0-9a-f-]+)\/chart$/i);
  if (tradeChartMatch?.[1]) {
    if (!canUseTradeChart(deps.config, actor)) return authResult(404, { error: "not_found" });
    if (!deps.tradingWorkbench) return authResult(503, { error: "gateway_not_configured" });
    const cycleId = decodeURIComponent(tradeChartMatch[1]);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cycleId)
      || method !== "GET") return authResult(404, { error: "not_found" });
    return authResult(200, { chart: await deps.tradingWorkbench.getChart(actor.id, cycleId, query) });
  }
  const tradeChartStateMatch = path.match(/^\/v1\/user\/trading-trades\/([0-9a-f-]+)\/chart-state$/i);
  if (tradeChartStateMatch?.[1]) {
    if (!canUseTradeChart(deps.config, actor)) return authResult(404, { error: "not_found" });
    if (!deps.tradingWorkbench) return authResult(503, { error: "gateway_not_configured" });
    const cycleId = decodeURIComponent(tradeChartStateMatch[1]);
    if (method !== "PUT" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cycleId)) {
      return authResult(404, { error: "not_found" });
    }
    if (!authOriginAllowed(deps.config, headers)) return authResult(403, { error: "invalid_request" });
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return authResult(400, { error: "invalid_trade_chart_request" });
    if (Buffer.byteLength(JSON.stringify(payload), "utf8") > 32 * 1024) return authResult(413, { error: "request_too_large" });
    return authResult(200, {
      chart_state: await deps.tradingWorkbench.saveChartState(actor.id, cycleId, payload, bearer(headers)),
    });
  }
  const tradeFillAnnotationMatch = path.match(/^\/v1\/user\/trading-trades\/([0-9a-f-]+)\/fills\/([1-9]\d{0,29})\/annotation$/i);
  if (tradeFillAnnotationMatch?.[1] && tradeFillAnnotationMatch[2]) {
    if (!canUseTradeChart(deps.config, actor)) return authResult(404, { error: "not_found" });
    if (!deps.tradingWorkbench) return authResult(503, { error: "gateway_not_configured" });
    const cycleId = decodeURIComponent(tradeFillAnnotationMatch[1]);
    if (method !== "PUT" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cycleId)) {
      return authResult(404, { error: "not_found" });
    }
    if (!authOriginAllowed(deps.config, headers)) return authResult(403, { error: "invalid_request" });
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return authResult(400, { error: "invalid_trade_chart_request" });
    if (Buffer.byteLength(JSON.stringify(payload), "utf8") > 32 * 1024) return authResult(413, { error: "request_too_large" });
    return authResult(200, {
      annotation: await deps.tradingWorkbench.saveFillAnnotation(
        actor.id,
        cycleId,
        tradeFillAnnotationMatch[2],
        payload,
        bearer(headers),
      ),
    });
  }
  const tradingAiReviewMatch = path.match(/^\/v1\/user\/trading-trades\/([^/]+)\/ai-review$/);
  if (method === "POST" && tradingAiReviewMatch?.[1]) {
    if (!api.enqueueTradeReviewJob) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return {
      statusCode: 202,
      body: { job: await api.enqueueTradeReviewJob(actor.id, decodeURIComponent(tradingAiReviewMatch[1]), (payload ?? {}) as Record<string, unknown>) },
    };
  }
  const tradingTradeMatch = path.match(/^\/v1\/user\/trading-trades\/([^/]+)(\/review)?$/);
  if (tradingTradeMatch?.[1]) {
    if (!deps.tradingWorkbench) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    const cycleId = decodeURIComponent(tradingTradeMatch[1]);
    if (method === "GET" && !tradingTradeMatch[2]) {
      return { statusCode: 200, body: { detail: await deps.tradingWorkbench.getTrade(actor.id, cycleId, query.timezone) }, headers: { "cache-control": "no-store" } };
    }
    if (method === "PUT" && tradingTradeMatch[2]) {
      return { statusCode: 200, body: { review: await deps.tradingWorkbench.saveReview(actor.id, cycleId, (payload ?? {}) as Record<string, unknown>) } };
    }
  }
  if (method === "GET" && path === "/v1/user/membership-ai") {
    if (!api.membershipAiStatus) return { statusCode: 503, body: { error: "managed_ai_disabled" } };
    return { statusCode: 200, body: await api.membershipAiStatus(actor.id) };
  }
  if (method === "GET" && path === "/v1/admin/trading-connections") {
    if (!api.listAdminExchangeConnections) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return { statusCode: 200, body: { connections: await api.listAdminExchangeConnections(Number(query.limit || 100)) } };
  }
  const adminExchangeMatch = path.match(/^\/v1\/admin\/trading-connections\/([^/]+)\/disable$/);
  if (method === "POST" && adminExchangeMatch?.[1]) {
    if (!api.disableAdminExchangeConnection) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return { statusCode: 200, body: { connection: await api.disableAdminExchangeConnection(actor.id, decodeURIComponent(adminExchangeMatch[1]), String((payload as Record<string, unknown> | null)?.reason || "")) } };
  }
  const adminDisplayEquityMatch = path.match(/^\/v1\/admin\/trading-connections\/([^/]+)\/display-equity$/);
  if (method === "POST" && adminDisplayEquityMatch?.[1]) {
    if (!api.setAdminExchangeDisplayEquity) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    const input = (payload ?? {}) as Record<string, unknown>;
    const displayEquity = input.display_equity_usdt == null || String(input.display_equity_usdt).trim() === "" ? null : String(input.display_equity_usdt).trim();
    return { statusCode: 200, body: { connection: await api.setAdminExchangeDisplayEquity(actor.id, decodeURIComponent(adminDisplayEquityMatch[1]), displayEquity, String(input.reason || "")) } };
  }
  if (method === "GET" && path === "/v1/user/exchange-connection") {
    if (!api.getExchangeConnection) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return { statusCode: 200, body: { connection: await api.getExchangeConnection(actor.id) } };
  }
  if (method === "POST" && path === "/v1/user/exchange-connection") {
    if (!api.createExchangeConnection) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return { statusCode: 201, body: { connection: await api.createExchangeConnection(actor.id, (payload ?? {}) as Record<string, unknown>) } };
  }
  if (method === "POST" && path === "/v1/user/exchange-connection/sync") {
    if (!api.syncExchangeConnection) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return { statusCode: 200, body: { connection: await api.syncExchangeConnection(actor.id) } };
  }
  if (method === "POST" && path === "/v1/user/exchange-connection/public") {
    if (!api.setExchangeConnectionPublic) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return {
      statusCode: 200,
      body: {
        connection: await api.setExchangeConnectionPublic(
          actor.id,
          (payload as Record<string, unknown> | null)?.public_enabled === true,
        ),
      },
    };
  }
  if (method === "POST" && path === "/v1/user/exchange-connection/disconnect") {
    if (!api.disconnectExchangeConnection) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return { statusCode: 200, body: { connection: await api.disconnectExchangeConnection(actor.id) } };
  }
  if (method === "GET" && path === "/v1/user/exchange-connections") {
    if (!deps.exchangeConnections) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return { statusCode: 200, body: { connections: await deps.exchangeConnections.list(actor.id) } };
  }
  if (method === "POST" && path === "/v1/user/exchange-connections/validate") {
    if (!deps.exchangeConnections) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return {
      statusCode: 200,
      body: { validation: await deps.exchangeConnections.validate(actor.id, (payload ?? {}) as Record<string, unknown>) },
    };
  }
  if (method === "POST" && path === "/v1/user/exchange-connections/connect") {
    if (!deps.exchangeConnections) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    return {
      statusCode: 201,
      body: await deps.exchangeConnections.connect(actor.id, (payload ?? {}) as Record<string, unknown>),
    };
  }
  const exchangeConnectionAction = path.match(/^\/v1\/user\/exchange-connections\/([^/]+)\/(sync|reverify|public|disconnect|data)$/);
  if (exchangeConnectionAction?.[1] && exchangeConnectionAction[2]) {
    if (!deps.exchangeConnections) return { statusCode: 503, body: { error: "gateway_not_configured" } };
    const connectionId = decodeURIComponent(exchangeConnectionAction[1]);
    const action = exchangeConnectionAction[2];
    const input = (payload ?? {}) as Record<string, unknown>;
    if (method === "POST" && action === "reverify") {
      return { statusCode: 200, body: await deps.exchangeConnections.rotateCredentials(actor.id, connectionId, input) };
    }
    if (method === "POST" && action === "public") {
      return {
        statusCode: 200,
        body: {
          connection: await deps.exchangeConnections.setPublic(
            actor.id,
            connectionId,
            input.public_enabled === true,
            input.public_amounts_consent === true,
          ),
        },
      };
    }
    if (method === "POST" && action === "disconnect") {
      return { statusCode: 200, body: { connection: await deps.exchangeConnections.disconnect(actor.id, connectionId) } };
    }
    if (method === "DELETE" && action === "data") {
      return { statusCode: 202, body: { deletion: await deps.exchangeConnections.requestDeletion(actor.id, connectionId) } };
    }
    if (method === "POST" && action === "sync") {
      if (!deps.tradingSync) throw Object.assign(new Error("sync_service_unavailable"), { statusCode: 503 });
      return { statusCode: 200, body: { sync: await deps.tradingSync.syncConnection(connectionId, { manual: true, owner_id: actor.id }) } };
    }
  }
  if (method === "POST" && path === "/v1/user/ai-connections") {
    return {
      statusCode: 201,
      body: {
        connection: await api.createUserConnection(
          actor.id,
          (payload ?? {}) as Record<string, unknown>,
        ),
      },
    };
  }
  const defaultConnectionMatch = path.match(/^\/v1\/user\/ai-connections\/([^/]+)\/default$/);
  if (method === "POST" && defaultConnectionMatch?.[1]) {
    return {
      statusCode: 200,
      body: {
        connection: await api.setDefaultUserConnection(
          actor.id,
          decodeURIComponent(defaultConnectionMatch[1]),
        ),
      },
    };
  }
  const rotateConnectionMatch = path.match(/^\/v1\/user\/ai-connections\/([^/]+)\/rotate-key$/);
  if (method === "POST" && rotateConnectionMatch?.[1]) {
    return {
      statusCode: 200,
      body: {
        connection: await api.rotateUserConnectionSecret(
          actor.id,
          decodeURIComponent(rotateConnectionMatch[1]),
          (payload ?? {}) as Record<string, unknown>,
        ),
      },
    };
  }
  const runMatch = path.match(/^\/v1\/analyses\/([^/]+)\/ai-run$/);
  if (method === "POST" && runMatch?.[1]) {
    return {
      statusCode: 202,
      body: {
        job: await api.enqueueJob(
          actor.id,
          decodeURIComponent(runMatch[1]),
          (payload ?? {}) as Record<string, unknown>,
        ),
      },
    };
  }
  const jobMatch = path.match(/^\/v1\/jobs\/([^/]+)$/);
  if (method === "GET" && jobMatch?.[1]) {
    return {
      statusCode: 200,
      body: { job: await api.getJob(actor.id, decodeURIComponent(jobMatch[1])) },
    };
  }
  return { statusCode: 404, body: { error: "not_found" } };
}

export function buildServer(deps: ServerDeps): GatewayServer {
  let active: ReturnType<typeof createServer> | null = null;
  const runtimeDeps: ServerDeps = {
    ...deps,
    authRateLimiter: deps.authRateLimiter
      ?? new AuthRateLimiter(deps.config.AI_SECRET_MASTER_KEY),
  };
  return {
    async inject(request) {
      let result;
      try {
        result = await route(
          runtimeDeps,
          request.method ?? "GET",
          request.url,
          request.headers ?? {},
          request.payload,
        );
      } catch (error) {
        result = routeFailure(error);
      }
      const body = JSON.stringify(result.body);
      return {
        statusCode: result.statusCode,
        body,
        headers: result.headers ?? {},
        json: () => JSON.parse(body),
      };
    },
    async listen(options) {
      active = createServer(async (request: IncomingMessage, response: ServerResponse) => {
        const origin = String(request.headers.origin ?? "");
        if (runtimeDeps.config.ALLOWED_WEB_ORIGINS.includes(origin.toLowerCase())) {
          response.setHeader("access-control-allow-origin", origin);
          response.setHeader("vary", "origin");
        }
        response.setHeader("access-control-allow-headers", "authorization, content-type");
        response.setHeader("access-control-allow-methods", "GET, POST, PUT, DELETE, OPTIONS");
        if (request.method === "OPTIONS") {
          response.statusCode = 204;
          response.end();
          return;
        }
        const requestPath = new URL(request.url ?? "/", "http://gateway.local").pathname;
        const isTradeChartWrite = request.method === "PUT" && (
          /^\/v1\/user\/trading-trades\/[0-9a-f-]+\/chart-state$/i.test(requestPath)
          || /^\/v1\/user\/trading-trades\/[0-9a-f-]+\/fills\/[1-9]\d{0,29}\/annotation$/i.test(requestPath)
        );
        const requestLimit = requestPath === ANALYTICS_FORWARD_PATH
          ? ANALYTICS_BATCH_BYTES
          : request.method === "POST" && shareWritePath.test(requestPath)
          ? shareRequestLimit
          : isTradeChartWrite
          ? 32 * 1024
          : requestPath.startsWith("/api/auth/")
            ? 64 * 1024
            : runtimeDeps.config.AI_MAX_IMAGE_BYTES + 1024 * 1024;
        const chunks: Buffer[] = [];
        let receivedBytes = 0;
        try {
          for await (const chunk of request) {
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            receivedBytes += bytes.byteLength;
            if (receivedBytes > requestLimit) {
              throw Object.assign(new Error("request_too_large"), { statusCode: 413 });
            }
            chunks.push(bytes);
          }
          const raw = Buffer.concat(chunks, receivedBytes).toString("utf8");
          const payload = raw ? JSON.parse(raw) : undefined;
          const headers = Object.fromEntries(
            Object.entries(request.headers).map(([key, value]) => [key, String(value ?? "")]),
          );
          const result = await route(
            runtimeDeps,
            request.method ?? "GET",
            request.url ?? "/",
            headers,
            payload,
          );
          response.statusCode = result.statusCode;
          response.setHeader("content-type", "application/json; charset=utf-8");
          for (const [key, value] of Object.entries(result.headers ?? {})) {
            response.setHeader(key, value);
          }
          response.end(JSON.stringify(result.body));
        } catch (error) {
          const failure = routeFailure(error);
          response.statusCode = failure.statusCode;
          response.setHeader("content-type", "application/json; charset=utf-8");
          for (const [key, value] of Object.entries(failure.headers ?? {})) {
            response.setHeader(key, value);
          }
          response.end(JSON.stringify(failure.body));
        }
      });
      await new Promise<void>((resolve, reject) => {
        active?.once("error", reject);
        active?.listen(options.port, options.host, resolve);
      });
    },
    async close() {
      if (!active) return;
      await new Promise<void>((resolve, reject) => {
        active?.close((error) => error ? reject(error) : resolve());
      });
    },
  };
}

const isMain = process.argv[1]
  ? fileURLToPath(import.meta.url) === process.argv[1]
  : false;

if (isMain) {
  const config = loadConfig(process.env);
  let youtubeApi: YouTubeRouteApi | undefined;
  try {
    const youtubeConfig = loadYouTubeSyncConfig(process.env);
    youtubeApi = new YouTubeService(youtubeConfig, { provider: new GoogleYouTubeProvider(youtubeConfig) });
  } catch {
    // A malformed optional integration must not take login, posting or other
    // existing Gateway services offline. Never print configuration values.
    console.warn("youtube_configuration_unavailable");
  }
  const tradingWorkbench = createTradingWorkbenchService(config);
  const server = buildServer({
    config,
    api: new SupabaseGatewayApi(config),
    authApi: new AuthApi(config),
    userAdministrationApi: new UserAdministrationApi(config),
    exchangeConnections: createExchangeConnectionService(config),
    tradingWorkbench,
    chartSharing: new ChartSharingService(new SupabaseChartSharingStore(new SupabaseRest(config)), tradingWorkbench),
    readPublicStrategy: (id) => readPublicStrategySnapshot(config, id),
    strategyMetric: (event, values) => process.stdout.write(`${JSON.stringify({ event, ...values })}\n`),
    tradingSync: createTradingSyncService(config),
    ...(youtubeApi ? { youtubeApi } : {}),
  });
  await server.listen({ port: config.PORT, host: "127.0.0.1" });
}
