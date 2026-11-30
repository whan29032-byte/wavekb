import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = new URL('../wavekb-periods.js', import.meta.url);
function setup() {
  const window = {};
  const sandbox = vm.createContext({ window });
  vm.runInContext(readFileSync(new URL('../web/feeds_web.js', import.meta.url), 'utf8'), sandbox);
  if (existsSync(source)) vm.runInContext(readFileSync(source, 'utf8'), sandbox);
  assert.ok(window.WaveKBPeriods, 'the chart provides a supported-period series');
  return window.WaveKBPeriods;
}
const at = (time, open, high, low, close, volume) => ({ time, open, high, low, close, volume });

test('45 minutes warms from history and replaces forming constituent volume instead of adding it twice', async () => {
  const periods = setup();
  const t = Date.UTC(2026, 10, 27, 12) / 1000;
  const rows = [at(t-900,95,200,90,199,100),at(t,100,108,99,105,4),at(t+900,105,112,101,110,6)];
  let emit, earliest;
  const feed = { history: async (_ticker, tf) => { assert.equal(tf, 'M15'); return rows; },
    live: (_ticker, tf, callback, _state, last) => { assert.equal(tf, 'M15'); emit = callback; earliest = last; return () => {}; } };
  const series = periods.series(feed, 'BINF_BTCUSDT', '45m');
  const loaded = await series.history(3);
  assert.deepEqual(JSON.parse(JSON.stringify(loaded)), [at(t,100,112,99,110,10)]);
  const seen = [];
  series.live((row) => seen.push(row));
  assert.equal(earliest, t + 900);
  emit(at(t+900,105,113,101,111,7),1);
  emit(at(t+1800,111,118,109,116,3),2);
  emit(at(t+2700,116,119,115,118,1),3);
  assert.deepEqual(JSON.parse(JSON.stringify(seen)), [at(t,100,113,99,111,11),at(t,100,118,99,116,14),at(t+2700,116,119,115,118,1)]);
});

test('groups actual UTC months and omits a completed quarter with a missing constituent', async () => {
  const periods = setup(), month = (i) => Date.UTC(2024,i,1)/1000;
  const rows = [at(month(0),100,104,90,103,1),at(month(2),102,117,101,110,3),at(month(3),110,115,108,111,7),at(month(4),111,125,109,120,4),at(month(5),120,127,119,121,6),at(month(6),121,127,109,125,4)];
  const series = periods.series({ history: async (_ticker, tf) => { assert.equal(tf,'MN1'); return rows; } }, 'BINF_BTCUSDT', '3M');
  assert.deepEqual(JSON.parse(JSON.stringify(await series.history(3))),
    [at(month(3),110,127,108,121,17),at(month(6),121,127,109,125,4)]);
  assert.equal(periods.shift('3M', month(3), 1), month(6));
});

test('retains a shorter first calendar year when the venue confirms the listing month', async () => {
  const periods = setup();
  const dec = Date.UTC(2025, 11, 1) / 1000, jan = Date.UTC(2026, 0, 1) / 1000;
  const series = periods.series({ history: async () => [at(dec,100,111,98,105,30),at(jan,105,119,102,116,40)] },
    'BINF_XAUUSDT', '12M', async () => Date.UTC(2025, 11, 11, 8, 5) / 1000);
  assert.deepEqual(JSON.parse(JSON.stringify(await series.history(6))), [
    at(Date.UTC(2025,0,1)/1000,100,111,98,105,30),at(jan,105,119,102,116,40),
  ]);
});
