/* WaveKB's isolated chart protocol. No login, note text, positions or account records cross this boundary. */
(() => {
  'use strict';
  const periods = new Set(['1m', '5m', '15m', '30m', '1h', '4h', '1d']);
  const roles = new Set(['open', 'add', 'reduce', 'close', 'reverse_open']);
  const nonce = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const markerId = /^m[1-9]\d{0,5}$/;
  const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
  function isMarket(value) {
    return record(value) && Object.keys(value).length === 4 && value.provider === 'binance' && value.product === 'usdt_perpetual'
      && typeof value.symbol === 'string' && /^[A-Z0-9]{2,24}USDT$/.test(value.symbol) && periods.has(value.timeframe);
  }
  function isMarker(value) {
    return record(value) && Object.keys(value).length === 4 && typeof value.marker === 'string' && markerId.test(value.marker)
      && typeof value.timestamp === 'string' && value.timestamp.length <= 32 && Number.isFinite(Date.parse(value.timestamp))
      && typeof value.price === 'string' && value.price.length <= 36 && /^\d+(\.\d+)?$/.test(value.price) && +value.price > 0 && roles.has(value.role);
  }
  function start(callbacks) {
    const origin = window.WaveKBParentOrigin;
    const parent = window.parent;
    if (!origin || parent === window) return { select() {} };
    const epoch = crypto.randomUUID();
    let session, established = false, visible = new Set();
    window.addEventListener('message', (event) => {
      if (event.source !== parent || event.origin !== origin) return;
      const value = event.data;
      if (!record(value) || value.v !== 1 || typeof value.session !== 'string' || !nonce.test(value.session)) return;
      const keys = Object.keys(value).length;
      if (value.type === 'probe' && keys === 3) {
        if (session && session !== value.session) callbacks.markers([]);
        if (session !== value.session) { session = value.session; established = false; visible = new Set(); }
        parent.postMessage({ v: 1, type: 'ready', epoch, session }, origin);
        return;
      }
      if (!session || value.session !== session) return;
      if (value.type === 'initialize' && !established && value.epoch === epoch && isMarket(value.market)
        && (keys === 5 || (keys === 6 && value.lockSymbol === true))) {
        established = true;
        callbacks.market(value.market, value.lockSymbol === true);
      } else if (value.type === 'set-markers' && established && keys === 4 && Array.isArray(value.markers)
        && value.markers.length <= 10_000 && value.markers.every(isMarker)) {
        const keys = new Set(value.markers.map((entry) => entry.marker));
        if (keys.size !== value.markers.length) return;
        visible = keys;
        callbacks.markers(value.markers.map(({ marker, timestamp, price, role }) => ({ marker, timestamp, price, role })));
      }
    });
    return { select(marker) {
      if (established && visible.has(marker)) parent.postMessage({ v: 1, type: 'marker-selected', session, marker }, origin);
    } };
  }
  window.WaveKBTradeBridge = { start };
})();
