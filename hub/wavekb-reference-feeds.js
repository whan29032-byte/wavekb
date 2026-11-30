// Read-only public quotes. A reference snapshot is not proof that its market is open.
(() => {
  'use strict';
  const periods = new Set(['1m', '5m', '15m', '30m', '1h', '4h', '1d']);
  const tickers = {
    binance_spot: /^(?!.*USD$)[A-Z0-9]{2,32}$/, // TXWebFeeds treats *USD as legacy aliases
    bybit: /^BYBIT_(?:[SI]_)?[A-Z0-9]{2,32}$/,
    okx: /^OKX_[A-Z0-9]{1,20}-[A-Z0-9]{1,20}$/,
    coinbase: /^CB_[A-Z0-9]{1,20}-[A-Z0-9]{1,20}$/,
    kraken: /^KRK_[A-Z0-9]{2,32}$/,
    deriv: /^\w{2,30}$/,
  };
  const polling = new Set(['okx', 'coinbase', 'kraken']);
  const DERIV_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
  const CLOSED_RETRY_MS = 5 * 60_000;
  const QUOTE_AGE_MS = 30_000;
  const SILENCE_MS = 45_000;
  const DAY = 86_400;
  const DERIV_LOOKBACK = 7 * DAY;

  function supports(source, periodId) {
    return Object.hasOwn(tickers, source) && Boolean(window.WaveKBPeriods?.get(periodId)?.source) &&
      (periods.has(periodId) || (source === 'deriv' && (periodId === '3m' || periodId === '2h')));
  }

  const numeric = (value) => typeof value === 'number' ? value :
    typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) ? Number(value) : NaN;
  function normalize(row, toSeconds, derivTime) {
    if (!row || typeof row !== 'object') return null;
    const [time, open, high, low, close, volume] =
      [derivTime ? row[derivTime] : row.time, row.open, row.high, row.low, row.close, derivTime ? 0 : row.volume].map(numeric);
    if (!Number.isSafeInteger(time) || time <= 0 || time > toSeconds ||
        ![open, high, low, close, volume].every(Number.isFinite) ||
        low <= 0 || high < Math.max(open, close) || low > Math.min(open, close) || volume < 0) return null;
    return { time, open, high, low, close, volume };
  }
  function bars(raw, limit, toSeconds, derivTime) {
    const seen = new Map();
    for (const row of Array.isArray(raw) ? raw : []) {
      const valid = normalize(row, toSeconds, derivTime);
      if (valid) seen.set(valid.time, valid);
    }
    return [...seen.values()].sort((a, b) => a.time - b.time).slice(-limit);
  }
  const equal = (a, b) => b && a.time === b.time && a.open === b.open && a.high === b.high &&
    a.low === b.low && a.close === b.close && a.volume === b.volume;

  const candleRequest = (ticker, granularity, count, end) =>
    ({ ticks_history: ticker, style: 'candles', granularity, count, end, adjust_start_time: 1 });
  function unpack(event) { try { return JSON.parse(event.data); } catch (_) { return null; } }
  function closeWire(wire) {
    if (!wire) return;
    wire.onopen = wire.onmessage = wire.onerror = wire.onclose = null;
    try { wire.close(); } catch (_) {}
  }

  function derivHistory(ticker, span, limit, toSeconds, latest) {
    return new Promise((resolve, reject) => {
      const wire = new window.WebSocket(DERIV_URL);
      const collected = [];
      let id = 0, end = toSeconds, wide = false;
      const unavailable = () => finish(new Error('Deriv: history unavailable'));
      const deadline = setTimeout(unavailable, 18_000);
      function finish(error) {
        clearTimeout(deadline);
        closeWire(wire);
        if (error && !collected.length) reject(error); else resolve(collected);
      }
      function ask() {
        const count = Math.min(1000, limit - collected.length);
        if (end <= 0 || count <= 0 || id >= 5) { finish(); return; }
        const request = candleRequest(ticker, span, count, latest && id === 0 ? 'latest' : String(end));
        // Some closed-market windows return an empty reply even with adjustment enabled.
        // An explicit window spanning at least a week lets Deriv find the preceding session.
        if (wide) request.start = Math.max(1, end - Math.max(DERIV_LOOKBACK, span * count));
        try { wire.send(JSON.stringify({ ...request, req_id: ++id })); } catch (_) { unavailable(); }
      }
      wire.onopen = ask;
      wire.onerror = wire.onclose = unavailable;
      wire.onmessage = (incoming) => {
        const message = unpack(incoming);
        if (!id || message?.req_id !== id) return;
        if (message.error && message.error.code !== 'MarketIsClosed') { unavailable(); return; }
        if (message.msg_type !== 'candles' && !message.error) return;
        const rows = bars(message.candles, limit - collected.length, end, 'epoch');
        if (!rows.length) {
          if (!wide) wide = true;
          else if (collected.length) { finish(); return; }
          // With no usable data yet, try prior UTC day ends under the same request cap.
          else end = Math.floor(end / DAY) * DAY - 1;
        } else {
          collected.unshift(...rows);
          end = Math.floor(rows[0].time / span) * span - 1;
          wide = false;
        }
        ask();
      };
    });
  }

  // Keep the socket scoped to the selected series. Use both the candle and its actual
  // last-quote time on pushed frames; the subscription's first response is just a snapshot.
  function derivLive(ticker, span, receive, transportStatus) {
    let current, retry, deadline, heartbeat, stopped = false, failures = 0;
    function detach() {
      clearTimeout(deadline);
      clearInterval(heartbeat);
      heartbeat = undefined;
      const wire = current;
      current = undefined;
      closeWire(wire);
    }
    function reconnect(status, delay) {
      detach();
      if (stopped) return;
      transportStatus(status);
      if (!stopped && delay != null) retry = setTimeout(connect, delay);
    }
    function failed() {
      const delay = Math.min(30_000, 1000 * 2 ** failures++);
      reconnect(failures >= 3 ? 'unavailable' : 'reconnecting', delay);
    }
    function connect() {
      if (stopped) return;
      let wire;
      try { current = wire = new window.WebSocket(DERIV_URL); } catch (_) { failed(); return; }
      const active = () => !stopped && current === wire;
      let heard = Date.now();
      deadline = setTimeout(() => { if (active()) failed(); }, 12_000);
      function ready() {
        if (heartbeat !== undefined) return;
        clearTimeout(deadline);
        failures = 0;
        heartbeat = setInterval(() => {
          if (!active()) return;
          if (Date.now() - heard >= 65_000) { failed(); return; }
          try { wire.send(JSON.stringify({ ping: 1 })); } catch (_) { failed(); }
        }, 30_000);
      }
      wire.onopen = () => {
        if (!active()) return;
        const request = candleRequest(ticker, span, 1, 'latest');
        try { wire.send(JSON.stringify({ ...request, subscribe: 1, req_id: 1 })); } catch (_) { failed(); }
      };
      wire.onclose = wire.onerror = () => { if (active()) failed(); };
      wire.onmessage = (incoming) => {
        if (!active()) return;
        const message = unpack(incoming);
        if (message?.msg_type === 'ping') { heard = Date.now(); return; }
        if (message?.req_id !== 1) return;
        heard = Date.now();
        if (message.error) {
          if (message.error.code === 'MarketIsClosed') { failures = 0; reconnect('market-closed', CLOSED_RETRY_MS); }
          else if (message.error.code === 'RateLimit') failed();
          else reconnect('unavailable');
          return;
        }
        const now = Math.floor(heard / 1000);
        if (message.msg_type === 'candles' && Array.isArray(message.candles)) {
          if (heartbeat === undefined) { ready(); transportStatus('reference'); }
          const bar = bars(message.candles, 1, now, 'epoch')[0];
          if (bar) receive(bar);
        } else if (message.msg_type === 'ohlc') {
          const value = message.ohlc;
          if (value?.symbol !== ticker || numeric(value.granularity) !== span) return;
          const time = numeric(value.epoch), bar = normalize(value, now, 'open_time');
          if (!bar || !Number.isSafeInteger(time) || time < bar.time || time >= bar.time + span) return;
          ready();
          receive(bar, time * 1000);
        }
      };
    }
    connect();
    return () => { stopped = true; clearTimeout(retry); detach(); };
  }

  function series(market, periodId) {
    const { source, ticker } = market || {};
    if (!supports(source, periodId)) throw new Error('Reference feed: unsupported source or period');
    if (typeof ticker !== 'string' || !tickers[source].test(ticker)) throw new Error('Reference feed: invalid ticker');
    const tf = window.WaveKBPeriods.get(periodId).source;
    const deriv = source === 'deriv', poll = polling.has(source);
    const { feeds, SEC } = window.TXWebFeeds;
    const feed = feeds[source === 'binance_spot' ? 'binance' : source];
    let snapshot, snapshotEnd = 0;
    return {
      async history(limit = 600, toMs) {
        const want = Math.min(1500, Math.floor(limit)), end = Math.min(toMs ?? Date.now(), Date.now());
        if (!(want > 0) || !Number.isFinite(end) || end < 1000) return [];
        const toSeconds = Math.floor(end / 1000);
        const raw = deriv ? await derivHistory(ticker, SEC[tf], want, toSeconds, toMs == null) :
          await feed.history(ticker, tf, want, toMs == null ? undefined : end);
        const rows = bars(raw, want, toSeconds);
        if (end >= snapshotEnd && rows.length) { snapshot = rows.at(-1); snapshotEnd = end; }
        return rows;
      },
      live(onBar, onStatus) {
        let stopped = false, last = snapshot, lastEvent = 0, status, idle;
        function report(next) {
          if (stopped || next === status) return;
          status = next;
          onStatus?.(next);
        }
        function transition(next, idleStatus) {
          clearTimeout(idle);
          report(next);
          if (!stopped && idleStatus) idle = setTimeout(() => report(idleStatus), SILENCE_MS);
        }
        function receive(raw, event) {
          if (stopped) return;
          const now = Date.now(), bar = normalize(raw, Math.floor(now / 1000));
          if (!bar || bar.time < (last?.time || 0)) return;
          const changed = !equal(bar, last);
          if (event !== undefined) {
            if (!Number.isSafeInteger(event) || event < bar.time * 1000 || event <= lastEvent ||
                event < now - QUOTE_AGE_MS || event > now + 5000) return;
            lastEvent = event;
            // A crypto feed may push an unchanged copy of the last candle; that alone
            // is not a new quote. A Deriv OHLC update has an actual new tick timestamp.
            if (changed || deriv) transition('live', 'reference');
            else if (status !== 'live') transition('reference');
          } else {
            if (lastEvent && bar.time === last?.time) return; // an untimed snapshot can't replace a known quote
            transition('reference', poll ? 'unavailable' : undefined);
          }
          if (changed && !stopped) { last = bar; onBar(bar, event); }
        }
        transition('reference', deriv ? undefined : 'unavailable');
        let stop;
        try {
          stop = deriv ? derivLive(ticker, SEC[tf], receive, transition) :
            feed.live(ticker, tf, (row, event) => {
              if (poll || event != null) receive(row, poll ? undefined : event);
            }, (message) => transition(String(message).includes('reconnecting') ? 'reconnecting' : 'unavailable'));
        } catch (_) { transition('unavailable'); }
        return () => {
          if (stopped) return;
          stopped = true;
          clearTimeout(idle);
          stop?.();
        };
      },
    };
  }

  window.WaveKBReferenceFeeds = { supports, series };
})();
