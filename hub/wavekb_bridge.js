/* WaveKB's isolated chart protocol. No login, note text, positions or account records cross this boundary. */
(() => {
  'use strict';
  const periods = new Set(['1m', '3m', '5m', '15m', '30m', '45m', '1h', '2h', '3h', '4h', '1d', '1w', '1M', '3M', '6M', '12M']);
  const roles = new Set(['open', 'add', 'reduce', 'close', 'reverse_open']);
  const nonce = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const markerId = /^m[1-9]\d{0,5}$/;
  const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
  function isMarket(value) {
    return record(value) && Object.keys(value).length === 4 && value.provider === 'binance' && value.product === 'usdt_perpetual'
      && typeof value.symbol === 'string' && /^[A-Z0-9]{1,24}USDT$/.test(value.symbol) && periods.has(value.timeframe);
  }
  function isMarker(value) {
    return record(value) && Object.keys(value).length === 4 && typeof value.marker === 'string' && markerId.test(value.marker)
      && typeof value.timestamp === 'string' && value.timestamp.length <= 32 && Number.isFinite(Date.parse(value.timestamp))
      && typeof value.price === 'string' && value.price.length <= 36 && /^\d+(\.\d+)?$/.test(value.price) && +value.price > 0 && roles.has(value.role);
  }
  function start(callbacks) {
    const origin = window.WaveKBParentOrigin;
    const parent = window.parent;
    if (!origin || parent === window) return { select() {}, syncing: () => false, openScope() {}, publish() {}, restored() {}, isCurrent: () => false };
    const epoch = crypto.randomUUID();
    let session, established = false, visible = new Set();
    let syncEnabled = false, scope, lockedSymbol;
    const post = (data) => parent.postMessage({ v: 2, session, epoch, ...data }, origin);
    window.addEventListener('message', (event) => {
      if (event.source !== parent || event.origin !== origin) return;
      const value = event.data;
      if (!record(value) || typeof value.session !== 'string' || !nonce.test(value.session)) return;
      const keys = Object.keys(value).length;
      if (value.v === 2) {
        if (!established || !session || value.session !== session || value.epoch !== epoch) return;
        if (value.type === 'sync-enable' && keys === 4 && !syncEnabled) {
          syncEnabled = true;
          callbacks.enableSync?.();
        } else if (value.type === 'sync-restore' && keys === 7 && syncEnabled && scope
          && value.context === scope.context && value.symbol === scope.symbol
          && (value.document === null || window.WaveKBChartState?.valid(value.document))) {
          callbacks.restore?.(scope, value.document);
        }
        return;
      }
      if (value.v !== 1) return;
      if (value.type === 'probe' && keys === 3) {
        if (session && session !== value.session) { callbacks.markers([]); if (syncEnabled) callbacks.resetSync?.(); }
        if (session !== value.session) { session = value.session; established = false; visible = new Set(); syncEnabled = false; scope = undefined; lockedSymbol = undefined; }
        parent.postMessage({ v: 1, type: 'ready', epoch, session }, origin);
        return;
      }
      if (!session || value.session !== session) return;
      if (value.type === 'initialize' && !established && value.epoch === epoch && isMarket(value.market)
        && (keys === 5 || (keys === 6 && value.lockSymbol === true))) {
        established = true;
        lockedSymbol = value.lockSymbol === true ? value.market.symbol : undefined;
        callbacks.market(value.market, value.lockSymbol === true);
      } else if (value.type === 'set-markers' && established && keys === 4 && Array.isArray(value.markers)
        && value.markers.length <= 10_000 && value.markers.every(isMarker)) {
        const keys = new Set(value.markers.map((entry) => entry.marker));
        if (keys.size !== value.markers.length) return;
        visible = keys;
        callbacks.markers(value.markers.map(({ marker, timestamp, price, role }) => ({ marker, timestamp, price, role })));
      }
    });
    return {
      select(marker) {
        if (established && visible.has(marker)) parent.postMessage({ v: 1, type: 'marker-selected', session, marker }, origin);
      },
      syncing: () => syncEnabled,
      openScope(symbol) {
        if (!syncEnabled || (lockedSymbol && symbol !== lockedSymbol) || typeof symbol !== 'string' ||
          (!/^[A-Z0-9]{1,24}USDT$/.test(symbol) && !window.WaveKBReferenceMarkets?.items.some(({ key }) => key === symbol))) return;
        scope = { symbol, context: crypto.randomUUID() };
        post({ type: 'sync-market', ...scope });
      },
      isCurrent: (binding) => syncEnabled && binding === scope,
      restored(binding, incomplete) {
        if (syncEnabled && binding === scope) post({ type: 'sync-restored', ...scope, incomplete: !!incomplete });
      },
      publish(document) {
        if (syncEnabled && scope) post(document ? { type: 'sync-edit', ...scope, document } : { type: 'sync-invalid', ...scope });
      },
    };
  }
  window.WaveKBTradeBridge = { start };
})();
