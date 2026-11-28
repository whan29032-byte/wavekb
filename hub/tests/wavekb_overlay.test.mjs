import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script = () => readFileSync(new URL('../wavekb_bridge.js', import.meta.url), 'utf8');
const source = 'https://wavekb.com';
const session = '0eaa0ff3-869a-4b02-8bc7-4b5318ef1b2b';
const epoch = 'e8c3dcf3-5f57-442a-8cb7-c48cf6504cdf';
const market = { provider: 'binance', product: 'usdt_perpetual', symbol: 'BTCUSDT', timeframe: '1m' };
const markers = [
  { marker: 'm1', timestamp: '2026-11-28T08:01:02.123Z', price: '60012.01', role: 'open' },
  { marker: 'm2', timestamp: '2026-11-28T08:01:09.012Z', price: '60014.50', role: 'add' },
];
function setup() {
  const messages = [], changes = [], selections = [];
  let receive;
  const parent = { postMessage: (data, target) => messages.push([data, target]) };
  const window = { parent, WaveKBParentOrigin: source, addEventListener: (name, fn) => { if (name === 'message') receive = fn; } };
  vm.runInNewContext(script(), { window, crypto: { randomUUID: () => epoch } });
  const bridge = window.WaveKBTradeBridge.start({ market: (value) => changes.push(value), markers: (value) => selections.push(value) });
  const deliver = (type, payload = {}, actualOrigin = source, actualSource = parent) => receive({ source: actualSource, origin: actualOrigin, data: {v:1,type,session,...payload} });
  return { bridge, messages, changes, selections, deliver };
}

test('ignores forged sources and expired sessions, preserving every exact fill after handshake', () => {
  const f = setup();
  f.deliver('probe', {}, 'https://other.example');
  f.deliver('probe', {}, source, {});
  assert.equal(f.messages.length, 0);
  f.deliver('probe');
  assert.equal(f.messages[0][0].type, 'ready');
  assert.equal(f.messages[0][1], source);
  f.deliver('initialize', { epoch, market });
  assert.equal(f.changes.at(-1).symbol, 'BTCUSDT');
  f.deliver('set-markers', { session: epoch, markers });
  assert.equal(f.selections.length, 0);
  f.deliver('set-markers', { markers: [{ ...markers[0], private: true }] });
  assert.equal(f.selections.length, 0);
  f.deliver('set-markers', { markers });
  assert.equal(f.selections.at(-1).length, 2);
  assert.equal(f.selections.at(-1)[1].timestamp, '2026-11-28T08:01:09.012Z');
  f.bridge.select('m2');
  assert.equal(f.messages.at(-1)[0].marker, 'm2');
  f.deliver('set-markers', { markers: [] });
  assert.equal(f.selections.at(-1).length, 0);
  f.bridge.select('m2');
  assert.equal(f.messages.length, 2);
});
