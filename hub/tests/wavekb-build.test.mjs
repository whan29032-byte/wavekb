import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

test('builds a standalone chart without upstream sign-in, scripts or remote broker entry points', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wavekb-build-check-'));
  const build = spawnSync('python', ['scripts/build_web.py', '--wavekb', '--output', directory], {encoding: 'utf8'});
  assert.equal(build.status, 0, build.stdout + build.stderr);
  const entry = readFileSync(join(directory, 'wavekb-market.html'), 'utf8');
  assert.match(entry, /src="wavekb-vela\.bundle\.js"/);
  assert.ok(existsSync(join(directory, 'wavekb-vela.bundle.js')));
  assert.ok(!existsSync(join(directory, 'vela.bundle.js')));
  assert.match(entry, /Based on TradeX by Saifullah Shafin/);
  assert.match(entry, /SOURCE\.txt/);
  const footer = entry.match(/<footer\b[^>]*>[\s\S]+?<\/footer>/)?.[0] ?? '';
  assert.match(footer, /<a\b[^>]*href="https:\/\/velacharts\.dev\/?"[^>]*>Vela<\/a>/);
  for (const file of ['Apache-2.0.txt', 'MIT-lightweight-charts-drawing.txt', 'NOTICE-vela.txt', 'NOTICE-klinecharts.txt']) {
    assert.ok(existsSync(join(directory, 'licenses', file)), `${file} linked from third-party notices is packaged`);
  }
  assert.ok(!existsSync(join(directory, 'web', 'auth_web.js')));
  assert.ok(!existsSync(join(directory, 'hub.html')));
  assert.ok(!existsSync(join(directory, 'pine_editor.js')));
  assert.match(entry, /<dialog id="market-search"/);
  assert.match(entry, /<aside id="watchlist"/);
  const topBar = entry.match(/<header\b[^>]*>[\s\S]+?<\/header>/)?.[0] ?? '';
  assert.doesNotMatch(topBar, /形态/);
  assert.ok(existsSync(join(directory, 'wavekb-market-controls.js')));
  for (const asset of ['wavekb-reference-markets.js', 'wavekb-reference-feeds.js', 'wavekb-dxy-feed.js']) {
    assert.ok(existsSync(join(directory, asset)), asset);
  }
});

test('searches only supported, tradable perpetuals and understands TradingView-style codes and Chinese names', () => {
  const window = {};
  runInNewContext(readFileSync(new URL('../wavekb-market-controls.js', import.meta.url), 'utf8'), { window });
  const { catalogFrom, findMarkets } = window.WaveKBMarketControls;
  const market = (symbol, underlyingType, changes) => ({
    symbol, baseAsset: symbol.slice(0, -4), quoteAsset: 'USDT', marginAsset: 'USDT',
    status: 'TRADING', contractType: 'PERPETUAL', underlyingType, ...changes,
  });
  const catalog = catalogFrom({ symbols: [
    market('BTCUSDT', 'COIN', { pricePrecision: 2, filters: [{ filterType: 'PRICE_FILTER', tickSize: '0.05000000' }] }),
    market('XAUUSDT', 'COMMODITY', { contractType: 'TRADIFI_PERPETUAL' }),
    market('XAGUSDT', 'COMMODITY', { contractType: 'TRADIFI_PERPETUAL' }),
    market('OUTUSDT', 'COIN', { status: 'SETTLING' }),
    market('NEXTUSDT', 'COIN', { contractType: 'CURRENT_QUARTER' }),
    market('WRONGUSDT', 'COIN', { marginAsset: 'USDC' }),
  ] });
  const codes = (query, kind = 'all') => Array.from(findMarkets(catalog, query, kind), (row) => row.symbol);
  assert.deepEqual(codes('xauusdt.p'), ['XAUUSDT']);
  assert.deepEqual(codes('白银'), ['XAGUSDT']);
  assert.deepEqual(codes('btc/usdt'), ['BTCUSDT']);
  assert.deepEqual(codes('', 'commodity').sort(), ['XAGUSDT', 'XAUUSDT']);
  assert.deepEqual(codes('', 'crypto'), ['BTCUSDT']);
  assert.deepEqual(codes('OUT'), []);
  assert.deepEqual(codes('NEXT'), []);
  assert.deepEqual(codes('WRONG'), []);
  assert.equal(catalog.find(({ symbol }) => symbol === 'BTCUSDT').tickSize, 0.05);
  assert.equal(catalog.find(({ symbol }) => symbol === 'XAUUSDT').tickSize, undefined);
});

test('ships community chart branding and a compact, accessible interval selector', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wavekb-chart-toolbar-'));
  const build = spawnSync('python', ['scripts/build_web.py', '--wavekb', '--output', directory], { encoding: 'utf8' });
  assert.equal(build.status, 0, build.stdout + build.stderr);
  const entry = readFileSync(join(directory, 'wavekb-market.html'), 'utf8');
  const chart = entry.match(/<main\b[^>]*>[\s\S]+?<\/main>/)?.[0];
  assert.match(chart ?? '', /<img id="community-watermark" src="academy-city-watermark\.png" alt="" aria-hidden="true"/);
  assert.ok(existsSync(join(directory, 'academy-city-watermark.png')));
  assert.match(entry, /<button\b[^>]*id="period"[^>]*aria-controls="period-menu"[^>]*aria-expanded="false"/);
  assert.match(entry, /id="period-favorites"[^>]*aria-label="已收藏周期"/);
  for (const file of ['wavekb-periods.js', 'wavekb-period-menu.js']) {
    assert.ok(existsSync(join(directory, file)), `${file} is packaged`);
  }
});

test('public catalog keeps all configured venues independent of exchange connections', () => {
  const window = { WaveKBPublicSourcesOnly: false };
  const reference = new URL('../wavekb-reference-markets.js', import.meta.url);
  if (existsSync(reference)) runInNewContext(readFileSync(reference, 'utf8'), { window });
  runInNewContext(readFileSync(new URL('../wavekb-market-controls.js', import.meta.url), 'utf8'), { window });
  const { publicMarkets, findMarkets } = window.WaveKBMarketControls;
  assert.ok(publicMarkets, 'the chart can show public markets without connections');
  const catalog = publicMarkets([]);
  const keys = (word, kind = 'all', source = 'all') => Array.from(findMarkets(catalog, word, kind, source), r => r.key);
  assert.deepEqual(keys('标普500', 'index'), ['DERIV:OTC_SPC']);
  assert.deepEqual(keys('纳指100', 'index'), ['DERIV:OTC_NDX']);
  assert.deepEqual(keys('EUR/USD', 'forex'), ['DERIV:FRXEURUSD']);
  assert.deepEqual(keys('XAUUSD', 'commodity'), ['DERIV:FRXXAUUSD']);
  assert.deepEqual(keys('BTCUSDT', 'crypto', 'bybit'), ['BYBIT:BTCUSDT']);
  assert.ok(keys('BTCUSDT').includes('BINANCE_SPOT:BTCUSDT'));
  assert.ok(keys('BTCUSDT').includes('BYBIT:BTCUSDT'));
  assert.deepEqual(keys('XAUUSD', 'commodity', 'okx'), []);
  assert.deepEqual(keys('美元指数', 'index'), ['BIQUOTE:DXY']);
  assert.ok(new Set(catalog.map(r=>r.source)).size >= 7);
});

test('a cached configuration with no source policy never opts into local-only venues', () => {
  const window = {};
  runInNewContext(readFileSync(new URL('../wavekb-reference-markets.js', import.meta.url), 'utf8'), { window });
  assert.deepEqual(Object.keys(window.WaveKBReferenceMarkets.sources).sort(), ['binance_futures', 'biquote', 'deriv']);
});

test('approved release preview lists only publishable sources and cannot connect to other venues', () => {
  const directory = mkdtempSync(join(tmpdir(), 'wavekb-approved-markets-'));
  const build = spawnSync('python', ['scripts/build_web.py', '--wavekb', '--public-sources-only', '--output', directory], { encoding: 'utf8' });
  assert.equal(build.status, 0, build.stdout + build.stderr);
  const window = {};
  for (const file of ['wavekb-config.js', 'wavekb-reference-markets.js', 'wavekb-market-controls.js']) {
    runInNewContext(readFileSync(join(directory, file), 'utf8'), { window });
  }
  const { publicMarkets, findMarkets } = window.WaveKBMarketControls;
  const catalog = publicMarkets([]);
  assert.deepEqual(Object.keys(window.WaveKBReferenceMarkets.sources).sort(), ['binance_futures', 'biquote', 'deriv']);
  assert.deepEqual([...new Set(catalog.map((entry) => entry.source))].sort(), ['binance_futures', 'biquote', 'deriv']);
  const keys = (query) => Array.from(findMarkets(catalog, query), ({ key }) => key);
  assert.deepEqual(keys('标普500'), ['DERIV:OTC_SPC']);
  assert.deepEqual(keys('纳指100'), ['DERIV:OTC_NDX']);
  assert.deepEqual(keys('美元指数'), ['BIQUOTE:DXY']);
  assert.deepEqual(keys('黄金'), ['DERIV:FRXXAUUSD']);
  assert.deepEqual(keys('白银'), ['DERIV:FRXXAGUSD']);
  assert.deepEqual(keys('EUR/USD'), ['DERIV:FRXEURUSD']);
  assert.deepEqual(keys('BTCUSDT'), ['BTCUSDT']);
  const entry = readFileSync(join(directory, 'wavekb-market.html'), 'utf8');
  const hosts = entry.match(/\bconnect-src ([^;]+);/)?.[1].split(' ').sort();
  assert.deepEqual(hosts, ['https://biquote.io', 'https://fapi.binance.com', 'wss://api.derivws.com', 'wss://fstream.binance.com']);
});
