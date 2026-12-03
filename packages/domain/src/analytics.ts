export const ANALYTICS_FORWARD_PATH = "/_internal/site-analytics";
export const ANALYTICS_BATCH_BYTES = 8 * 1024;
export const ANALYTICS_MAX_EVENTS = 20;

const events = new Set<string>([
  "page_view", "reading_start", "reading_search", "community_open", "post_published",
  "comment_published", "tool_open", "login_completed", "sign_up_completed", "uid_activated",
  "checkout_open",
]);
const areas = new Set<string>([
  "home", "community", "library", "knowledge", "tools", "account", "membership", "learning", "research", "other",
]);
const sources = new Set<string>(["direct", "search", "social", "external", "internal"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function membership(value: unknown, allowed: ReadonlySet<string>): value is string {
  return typeof value === "string" && allowed.has(value);
}

function uuidString(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}

export function analyticsSecret(value: string | undefined) {
  const secret = value?.trim();
  return secret && /^[A-Za-z0-9_-]{43,128}$/.test(secret) ? secret : undefined;
}

export function parseAnalyticsBatch(input: unknown, now = Date.now()) {
  if (!record(input)) return null;
  const { visitor, session, events: entries } = input;
  if (!uuidString(visitor) || !uuidString(session) || !Array.isArray(entries)
    || entries.length < 1 || entries.length > ANALYTICS_MAX_EVENTS) return null;

  const payload = [];
  for (const entry of entries) {
    if (!record(entry)) return null;
    const { id, event, area, source, at } = entry;
    if (!uuidString(id) || !membership(event, events) || !membership(area, areas)
      || !membership(source, sources) || typeof at !== "string" || at.length !== 24) return null;
    const timestamp = Date.parse(at);
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== at
      || timestamp < now - 86400000 || timestamp > now + 60000) return null;
    payload.push({ id: id.toLowerCase(), event, area, source, at });
  }
  return { visitor: visitor.toLowerCase(), session: session.toLowerCase(), events: payload };
}
