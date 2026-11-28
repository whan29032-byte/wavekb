/* Modified from TradeX's Vela workspace and browser candle adapter (AGPL-3.0-only). */
(() => {
  'use strict';
  const feed = window.TXWebFeeds.feeds.binance;
  const periods = { '1m': ['M1', '1'], '5m': ['M5', '5'], '15m': ['M15', '15'], '30m': ['M30', '30'], '1h': ['H1', '60'], '4h': ['H4', '240'], '1d': ['D1', '1D'] };
  const statusText = { loading: '正在加载历史行情', connecting: '正在连接行情', live: '实时行情', reconnecting: '正在重新连接', stale: '行情暂未更新，正在重连', backfilling: '正在补齐断线行情', gap: '行情有缺口，正在重试', unavailable: '行情不可用，请检查合约或网络后重试' };
  const chart = document.getElementById('chart');
  const status = document.getElementById('market-status');
  const latest = document.getElementById('market-latest');
  const contract = document.getElementById('contract');
  const period = document.getElementById('period');
  let workspace, revision = 0;
  function show(state) {
    status.dataset.state = state;
    status.textContent = statusText[state];
  }
  function openMarket(symbol, interval) {
    if (!/^[A-Z0-9]{2,24}USDT$/.test(symbol) || !Object.hasOwn(periods, interval)) return;
    const version = ++revision;
    workspace?.destroy();
    chart.replaceChildren();
    show('loading');
    latest.textContent = '— USDT';
    latest.removeAttribute('data-candle-time');
    latest.removeAttribute('data-event-time');
    contract.value = symbol;
    period.value = interval;
    const ticker = `BINF_${symbol}`;
    const [feedPeriod, velaPeriod] = periods[interval];
    let historyTime = 0;
    const ownMarket = (value, tf) => value === ticker && tf === velaPeriod;
    const toVela = (bar) => ({ ...bar, time: bar.time * 1000 });
    const provider = {
      async listSymbols() { return [{ ticker, description: `${symbol} 永续合约`, type: 'crypto' }]; },
      async getBars(value, tf, range = {}) {
        if (!ownMarket(value, tf)) return [];
        try {
          const rows = await feed.history(ticker, feedPeriod, Math.min(range.limit || 600, 1500), range.to);
          if (version !== revision) return [];
          if (rows.length) historyTime = Math.max(historyTime, rows.at(-1).time);
          return rows.filter((row) => !range.from || row.time * 1000 >= range.from).map(toVela);
        } catch (error) {
          if (version === revision && status.dataset.state !== 'live') show('unavailable');
          throw error;
        }
      },
      subscribe(value, tf, onBar) {
        if (!ownMarket(value, tf) || version !== revision) return () => {};
        return feed.live(ticker, feedPeriod, (bar, event) => {
          if (version !== revision) return;
          onBar(toVela(bar));
          if (event) {
            latest.textContent = `${bar.close.toLocaleString('en-US', { maximumFractionDigits: 12 })} USDT`;
            latest.dataset.candleTime = String(bar.time);
            latest.dataset.eventTime = String(event);
          }
        }, (state) => { if (version === revision) show(state); }, historyTime);
      },
    };
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    workspace = new VelaLab.VelaWorkspace(chart, {
      layout: '1', symbol: `lab:${ticker}`, timeframe: velaPeriod, live: true, bars: 600, persist: false,
      providers: { lab: () => provider }, topbar: { left: ['style', 'indicators', 'undo-redo'] },
      theme: { background: dark ? '#111923' : '#f7f8fa', textColor: dark ? '#f0f4f8' : '#18212c', gridColor: dark ? '#354354' : '#d8dee7' },
    });
    try { TradeXFavBar.mount(workspace, chart); } catch (_) { /* optional drawing toolbar */ }
  }
  document.getElementById('market-controls').addEventListener('submit', (event) => {
    event.preventDefault();
    openMarket(contract.value.trim().toUpperCase(), period.value);
  });
  period.addEventListener('change', () => openMarket(contract.value.trim().toUpperCase(), period.value));
  openMarket('BTCUSDT', '1m');
})();
