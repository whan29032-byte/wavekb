import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script = readFileSync(new URL('../web/feeds_web.js', import.meta.url), 'utf8');
const start = 1_800_000_000_000;
const oneMinute = 60_000;
const contract = 'BINF_BTCUSDT';
function frame(t, close = 104, overrides = {}) {
  return { e: 'kline', E: t + 25_000, s: 'BTCUSDT', k: {
    t, T: t + oneMinute - 1, s: 'BTCUSDT', i: '1m', o: '100', h: '110', l: '90',
    c: String(close), v: '20', x: false, ...overrides,
  } };
}

function fixture() {
  const sockets = [], timers = new Map(), reads = [], emitted = [], statuses = [];
  let seq = 0;
  class Wire {
    constructor(url) { this.url = url; sockets.push(this); }
    open() { this.onopen?.(); }
    close() { this.onclose?.({ code: 1006 }); }
    tick(payload) { this.onmessage?.({ data: JSON.stringify(payload) }); }
  }
  const window = { WebSocket: Wire };
  function timer(fn, ms) { timers.set(++seq, { fn, ms }); return seq; }
  const context = vm.createContext({ window, setTimeout: timer, setInterval: timer,
    clearTimeout: (id) => timers.delete(id), clearInterval: (id) => timers.delete(id), Date,
    fetch: (url) => new Promise((resolve) => reads.push({ url, resolve })) });
  vm.runInContext(script, context);
  const stop = window.TXWebFeeds.feeds.binance.live(contract, 'M1', (candle) => emitted.push(candle), (state) => statuses.push(state));
  return { sockets, reads, emitted, statuses, stop, runNext() {
    const entry = [...timers].sort((a, b) => a[1].ms - b[1].ms)[0];
    assert.ok(entry, 'a reconnect or stale timer was scheduled');
    timers.delete(entry[0]); entry[1].fn();
  } };
}

test('marks the stream live only after a valid candle for the subscribed contract and interval', () => {
  const f = fixture(), wire = f.sockets[0];
  wire.open();
  assert.match(wire.url, /\/market\/ws\/btcusdt@kline_1m$/);
  assert.ok(!f.statuses.includes('live'));
  wire.tick(frame(start, 104, { s: 'ETHUSDT' }));
  wire.tick(frame(start, 104, { i: '5m' }));
  wire.tick(frame(start, Number.NaN));
  assert.equal(f.emitted.length, 0);
  wire.tick(frame(start));
  assert.equal(f.statuses.at(-1), 'live');
  assert.equal(f.emitted.at(-1).close, 104);
  f.runNext();
  assert.ok(f.statuses.includes('stale'), 'a silent open socket is not kept at live');
  f.stop();
});

test('replaces a forming candle at its original timestamp and appends the next', () => {
  const f = fixture(), wire = f.sockets[0];
  wire.open();
  wire.tick(frame(start));
  wire.tick({ ...frame(start, 107), E: start + 27_000 });
  wire.tick({ ...frame(start, 101), E: start + 26_000 });
  wire.tick(frame(start + oneMinute, 106));
  assert.deepEqual(f.emitted.map(({ time, close }) => [time, close]), [[1800000000, 104], [1800000000, 107], [1800000060, 106]]);
  f.stop();
});

test('backfills without replacing a newer live bar after reconnect', async () => {
  const f = fixture(), first = f.sockets[0];
  first.open(); first.tick(frame(start)); first.close();
  f.runNext();
  const second = f.sockets[1], current = start + 2 * oneMinute;
  second.open(); second.tick(frame(current, 103));
  assert.equal(f.statuses.at(-1), 'backfilling');
  second.tick({ ...frame(current, 109), E: current + 26_000 });
  assert.equal(f.reads.length, 1);
  assert.equal(new URL(f.reads[0].url).searchParams.get('startTime'), String(start));
  f.reads[0].resolve({ ok: true, json: async () => [
    [start, '100', '110', '90', '105', '20'], [start+oneMinute, '100', '110', '90', '102', '20'], [current, '100', '110', '90', '100', '20'],
  ] });
  await new Promise(setImmediate);
  assert.deepEqual(f.emitted.map(({ time, close }) => [time, close]), [[1800000000, 104], [1800000000, 105], [1800000060, 102], [1800000120, 109]]);
  assert.equal(f.statuses.at(-1), 'live');
  f.stop();
});

test('ignores ticks and pending backfills from a disposed subscription', async () => {
  const f = fixture(), first = f.sockets[0];
  first.open(); first.tick(frame(start)); first.close(); f.runNext();
  const second = f.sockets[1];
  second.open(); second.tick(frame(start + 2 * oneMinute));
  assert.equal(f.reads.length, 1);
  f.stop();
  second.tick(frame(start + 3 * oneMinute));
  f.reads[0].resolve({ ok: true, json: async () => [[start + oneMinute, '100', '110', '90', '102', '20']] });
  await new Promise(setImmediate);
  assert.deepEqual(f.emitted.map(({ time }) => time), [1800000000]);
});
