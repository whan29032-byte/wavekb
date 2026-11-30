/* Biquote DXY broker reference (not the official ICE index). Docs: https://biquote.io/docs/ */
(() => {
  'use strict';
  const api = 'https://biquote.io/api/';
  const limits = new Map([['1m', 300], ['5m', 288], ['15m', 192], ['30m', 192], ['1h', 168], ['4h', 180], ['1d', 500]]);

  function utcMs(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) return NaN;
    const ms = Date.parse(value);
    return ms > 0 && new Date(ms).toISOString().slice(0, 19) === value.slice(0, 19) ? ms : NaN;
  }

  function requestWindow() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    return { controller, finish: () => clearTimeout(timer) };
  }

  async function get(path, signal) {
    const response = await fetch(api + path, {
      signal, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
    });
    if (!response.ok) {
      const error = new Error(`DXY request failed (${response.status})`);
      const seconds = Number(response.headers?.get('Retry-After'));
      // Retry-After may not be visible to a cross-origin reader. A 429 still
      // gets the provider's documented one-minute reset interval.
      error.retryAfter = Math.max(response.status === 429 ? 60_000 : 0, Number.isFinite(seconds) ? seconds * 1000 : 0);
      throw error;
    }
    return response.json();
  }

  async function readBars(interval, limit, toMs, signal) {
    const query = new URLSearchParams({ interval, limit: String(limit) });
    if (toMs !== undefined) query.set('to', new Date(toMs).toISOString());
    const data = await get(`DXY/ohlc?${query}`, signal);
    if (data?.symbol !== 'DXY' || data.interval !== interval || !Array.isArray(data.bars)) throw new Error('Invalid DXY candle response');
    const rows = new Map();
    for (const entry of data.bars) {
      if (!entry) continue;
      const ms = utcMs(entry.openTime), time = ms / 1000;
      const { open, high, low, close } = entry;
      if (!Number.isSafeInteger(time) || (toMs !== undefined && ms > toMs) || rows.has(time)) continue;
      if (![open, high, low, close].every((price) => Number.isFinite(price) && price > 0)
        || high < Math.max(open, close) || low > Math.min(open, close)) continue;
      // The provider places the forming candle first and does not report exchange volume.
      rows.set(time, { time, open, high, low, close, volume: 0 });
    }
    return [...rows.values()].sort((a, b) => a.time - b.time).slice(-limit);
  }

  function series(market, interval) {
    if (market?.symbol !== 'DXY' || !limits.has(interval)) throw new Error('Unsupported DXY series');
    const span = parseInt(interval, 10) * { m: 60, h: 3600, d: 86400 }[interval.at(-1)];
    let latestTime = 0;
    return {
      async history(limit = 100, toMs) {
        if (!Number.isFinite(limit) || limit < 1) return [];
        if (toMs !== undefined && (!Number.isSafeInteger(toMs) || toMs < 0 || toMs > 8.64e15)) throw new RangeError('Invalid DXY history cutoff');
        const { controller, finish } = requestWindow();
        try {
          const bars = await readBars(interval, Math.min(limits.get(interval), Math.floor(limit)), toMs, controller.signal);
          latestTime = Math.max(latestTime, bars.at(-1)?.time ?? 0);
          return bars;
        } finally { finish(); }
      },
      // An active chart refreshes observed provider OHLC, never synthesizing an
      // OHLC from the displayed quote or replacing a missing bar with a flat one.
      live(onBar, onStatus) {
        let stopped = false, failures = 0, state, timer, inFlight;
        function report(next) {
          if (stopped || next === state) return;
          state = next;
          onStatus?.(next);
        }
        function schedule(delay) {
          if (stopped) return;
          if (delay > 2_147_483_647) report('unavailable');
          else timer = setTimeout(refresh, delay);
        }
        async function refresh() {
          if (stopped) return;
          const request = requestWindow();
          inFlight = request;
          const { controller } = request;
          let bars, quote, quoteMs;
          try {
            let batch;
            [bars, batch] = await Promise.all([
              readBars(interval, 12, undefined, controller.signal),
              get('latest?symbols=DXY', controller.signal),
            ]);
            quote = batch?.DXY;
            quoteMs = utcMs(quote?.lastQuoteAt ?? quote?.timestamp);
            if (!bars.length || quote?.symbol !== 'DXY' || !Number.isFinite(quoteMs)) throw new Error('Missing DXY update');
          } catch (error) {
            controller.abort();
            if (!stopped && ++failures < 3) {
              report('reconnecting');
              schedule(Math.max(error?.retryAfter ?? 0, 15_000 * 2 ** (failures - 1)));
            } else report('unavailable');
            return;
          } finally {
            request.finish();
            inFlight = undefined;
          }
          if (stopped) return;
          failures = 0;
          const closed = quote.marketState === 'closed', newest = bars.at(-1);
          const event = quoteMs >= newest.time * 1000 && quoteMs < (newest.time + span) * 1000 ? quoteMs : undefined;
          report(closed ? 'market-closed' : 'reference');
          for (const row of latestTime ? bars.filter(({ time }) => time >= latestTime) : [newest]) {
            if (stopped) return;
            latestTime = row.time;
            onBar(row, row === newest ? event : undefined);
          }
          schedule(closed ? 300_000 : 30_000);
        }
        report('connecting');
        void refresh();
        return () => {
          stopped = true;
          clearTimeout(timer);
          inFlight?.finish();
          inFlight?.controller.abort();
        };
      },
    };
  }

  window.WaveKBDxyFeed = { supports: (intervalId) => limits.has(intervalId), series };
})();
