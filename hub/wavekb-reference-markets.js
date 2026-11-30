/* Fixed, read-only launch catalog. Keys, never user-provided endpoints, identify a venue's own series. */
(() => {
  'use strict';
  const sources = {
    binance_futures: { label: '币安 · U 本位永续', prefix: '', vela: 'binance' },
    binance_spot: { label: '币安 · 现货', prefix: 'BINANCE_SPOT', vela: 'binancespot' },
    bybit: { label: 'Bybit · USDT 永续', prefix: 'BYBIT', vela: 'bybit' },
    okx: { label: 'OKX · 现货', prefix: 'OKX', vela: 'okx' },
    coinbase: { label: 'Coinbase · 现货', prefix: 'COINBASE', vela: 'coinbase' },
    kraken: { label: 'Kraken · 现货', prefix: 'KRAKEN', vela: 'kraken' },
    deriv: { label: 'Deriv · 经纪商参考', prefix: 'DERIV', vela: 'deriv' },
    biquote: { label: 'Biquote / MT5 · 经纪商参考', prefix: 'BIQUOTE', vela: 'biquote' },
  };
  if (window.WaveKBPublicSourcesOnly !== false) {
    for (const source of Object.keys(sources)) {
      if (!['binance_futures', 'deriv', 'biquote'].includes(source)) delete sources[source];
    }
  }
  const items = [];
  function add(source, native, ticker, symbol, name, kind, currency, aliases = []) {
    if (!Object.hasOwn(sources, source)) return;
    items.push({ source, key: sources[source].prefix + ':' + native.toUpperCase(), ticker,
      symbol, name, kind, currency, aliases, venue: sources[source].label, vela: sources[source].vela, chartTicker: symbol.replace(/[/ -]/g, '').toUpperCase() });
  }
  for (const [base, name] of [['BTC', '比特币'], ['ETH', '以太坊'], ['SOL', 'Solana']]) {
    const usdt = base + 'USDT', usd = base + 'USD', okx = base + '-USDT', cb = base + '-USD', kr = base === 'BTC' ? 'XBTUSD' : usd;
    add('binance_spot', usdt, usdt, usdt, name, 'crypto', 'USDT', [base, base + '/USDT']);
    add('bybit', usdt, 'BYBIT_' + usdt, usdt, name, 'crypto', 'USDT', [base, base + '/USDT']);
    add('okx', okx, 'OKX_' + okx, okx, name, 'crypto', 'USDT', [base, base + '/USDT']);
    add('coinbase', cb, 'CB_' + cb, cb, name, 'crypto', 'USD', [base, base + '/USD']);
    add('kraken', kr, 'KRK_' + kr, usd, name, 'crypto', 'USD', [base, base + '/USD', kr]);
  }
  for (const [ticker, symbol, name, aliases, currency = ''] of [
    ['OTC_SPC', 'SPX500', '标普 500', ['SPX', 'SP500', '标普', 'S&P 500', 'US500'], 'USD'],
    ['OTC_NDX', 'NDX100', '纳斯达克 100', ['NDX', 'NASDAQ', 'NASDAQ 100', '纳指', '纳指 100', 'US100'], 'USD'],
    ['OTC_DJI', 'DJI', '道琼斯 30', ['道指', 'DJ30', 'US30', '道琼斯指数'], 'USD'],
    ['OTC_GDAXI', 'DAX40', '德国 DAX 40', ['DAX', 'GER40'], 'EUR'],
    ['OTC_N225', 'NIKKEI225', '日经 225', ['日经', 'N225', 'JP225'], 'JPY'],
    ['OTC_FTSE', 'FTSE100', '英国富时 100', ['富时', 'FTSE', 'UK100'], 'GBP'],
  ]) add('deriv', ticker, ticker, symbol, name, 'index', currency, aliases);
  for (const [code, name, aliases] of [
    ['EURUSD', '欧元 / 美元', ['欧美', '欧元', 'EUR/美元']],
    ['GBPUSD', '英镑 / 美元', ['镑美', '英镑']],
    ['USDJPY', '美元 / 日元', ['美日', '日元', '美元/日元']],
    ['AUDUSD', '澳元 / 美元', ['澳美', '澳元']],
    ['USDCAD', '美元 / 加元', ['美加', '加元']],
    ['USDCHF', '美元 / 瑞郎', ['美瑞', '瑞郎']],
    ['NZDUSD', '纽元 / 美元', ['纽美', '纽元']],
  ]) add('deriv', 'frx' + code, 'frx' + code, code, name, 'forex', code.slice(-3), aliases);
  add('deriv', 'frxXAUUSD', 'frxXAUUSD', 'XAUUSD', '黄金 / 美元', 'commodity', 'USD', ['黄金', '伦敦金', 'Gold', 'XAU/USD']);
  add('deriv', 'frxXAGUSD', 'frxXAGUSD', 'XAGUSD', '白银 / 美元', 'commodity', 'USD', ['白银', '伦敦银', 'Silver', 'XAG/USD']);
  add('biquote', 'DXY', 'DXY', 'DXY', '美元指数', 'index', '', ['USDX', '美指', 'US Dollar Index', '美元指数 DXY']);
  window.WaveKBReferenceMarkets = { sources, items };
})();
