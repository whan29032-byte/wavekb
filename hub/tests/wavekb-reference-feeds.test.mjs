import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const adapter = new URL('../wavekb-reference-feeds.js', import.meta.url);
const existing = ['../web/feeds_web.js', '../wavekb-periods.js'].map((path) => readFileSync(new URL(path, import.meta.url), 'utf8'));
const sunday = Date.UTC(2026, 10, 29, 14, 41, 50);
const friday = Date.UTC(2026, 10, 27, 20, 54) / 1000;
const current = Date.UTC(2026, 10, 29, 14, 41) / 1000;
const spot = { source: 'binance_spot', ticker: 'BTCUSDT' };
const euro = { source: 'deriv', ticker: 'frxEURUSD' };
const synthetic = { source: 'deriv', ticker: 'R_100' };
const plain = (value) => JSON.parse(JSON.stringify(value));
const processed = () => new Promise(setImmediate);
const row = (time, close, volume = 0) => ({ time, open: 100, high: 110, low: 90, close, volume });
const candle = (epoch, close) => ({ epoch, open: 100, high: 110, low: 90, close });

function setup() {
  let now = sunday, seq = 0;
  const timers = new Map(), sockets = [], reads = [];
  class Clock extends Date { static now() { return now; } }
  class Wire {
    constructor(url) { this.url = url; this.sent = []; sockets.push(this); }
    open() { this.onopen?.(); }
    close() { this.closed = true; this.onclose?.({ code: 1006 }); }
    send(data) { this.sent.push(JSON.parse(data)); }
    tick(payload) { this.onmessage?.({ data: JSON.stringify(payload) }); }
    reply(payload) { const q = this.sent.at(-1); this.tick({ req_id: q.req_id, echo_req: q, ...payload }); }
  }
  function timer(fn, ms, every = 0) { timers.set(++seq, { fn, at: now + ms, every }); return seq; }
  const window = { WebSocket: Wire };
  const context = vm.createContext({
    window, Date: Clock, setTimeout: timer, setInterval: (fn, ms) => timer(fn, ms, ms),
    clearTimeout: (id) => timers.delete(id), clearInterval: (id) => timers.delete(id),
    fetch: (url) => new Promise((resolve) => reads.push({ url: new URL(url),
      reply: (body) => resolve({ ok: true, json: async () => body }) })),
  });
  for (const script of existing) vm.runInContext(script, context);
  if (existsSync(adapter)) vm.runInContext(readFileSync(adapter, 'utf8'), context);
  assert.ok(window.WaveKBReferenceFeeds, 'WaveKB exposes a read-only reference feed adapter');
  const seen = [], statuses = [];
  return {
    feeds: window.WaveKBReferenceFeeds, sockets, reads, seen, statuses,
    live(series) {
      return series.live((bar, event) => seen.push({ bar: plain(bar), event }),
        (status) => statuses.push(status));
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        const [id, value] = next;
        now = value.at;
        if (value.every) value.at += value.every; else timers.delete(id);
        value.fn();
      }
      now = end;
    },
  };
}

test('exposes only the verified public markets and their supported periods', () => {
  const f = setup();
  for (const source of ['binance_spot', 'bybit', 'okx', 'coinbase', 'kraken', 'deriv']) {
    for (const id of ['1m', '5m', '15m', '30m', '1h', '4h', '1d']) assert.equal(f.feeds.supports(source, id), true);
    for (const id of ['3m', '2h']) assert.equal(f.feeds.supports(source, id), source === 'deriv');
    for (const id of ['1w', '1M', '45m', '12M']) assert.equal(f.feeds.supports(source, id), false);
  }
  assert.equal(f.feeds.supports('binance', '1m'), false);
  assert.throws(() => f.feeds.series(spot, '12M'));
  assert.equal(f.sockets.length + f.reads.length, 0);
});

test('spot never reinterprets a ticker as a futures alias or a different quote currency', () => {
  const f = setup();
  for (const ticker of ['XAUUSD', 'BTCUSD', 'BINF_BTCUSDT', 'BTCUSDT&limit=1500']) {
    assert.throws(() => f.feeds.series({ ...spot, ticker }, '1m'));
  }
  assert.equal(f.sockets.length + f.reads.length, 0);
});

test('normalizes provider history, drops invalid OHLC, and honors the requested end', async () => {
  const f = setup(), end = (friday + 15) * 1000;
  const pending = f.feeds.series(spot, '1m').history(2, end);
  assert.equal(f.reads[0].url.hostname, 'data-api.binance.vision');
  assert.equal(f.reads[0].url.searchParams.get('endTime'), String(end));
  assert.equal(f.reads[0].url.searchParams.get('symbol'), 'BTCUSDT');
  const raw = (time, close, high = '110') => [time * 1000, '100', high, '90', close, '2.4',
    (time + 60) * 1000 - 1, '210', 3, '1.2', '108', '0'];
  f.reads[0].reply([raw(friday + 60, '105'), raw(friday, '106'), raw(friday - 180, '104'),
    raw(friday - 120, 'NaN'), raw(friday - 60, '108', '90'), raw(friday, '107')]);
  assert.deepEqual(plain(await pending), [row(friday - 180, 104, 2.4), row(friday, 107, 2.4)]);
});

test('an empty Sunday Deriv latest response looks back for real Friday candles', async () => {
  const f = setup(), result = f.feeds.series(euro, '3m').history(2);
  const wire = f.sockets[0];
  wire.open();
  const first = wire.sent[0];
  assert.equal(new URL(wire.url).pathname, '/trading/v1/options/ws/public');
  assert.equal(first.ticks_history, 'frxEURUSD');
  assert.equal(first.style, 'candles');
  assert.equal(first.granularity, 180);
  assert.equal(first.end, 'latest');
  assert.equal(first.adjust_start_time, 1);
  wire.reply({ msg_type: 'candles', candles: [] });
  const retry = wire.sent.at(-1);
  assert.notEqual(retry.req_id, first.req_id);
  assert.equal(retry.adjust_start_time, 1);
  assert.equal(Number(retry.end), Math.floor(sunday / 1000));
  assert.ok(retry.start <= friday - 180);
  wire.reply({ msg_type: 'candles', candles: [
    { ...candle(friday, '106'), volume: '5' }, candle(friday - 180, '104'),
    candle(current + 180, '105'), { ...candle(friday - 360, '109'), low: '' },
  ] });
  assert.deepEqual(plain(await result), [row(friday - 180, 104), row(friday, 106)]);
  assert.ok(wire.closed, 'the history socket is closed after the response');
});

test('empty Deriv history terminates without creating weekend candles', async () => {
  const f = setup(), result = f.feeds.series(euro, '1m').history(2);
  const wire = f.sockets[0];
  wire.open();
  for (let attempts = 0; attempts < 8 && !wire.closed; attempts++) {
    wire.reply({ msg_type: 'candles', candles: [] });
  }
  assert.ok(wire.closed, 'the lookback does not run indefinitely');
  assert.deepEqual(plain(await result), []);
});

test('Deriv checks an earlier date if both Sunday latest and its explicit window come back empty', async () => {
  const f = setup(), result = f.feeds.series(euro, '1m').history(1);
  const wire = f.sockets[0];
  wire.open();
  let reachedFriday = false;
  for (let attempts = 0; attempts < 6 && !wire.closed; attempts++) {
    const request = wire.sent.at(-1);
    const utcDay = new Date(Number(request.end) * 1000).getUTCDay();
    if (utcDay === 5 && request.start <= friday && Number(request.end) >= friday) {
      reachedFriday = true;
      wire.reply({ msg_type: 'candles', candles: [candle(friday, 105)] });
    } else wire.reply({ msg_type: 'candles', candles: [] });
  }
  assert.equal(reachedFriday, true, 'retrying must reach a weekday rather than using only the closed-market cutoff');
  assert.deepEqual(plain(await result), [row(friday, 105)]);
});

test('Deriv retains validated history if an older page is unavailable', async () => {
  const f = setup(), result = f.feeds.series(euro, '1m').history(3);
  const wire = f.sockets[0];
  wire.open();
  wire.reply({ msg_type: 'candles', candles: [candle(friday - 60, 103), candle(friday, 105)] });
  assert.equal(Number(wire.sent.at(-1).end), friday - 61, 'the second page cannot overlap the first');
  wire.reply({ msg_type: 'ticks_history', error: { code: 'RateLimit', message: 'You have reached the concurrent request limit.' } });
  assert.deepEqual(plain(await result), [row(friday - 60, 103), row(friday, 105)]);
});

test('Deriv reports an explicitly closed market and cancels its retry on stop', () => {
  const f = setup(), stop = f.live(f.feeds.series(euro, '1m'));
  const wire = f.sockets[0];
  wire.open();
  assert.equal(wire.sent[0].subscribe, 1);
  wire.reply({ msg_type: 'ticks_history', error: { code: 'MarketIsClosed',
    message: 'This market is presently closed. Market will open at 2026-11-30 00:00:00.' } });
  assert.equal(f.statuses.at(-1), 'market-closed');
  assert.deepEqual(f.seen, []);
  assert.ok(wire.closed);
  stop();
  f.advance(10 * 60_000);
  assert.deepEqual(f.statuses, ['reference', 'market-closed']);
  assert.equal(f.sockets.length, 1);
});

test('Deriv updates only from fresh ordered quotes and drops late frames after stop', () => {
  const f = setup(), stop = f.live(f.feeds.series(synthetic, '1m'));
  const wire = f.sockets[0];
  wire.open();
  wire.reply({ msg_type: 'candles', subscription: { id: 'one' }, candles: [candle(friday, '103')] });
  assert.equal(f.statuses.at(-1), 'reference');
  assert.deepEqual(f.seen, [{ bar: row(friday, 103), event: undefined }]);
  const update = (time, epoch, close, symbol = 'R_100') => {
    wire.reply({ msg_type: 'ohlc', subscription: { id: 'one' }, ohlc: {
      open_time: time, epoch, open: '100', high: '110', low: '90', close,
      symbol, granularity: 60, id: 'one', pip_size: 2,
    } });
  };
  update(friday, friday + 2, '107');
  update(current, current + 42, '106', 'frxEURUSD');
  assert.equal(f.statuses.at(-1), 'reference');
  update(current, current + 48, '102');
  update(current, current + 47, '107');
  update(current, current + 48, '109');
  assert.deepEqual(f.seen.at(-1), { bar: row(current, 102), event: (current + 48) * 1000 });
  assert.equal(f.seen.length, 2);
  assert.equal(f.statuses.at(-1), 'live');
  f.advance(60_000);
  assert.equal(f.statuses.at(-1), 'reference');
  stop();
  update(current + 60, current + 105, '109');
  assert.ok(wire.closed);
  assert.equal(f.seen.length, 2);
  assert.equal(f.statuses.at(-1), 'reference');
});

test('a Binance Spot socket opening does not make stale or out-of-order prices live', () => {
  const f = setup(), stop = f.live(f.feeds.series(spot, '1m'));
  const wire = f.sockets[0];
  wire.open();
  assert.equal(new URL(wire.url).hostname, 'data-stream.binance.vision');
  const tick = (time, epoch, close) => wire.tick({ e: 'kline', E: epoch * 1000, s: 'BTCUSDT', k: {
    t: time * 1000, T: (time + 60) * 1000 - 1, s: 'BTCUSDT', i: '1m', o: '100', h: '110',
    l: '90', c: close, v: '21', x: false,
  } });
  tick(friday, friday + 45, '104');
  assert.ok(!f.statuses.includes('live'));
  tick(current, current + 49, '107');
  tick(current, current + 48, '106');
  assert.equal(f.statuses.at(-1), 'live');
  assert.deepEqual(f.seen, [{ bar: row(current, 107, 21), event: (current + 49) * 1000 }]);
  stop();
  tick(current, current + 50, '108');
  assert.equal(f.seen.length, 1);
});

test('polled snapshots update the chart without claiming live quotes or applying a stopped read', async () => {
  const f = setup(), stop = f.live(f.feeds.series({ source: 'okx', ticker: 'OKX_BTC-USDT' }, '1m'));
  const item = (time, close) => [String(time * 1000), '100', '110', '90', close, '25', '26', '27', '0'];
  const data = (close) => ({ code: '0', msg: '', data: [item(current, close), item(current - 60, '103')] });
  assert.equal(f.reads[0].url.hostname, 'www.okx.com');
  f.reads[0].reply(data('105'));
  await processed();
  assert.equal(f.statuses.at(-1), 'reference');
  assert.deepEqual(f.seen, [{ bar: row(current, 105, 25), event: undefined }]);
  f.advance(3100);
  await processed();
  assert.equal(f.reads.length, 2, 'the next poll is in flight');
  stop();
  f.reads[1].reply(data('109'));
  await processed();
  assert.equal(f.seen.length, 1);
  assert.ok(!f.statuses.includes('live'));
});
