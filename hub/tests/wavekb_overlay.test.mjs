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
  vm.runInNewContext(readFileSync(new URL('../wavekb-reference-markets.js', import.meta.url), 'utf8'), { window });
  let ids = 0;
  vm.runInNewContext(script(), { window, crypto: { randomUUID: () => [epoch, 'ce3aec74-b6be-41a8-b2db-91504b0aecf4', '8ad177f7-a64c-43a4-bbea-0812bf47ca4e'][ids++] } });
  const restores = [], syncEnabled = [];
  const bridge = window.WaveKBTradeBridge.start({ market: (value) => changes.push(value), markers: (value) => selections.push(value),
    enableSync: () => syncEnabled.push(true), restore: (value, document) => restores.push([value, document]) });
  const deliver = (type, payload = {}, actualOrigin = source, actualSource = parent) => receive({ source: actualSource, origin: actualOrigin, data: {v:1,type,session,...payload} });
  return { bridge, messages, changes, selections, deliver, restores, syncEnabled };
}

test('opens reference layout scopes in analysis only, never in locked trade review', () => {
  const general = setup();
  general.deliver('probe');
  general.deliver('initialize', { epoch, market });
  general.deliver('sync-enable', { v: 2, epoch });
  general.bridge.openScope('DERIV:OTC_SPC');
  assert.equal(general.messages.at(-1)[0].symbol, 'DERIV:OTC_SPC');
  general.bridge.openScope('DERIV:UNKNOWN');
  assert.equal(general.messages.length, 2);
  const review = setup();
  review.deliver('probe');
  review.deliver('initialize', { epoch, market, lockSymbol: true });
  review.deliver('sync-enable', { v: 2, epoch });
  review.bridge.openScope('DERIV:OTC_SPC');
  assert.equal(review.messages.length, 1);
  review.bridge.openScope('BTCUSDT');
  assert.equal(review.messages.at(-1)[0].symbol, 'BTCUSDT');
});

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

test('does not apply a private chart snapshot after the child moved to another symbol or for a foreign epoch', () => {
  const f = setup();
  f.deliver('probe');
  f.deliver('initialize', { epoch, market });
  f.deliver('sync-enable', { v: 2, epoch });
  assert.equal(f.syncEnabled.length, 1);
  f.bridge.openScope('BTCUSDT');
  const old = f.messages.at(-1)[0];
  f.bridge.openScope('ETHUSDT');
  const current = f.messages.at(-1)[0];
  assert.equal(current.symbol, 'ETHUSDT');
  assert.notEqual(current.context, old.context);
  f.deliver('sync-restore', { v: 2, epoch, symbol: old.symbol, context: old.context, document: null });
  f.deliver('sync-restore', { v: 2, epoch: session, symbol: current.symbol, context: current.context, document: null });
  assert.equal(f.restores.length, 0);
  f.deliver('sync-restore', { v: 2, epoch, symbol: current.symbol, context: current.context, document: null });
  assert.equal(f.restores.length, 1);
});
