export type AnalyticsArea = "home" | "community" | "library" | "knowledge" | "tools" | "account" | "membership" | "learning" | "research" | "other";
type ClientEventName = "page_view" | "reading_start" | "post_published" | "comment_published" | "login_completed" | "sign_up_completed" | "uid_activated";
type ClientEvent = { event: ClientEventName; area: AnalyticsArea; at: string };
type AnalyticsWindow = Window & {
  doNotTrack?: string;
  wavekbAnalytics?: (event: ClientEvent) => void;
  wavekbAnalyticsPending?: ClientEvent[];
};

export function analyticsAreaForPath(pathname: string): AnalyticsArea | null {
  const path = pathname.replace(/\/+$/, "");
  const [section, child] = path.slice(1).split("/");
  if (!section) return "home";
  switch (section) {
    case "knowledge": return child === "books" ? "library" : "knowledge";
    case "community": return child === "compose" || path.endsWith("/new") || path.endsWith("/edit") ? null : "community";
    case "tools":
    case "leaderboard": return "tools";
    case "login":
    case "register": return "account";
    case "membership": return child === "plans" ? "membership" : null;
    case "subscribe": return path === "/subscribe" ? "membership" : null;
    case "courses": return "learning";
    case "mentors": return child === "manage" ? null : "learning";
    case "research": return "research";
    case "privacy":
    case "terms": return "other";
    default: return null;
  }
}

export function trackAnalytics(event: ClientEventName, area: AnalyticsArea, carriesAcrossNavigation = false) {
  try {
    if (typeof window === "undefined" || document.body.dataset.wavekbAnalytics !== "on" || document.visibilityState !== "visible") return;
    const browser = window as AnalyticsWindow;
    const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (privacy.globalPrivacyControl || [privacy.doNotTrack, browser.doNotTrack].some((value) => value === "1" || value === "yes")) return;
    const item = { event, area, at: new Date().toISOString() };
    if (browser.wavekbAnalytics) {
      browser.wavekbAnalytics(item);
      return;
    }
    if (carriesAcrossNavigation) {
      try {
        const key = "wavekb:analytics:pending";
        const pending = JSON.parse(sessionStorage.getItem(key) || "[]") as ClientEvent[];
        sessionStorage.setItem(key, JSON.stringify([...pending.slice(-9), item]));
        return;
      } catch { /* The pending event can still be recorded on this page. */ }
    }
    const pending = browser.wavekbAnalyticsPending ??= [];
    if (pending.length < 20) pending.push(item);
  } catch { /* Analytics never blocks a user action or navigation. */ }
}
