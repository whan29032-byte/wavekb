(() => {
  const privacyOptOut = () => navigator.globalPrivacyControl
    || [navigator.doNotTrack, window.doNotTrack].some((value) => value === "1" || value === "yes");
  if (privacyOptOut() || document.body?.dataset.wavekbAnalytics !== "on" || !window.crypto?.randomUUID || window.wavekbAnalytics) return;

  const visitorKey = "wavekb:analytics:visitor";
  const sessionKey = "wavekb:analytics:session";
  const pendingKey = "wavekb:analytics:pending";
  const eventNames = new Set(["page_view", "reading_start", "reading_search", "community_open", "post_published", "comment_published", "tool_open", "login_completed", "sign_up_completed", "uid_activated", "checkout_open"]);
  const areas = new Set(["home", "community", "library", "knowledge", "tools", "account", "membership", "learning", "research", "other"]);
  const clickAreas = new Map([
    ["community_open", "community"],
    ["tool_open", "tools"],
    ["reading_search", "knowledge"],
    ["checkout_open", "membership"],
  ]);
  const batchSize = 20;
  const queue = [];
  let timer;
  let visitor;
  let session;

  function read(storage, key) {
    try { return JSON.parse(window[storage].getItem(key) || "null"); }
    catch { return null; }
  }

  function write(storage, key, value) {
    try { window[storage].setItem(key, JSON.stringify(value)); }
    catch { /* The identifiers remain available in memory when storage is disabled. */ }
  }

  function identity(saved, now, expiresIn) {
    if (saved && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(saved.id) && saved.until > now) return saved;
    return { id: window.crypto.randomUUID(), until: now + expiresIn };
  }

  function referrerSource() {
    if (!document.referrer) return "direct";
    try {
      const { origin, hostname } = new URL(document.referrer);
      if (origin === location.origin) return "internal";
      if (/(?:^|\.)(?:baidu\.com|bing\.com|duckduckgo\.com|yahoo\.com|sogou\.com)$/.test(hostname)
        || /^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(hostname)) return "search";
      if (/(?:^|\.)(?:x\.com|twitter\.com|t\.co|discord\.com|discord\.gg|telegram\.org|t\.me|reddit\.com|facebook\.com|linkedin\.com|weibo\.com)$/.test(hostname)) return "social";
      return "external";
    } catch {
      return "direct";
    }
  }

  const source = referrerSource();

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (privacyOptOut()) queue.length = 0;
    if (!queue.length) return;
    const now = Date.now();
    const nextVisitor = identity(visitor || read("localStorage", visitorKey), now, 30 * 24 * 60 * 60 * 1000);
    if (nextVisitor !== visitor) {
      visitor = nextVisitor;
      write("localStorage", visitorKey, visitor);
    }
    session = identity(session || read("sessionStorage", sessionKey), now, 30 * 60 * 1000);
    session.until = now + 30 * 60 * 1000;
    write("sessionStorage", sessionKey, session);
    const events = queue.splice(0, batchSize);
    void fetch("/api/analytics/events", {
      method: "POST",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ visitor: visitor.id, session: session.id, events }),
      credentials: "omit",
      referrerPolicy: "origin",
      keepalive: true,
    }).catch(() => undefined);
  }

  function collect(item) {
    if (privacyOptOut() || !eventNames.has(item?.event) || !areas.has(item?.area)
      || typeof item.at !== "string" || !Number.isFinite(Date.parse(item.at)) || queue.length >= batchSize) return;
    queue.push({ id: window.crypto.randomUUID(), event: item.event, area: item.area, source, at: item.at });
    if (queue.length === batchSize) {
      clearTimeout(timer);
      timer = setTimeout(flush, 0);
    } else if (timer === undefined) {
      timer = setTimeout(flush, 5000);
    }
  }

  window.wavekbAnalytics = collect;
  const carried = read("sessionStorage", pendingKey);
  try { sessionStorage.removeItem(pendingKey); }
  catch { /* Storage may be disabled. */ }
  const initial = [
    ...(Array.isArray(carried) ? carried.slice(-10) : []),
    ...(window.wavekbAnalyticsPending || []),
  ];
  delete window.wavekbAnalyticsPending;
  initial.filter((item) => typeof item?.at === "string").sort((a, b) => a.at.localeCompare(b.at)).forEach(collect);
  try {
    if (document.cookie.split(/;\s*/).includes("wavekb-analytics-login=1")) {
      document.cookie = `wavekb-analytics-login=; Path=/; Max-Age=0; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
      collect({ event: "login_completed", area: "account", at: new Date().toISOString() });
    }
  } catch { /* A blocked cookie jar must not interrupt collection. */ }

  document.addEventListener("click", (event) => {
    if (!event.isTrusted || document.visibilityState !== "visible" || !(event.target instanceof Element)) return;
    const link = event.target.closest("[data-analytics-event]");
    const name = link?.getAttribute("data-analytics-event");
    const area = link?.getAttribute("data-analytics-area") || clickAreas.get(name);
    if (clickAreas.has(name) && area) collect({ event: name, area, at: new Date().toISOString() });
  }, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("pagehide", flush);
})();
