import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = new URL('../wavekb-dxy-feed.js', import.meta.url);
const market = { symbol: 'DXY' };
const bar = (openTime, overrides = {}) => ({
  openTime, open: 104.03, high: 104.09, low: 103.97, close: 104.04,
  volume: 23, tickVolume: 808, isOpen: false, ...overrides,
});
const payload = (interval, bars) => ({ symbol: 'DXY', interval, bars });
const response = (body) => ({ ok: true, status: 200, json: async () => body });

function load(fetch, timers = { setTimeout, clearTimeout }) {
  const window = {};
  vm.runInNewContext(readFileSync(source, 'utf8'), {
    window, fetch, AbortController, URLSearchParams, ...timers,
  }, { filename: 'wavekb-dxy-feed.js' });
  assert.ok(window.WaveKBDxyFeed, 'the browser script registers a DXY adapter');
  return window.WaveKBDxyFeed;
}

test('limits DXY to the provider’s supported periods and refuses unrelated markets', () => {
  const adapter = load(() => assert.fail('selecting a series does not make a request'));
  for (const period of ['1m', '5m', '15m', '30m', '1h', '4h', '1d']) assert.equal(adapter.supports(period), true);
  for (const period of ['3m', '1w', '1M', 'constructor']) assert.equal(adapter.supports(period), false);
  assert.throws(() => adapter.series({ symbol: 'BTCUSDT' }, '1h'));
  assert.throws(() => adapter.series(market, '1w'));
});

test('uses only fixed, credential-free history requests with the provider’s rolling-window cap', async () => {
  const adapter = load(async (url, options) => {
    const request = new URL(url);
    assert.equal(request.origin, 'https://biquote.io');
    assert.equal(request.pathname, '/api/DXY/ohlc');
    assert.equal(request.searchParams.get('interval'), '1h');
    assert.equal(request.searchParams.get('limit'), '168');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.referrerPolicy, 'no-referrer');
    return response(payload('1h', []));
  });
  const history = await adapter.series({ ...market, endpoint: 'https://example.invalid' }, '1h').history(900);
  assert.equal(history.length, 0);
});

test('keeps returned OHLC values, sorting and deduplicating while discarding invalid candles', async () => {
  const adapter = load(async () => response(payload('1h', [
    bar('2026-11-27T21:00:00Z', { isOpen: true, close: 104.08 }),
    bar('2026-11-27T19:00:00Z'),
    bar('2026-11-27T21:00:00Z', { close: 104.02 }),
    bar('2026-11-27T20:00:00Z', { high: 100.5 }),
    bar('2026-11-27T18:00:00Z', { open: '104.00' }),
    bar('2026-11-31T17:00:00Z'),
    bar('2026-11-27T17:00:00Z', { low: 0 }), null,
  ])));
  assert.deepEqual(structuredClone(await adapter.series(market, '1h').history(20)), [
    { time: 1795806000, open: 104.03, high: 104.09, low: 103.97, close: 104.04, volume: 0 },
    { time: 1795813200, open: 104.03, high: 104.09, low: 103.97, close: 104.08, volume: 0 },
  ]);
});

test('passes the exact UTC history cutoff and returns no provider bars beyond it', async () => {
  const adapter = load(async (url) => {
    assert.equal(new URL(url).searchParams.get('to'), '2026-11-26T23:59:59.999Z');
    return response(payload('1d', [bar('2026-11-27T00:00:00Z'), bar('2026-11-26T00:00:00Z'), bar('2026-11-25T00:00:00Z')]));
  });
  const rows = await adapter.series(market, '1d').history(1, Date.UTC(2026, 10, 26, 23, 59, 59, 999));
  assert.deepEqual(Array.from(rows, ({ time }) => time), [1795651200]);
});

test('rejects data reported for a different market or interval', async () => {
  for (const invalid of [{ symbol: 'USDX', interval: '1h', bars: [] }, payload('1d', []), { symbol: 'DXY', interval: '1h' }]) {
    const adapter = load(async () => response(invalid));
    await assert.rejects(adapter.series(market, '1h').history(100));
  }
});

function clock() {
  const queue = new Map();
  let id = 0;
  const next = () => [...queue].sort((a, b) => a[1].delay - b[1].delay)[0];
  return {
    setTimeout(run, delay) { queue.set(++id, { run, delay }); return id; },
    clearTimeout(timer) { queue.delete(timer); },
    nextDelay: () => next()?.[1].delay,
    runNext() {
      const item = next();
      assert.ok(item, 'a request timeout or next refresh exists');
      queue.delete(item[0]);
      item[1].run();
    },
  };
}

function quote(time, marketState = 'open') {
  const stale = marketState !== 'open';
  return { DXY: { symbol: 'DXY', description: 'US Dollar Index', exchange: 'INDEX', source: 'MetaTrader 5 (Broker 1)',
    bid: 104.09, ask: 104.11, mid: 104.1, spread: 0.02, last: 0, volume: 0,
    high: 104.12, low: 103.96, direction: 'FLAT', dayDiffPercent: 0.2476, time: '2026.11.27 21:58:49',
    timestamp: time, lastQuoteAt: time, marketState, stale, quoteAgeSeconds: stale ? 146641 : 0 } };
}

const flush = () => new Promise(setImmediate);

test('publishes an indicative candle and applies its actual quote timestamp', async () => {
  const timers = clock(), changes = [], states = [];
  const stamp = '2026-11-27T21:58:49Z';
  const adapter = load(async (url, options) => {
    const read = new URL(url);
    assert.equal(read.origin, 'https://biquote.io');
    assert.equal(options.credentials, 'omit');
    if (read.pathname === '/api/latest') {
      assert.deepEqual(read.searchParams.getAll('symbols'), ['DXY']);
      return response(quote(stamp));
    }
    assert.equal(read.pathname, '/api/DXY/ohlc');
    return response(payload('5m', [bar('2026-11-27T21:55:00Z', { isOpen: true })]));
  }, timers);
  const stop = adapter.series(market, '5m').live(({ close }, eventMs) => changes.push([close, eventMs]), (state) => states.push(state));
  try {
    await flush();
    assert.deepEqual(changes, [[104.04, Date.parse(stamp)]]);
    assert.deepEqual(states, ['connecting', 'reference']);
    assert.ok(timers.nextDelay() >= 30_000);
  } finally { stop(); }
});

test('marks the broker session closed even if the provider left its final candle open', async () => {
  const timers = clock(), states = [];
  const adapter = load(async (url) => response(new URL(url).pathname === '/api/latest'
    ? quote('2026-11-27T21:58:49Z', 'closed') : payload('5m', [bar('2026-11-27T21:55:00Z', { isOpen: true })])), timers);
  const stop = adapter.series(market, '5m').live(() => {}, (state) => states.push(state));
  try {
    await flush();
    assert.deepEqual(states, ['connecting', 'market-closed']);
    assert.ok(timers.nextDelay() >= 60_000, 'a closed session is polled less frequently');
  } finally { stop(); }
});

test('updates the previous candle and appends only provider candles, leaving real gaps intact', async () => {
  const timers = clock(), changes = [];
  let refreshed = false;
  const adapter = load(async (url) => {
    if (new URL(url).pathname === '/api/latest') return response(quote(refreshed ? '2026-11-27T21:10:05Z' : '2026-11-27T20:55:40Z'));
    return response(payload('5m', refreshed ? [
      bar('2026-11-27T21:10:00Z', { close: 104.07 }), bar('2026-11-27T21:00:00Z', { close: 104.06 }),
      bar('2026-11-27T20:55:00Z', { close: 104.05 }), bar('2026-11-27T20:50:00Z', { close: 104.08 }),
    ] : [bar('2026-11-27T20:55:00Z'), bar('2026-11-27T20:50:00Z')]));
  }, timers);
  const stop = adapter.series(market, '5m').live(({ time, close }) => changes.push([new Date(time * 1000).toISOString(), close]));
  try {
    await flush();
    refreshed = true;
    timers.runNext();
    await flush();
    assert.deepEqual(changes, [
      ['2026-11-27T20:55:00.000Z', 104.04], ['2026-11-27T20:55:00.000Z', 104.05],
      ['2026-11-27T21:00:00.000Z', 104.06], ['2026-11-27T21:10:00.000Z', 104.07],
    ]);
  } finally { stop(); }
});

test('stops retries after three failed refreshes and reports unavailable', async () => {
  const timers = clock(), states = [];
  let candleRequests = 0;
  const adapter = load(async (url) => {
    if (new URL(url).pathname === '/api/DXY/ohlc') candleRequests++;
    return { ok: false, status: 503 };
  }, timers);
  const stop = adapter.series(market, '5m').live(() => assert.fail('no bar on a failed refresh'), (state) => states.push(state));
  try {
    await flush();
    for (let n = 0; n < 2; n++) { timers.runNext(); await flush(); }
    assert.equal(candleRequests, 3);
    assert.deepEqual(states, ['connecting', 'reconnecting', 'unavailable']);
    assert.equal(timers.nextDelay(), undefined);
  } finally { stop(); }
});

test('waits for the API Retry-After before a rate-limited refresh can be retried', async () => {
  const timers = clock(), states = [];
  const adapter = load(async () => ({ ok: false, status: 429, headers: new Headers({ 'Retry-After': '120' }) }), timers);
  const stop = adapter.series(market, '5m').live(() => {}, (state) => states.push(state));
  try {
    await flush();
    assert.equal(states.at(-1), 'reconnecting');
    assert.ok(timers.nextDelay() >= 120_000);
  } finally { stop(); }
});

test('bounds a hung refresh and aborts all reads on unsubscribe without a late candle', async () => {
  const timers = clock(), reads = [], states = [];
  const adapter = load((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    reads.push(signal);
  }), timers);
  const stop = adapter.series(market, '5m').live(() => assert.fail('no candle after a hung or stopped refresh'), (state) => states.push(state));
  assert.equal(reads.length, 2);
  assert.ok(timers.nextDelay() < 30_000);
  timers.runNext();
  await flush();
  assert.ok(reads.every((signal) => signal.aborted));
  assert.equal(states.at(-1), 'reconnecting');
  timers.runNext();
  assert.equal(reads.length, 4);
  stop();
  await flush();
  assert.ok(reads.every((signal) => signal.aborted));
  assert.equal(timers.nextDelay(), undefined);
  assert.deepEqual(states, ['connecting', 'reconnecting']);
});
