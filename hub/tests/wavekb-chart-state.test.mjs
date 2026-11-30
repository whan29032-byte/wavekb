import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { createDrawing } from '../../build/node_modules/@luxalgo/vela/dist/index.js';

const plain = (value) => JSON.parse(JSON.stringify(value));
const t = 1_795_900_030_000;
const line = { id: 'drawing-1', type: 'trendline', paneId: 'price', anchors: [{ time: t, price: 61000 }, { time: t + 19, price: 62000 }],
  style: { lineColor: '#3f6f9f', lineStyle: 'solid', lineWidth: 2 }, text: { value: 'this same-page label stays here' }, locked: false, visible: true, zIndex: 0 };
const blank = { schema: 'wavekb-live-chart-v1', panes: [], drawings: [], indicators: [] };
const channel = { ...line, id: 'fib-1', type: 'fibchannel', anchors: [...line.anchors, { time: t + 20, price: 62500 }],
  text: undefined, props: { numbersSize: 'small', levels: [{ ratio: -0.618, enabled: false, color: '#ffff00' }] } };

function fixture() {
  const window = {};
  let serial = 0;
  vm.runInNewContext(readFileSync(new URL('../wavekb-chart-state.js', import.meta.url), 'utf8'), {
    window, crypto: { randomUUID: () => `key-${++serial}` }, TextEncoder, setTimeout, clearTimeout,
  });
  const chart = new Map(), panes = new Map([['price', []]]), events = new Map();
  const data = { drawings: [line, channel], confirmations: [], changes: 0 };
  function add(id, type, pane, inputs, visible = true) {
    if (!panes.has(pane)) panes.set(pane, []);
    panes.get(pane).push(id);
    const own = { pane, type };
    const state = { id, nativeType: type, inputValues: () => inputs, get visible() { return visible; }, setVisible: (value) => { visible = value; },
      moveTo: (target) => engine.moveIndicator(id, target), remove: () => engine.removeIndicator(id) };
    chart.set(id, { state, own });
    return state;
  }
  const engine = {
    removeIndicator(id) {
      const target = chart.get(id);
      if (!target) return;
      const bucket = panes.get(target.own.pane);
      bucket.splice(bucket.indexOf(id), 1); chart.delete(id);
      if (!bucket.length && target.own.pane !== 'price') panes.delete(target.own.pane);
      data.changes++;
    },
    moveIndicator(id, target) {
      const item = chart.get(id);
      const previous = panes.get(item.own.pane); previous.splice(previous.indexOf(id), 1);
      if (!previous.length && item.own.pane !== 'price') panes.delete(item.own.pane);
      item.own.pane = target === 'price' ? target : target.pane ?? `runtime-${++serial}`;
      if (!panes.has(item.own.pane)) panes.set(item.own.pane, []);
      panes.get(item.own.pane).push(id);
      data.changes++;
    },
    removePaneAndIndicators(pane) { for (const id of [...(panes.get(pane) ?? [])]) this.removeIndicator(id); },
  };
  const view = {
    orchestrator: engine,
    on(event, fn) { events.set(event, fn); return () => events.delete(event); },
    panes: {
      list: () => [...panes].map(([id, studies], order) => ({ id, kind: id === 'price' ? 'price' : 'study', order, indicators: studies.map((id) => ({ id, ownScale: false })) })),
      move: () => {},
    },
    indicators: () => [...chart.values()].map(({ state }) => state),
    addNativeIndicator(type, { inputs }) {
      if (type === 'stochastic') throw new Error('not available on this candle series');
      const id = `runtime:${++serial}`;
      return add(id, type, type === 'sma' ? 'price' : `runtime-${serial}`, inputs);
    },
    drawings: { toJSON: () => ({ version: 1, drawings: data.drawings }), fromJSON: ({ drawings }) => { data.drawings = plain(drawings); },
      setTool() { events.get('drawing:draft')?.({ doc: null }); } },
  };
  const adapter = window.WaveKBChartState.create(view, (confirm) => data.confirmations.push(confirm));
  return { api: window.WaveKBChartState, adapter, view, engine, add, data, events };
}

test('exports only serializable geometry and native settings, and applies local annotations by drawing ID', async () => {
  const f = fixture();
  f.add('runtime:private', 'wavekb-private-fills', 'price', { metadata: 'not a study' });
  f.add('runtime:script', undefined, 'price', { script: 'not a study' });
  f.add('runtime:sma', 'sma', 'price', { length: 18 });
  const saved = plain(f.adapter.capture());
  assert.deepEqual(saved.drawings.map(({ id, pane }) => [id, pane]), [['drawing-1', 'price'], ['fib-1', 'price']]);
  assert.deepEqual(saved.drawings[1].props.levels, channel.props.levels);
  assert.deepEqual(saved.indicators.map(({ type, inputs }) => [type, inputs]), [['sma', { length: 18 }]]);
  assert.doesNotMatch(JSON.stringify(saved), /text|metadata|script|private-fills|runtime:/);
  f.adapter.leave('BTCUSDT');
  await f.adapter.apply('ETHUSDT', blank);
  assert.equal(f.data.drawings.length, 0);
  await f.adapter.apply('BTCUSDT', saved);
  assert.equal(f.data.drawings[0].text.value, line.text.value);
  assert.deepEqual(plain(f.adapter.capture()), saved);
  assert.ok(f.view.indicators().some(({ nativeType }) => nativeType === 'wavekb-private-fills'));
});

test('keeps a missing study configuration and its negative-valued pane drawing during another save', async () => {
  const f = fixture();
  const dormant = { ...blank, panes: ['pane-osc'], drawings: [{
    ...plain(f.adapter.capture()).drawings[0], pane: 'pane-osc', anchors: [{ time: t, price: -1 }, { time: t + 10, price: 0 }],
  }], indicators: [{ id: 'osc', type: 'stochastic', pane: 'pane-osc', ownScale: false, visible: true, inputs: {} }] };
  assert.equal(await f.adapter.apply('BTCUSDT', dormant), true);
  assert.deepEqual(plain(f.adapter.capture()), dormant);
  assert.equal(f.data.drawings.length, 0);
});

test('restores private measurement geometry and allowed label styling in another session', async () => {
  const old = fixture();
  old.data.drawings = [{ ...line, type: 'pricerange', text: { value: 'local only', color: '#ddeeff', size: 'large' } },
    { ...line, id: 'date-entry', type: 'daterange', text: undefined },
    { ...line, id: 'combined-entry', type: 'datepricerange', text: undefined, props: { showPrice: true, showDate: false } }];
  const saved = plain(old.adapter.capture());
  assert.deepEqual(saved.drawings.map((item) => item.type), ['pricerange','daterange','datepricerange']);
  assert.deepEqual(saved.drawings[0].props, { labelColor:'#ddeeff', labelSize:'large' });
  assert.doesNotMatch(JSON.stringify(saved), /local only/);
  const next = fixture();
  await next.adapter.apply('BTCUSDT', saved);
  assert.deepEqual(next.data.drawings[0].text, { color:'#ddeeff', size:'large' });
  assert.deepEqual(plain(next.adapter.capture()), saved);
});

test('waits for native indicator mounting before concluding a saved pane is unavailable', async () => {
  const f = fixture();
  const originalAdd = f.view.addNativeIndicator.bind(f.view);
  let release;
  f.view.addNativeIndicator = (type, options) => {
    const readyCallbacks = new Set();
    const handle = { id: 'async-rsi', nativeType: type, on(evt, cb) {
      if (evt === 'ready') readyCallbacks.add(cb);
      return () => readyCallbacks.delete(cb);
    }, remove() {}, setVisible() {} };
    release = () => {
      f.add(handle.id, type, 'async-pane', options.inputs);
      for (const callback of readyCallbacks) callback();
    };
    return type === 'rsi' ? handle : originalAdd(type, options);
  };
  const config = { ...blank, panes: ['pane-study'], indicators: [{
    id: 'logical-rsi', type: 'rsi', pane: 'pane-study', ownScale: false, visible: true, inputs: { length: 17 },
  }] };
  const restore = f.adapter.apply('BTCUSDT', config);
  release();
  assert.equal(await restore, false);
  assert.deepEqual(plain(f.adapter.capture()), config);
});

test('moving the last indicator out of an occupied pane requires confirmation before mutation', () => {
  const f = fixture();
  f.add('runtime:study', 'rsi', 'runtime-rsi', { length: 20 });
  f.data.drawings.push({ ...line, id: 'local-note', type: 'text', paneId: 'runtime-rsi' });
  f.engine.moveIndicator('runtime:study', 'price');
  assert.equal(f.data.changes, 0);
  assert.equal(f.data.confirmations.length, 1);
  f.data.confirmations[0]();
  assert.equal(f.data.changes, 1);
  assert.equal(f.data.drawings.some(({ id }) => id === 'local-note'), false);
});

test('a half-placed wave also protects its study pane even when nothing is committed', () => {
  const f = fixture();
  f.add('runtime:study', 'rsi', 'runtime-rsi', { length: 20 });
  f.events.get('drawing:draft')?.({ doc: { type: 'elliottimpulse', paneId: 'runtime-rsi', anchors: line.anchors } });
  assert.equal(f.data.drawings.some(({ paneId }) => paneId === 'runtime-rsi'), false);
  f.engine.removePaneAndIndicators('runtime-rsi');
  assert.equal(f.data.changes, 0);
  assert.equal(f.data.confirmations.length, 1);
  f.data.confirmations[0]();
  assert.equal(f.data.changes, 1);
});

test('the chart adapter supports every registered non-Gann Fibonacci anchor count', () => {
  const { api } = fixture();
  for (const name of ['fibretracement','fibextension','fibextensiontrend','fibfan','fibtimezones','fibchannel',
    'fibspeedfan','trendfibtime','fibcircles','fibarcs','fibwedge','fibspiral']) {
    assert.equal(api.points[name], createDrawing(name, { paneId: 'price', anchors: [] }).anchorSchema().max, name);
  }
});
