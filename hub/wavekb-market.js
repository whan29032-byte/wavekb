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
  const choices = document.getElementById('fill-choices');
  const layer = 'wavekb-private-fills';
  const roleLabel = { open: '开', add: '+', reduce: '−', close: '平', reverse_open: '反' };
  const roleText = { open: '开仓', add: '加仓', reduce: '减仓', close: '平仓', reverse_open: '反手开仓' };
  let workspace, revision = 0, currentSymbol = '', markerSymbol = '', activeFills = [], shownFills = [], fillIndicator, paintTargets = [], firstHistoryMs = Infinity;
  let focusedRevision = 0, selectedMarket = null, stopSubscription;
  const drawingsBySymbol = new Map();

  // Annotation content stays outside the frame. This layer draws only the exact trade-price points.
  VelaLab.registerRendererLayer({ id: layer, placement: 'above-data', create() {
    let canvas;
    return {
      mount(value) { canvas = value; },
      render(args) {
        if (!canvas) return;
        const target = canvas.getContext('2d');
        if (!target) return;
        target.setTransform(1, 0, 0, 1, 0, 0);
        target.clearRect(0, 0, canvas.width, canvas.height);
        paintTargets = [];
        if (!Array.isArray(args.data) || !args.data.length || !args.bars.length) return;
        const { coords } = args, bitmap = (pixel) => coords.toBitmap(pixel);
        const radius = bitmap(8);
        target.font = `600 ${bitmap(10)}px system-ui`;
        target.textAlign = 'center'; target.textBaseline = 'middle';
        for (const fill of args.data) {
          const when = Date.parse(fill.timestamp);
          const step = window.TXWebFeeds.SEC[periods[period.value][0]] * 1000;
          if (when < args.bars[0].time || when >= args.bars.at(-1).time + step) continue;
          const cssX = coords.timeToX(when), cssY = coords.priceToY(Number(fill.price), args.scale, args.bounds);
          const x = bitmap(cssX), y = bitmap(cssY);
          if (!Number.isFinite(x) || !Number.isFinite(y) || x < radius || x > canvas.width - radius || y < radius || y > canvas.height - radius) continue;
          target.fillStyle = fill.role === 'close' || fill.role === 'reduce' ? '#a94770' : '#3f6f9f';
          target.beginPath(); target.arc(x, y, radius, 0, Math.PI * 2); target.fill();
          target.fillStyle = '#fff'; target.fillText(roleLabel[fill.role], x, y);
          paintTargets.push({ canvas, x: cssX, y: cssY, id: fill.marker });
        }
      },
      destroy() { paintTargets = []; },
    };
  } });
  VelaLab.registerNativeIndicator({ type: layer, title: '私人逐笔成交', paneHint: 'price', overlay: true,
    inputsSchema: () => [], defaultInputs: () => ({}), create: () => ({
      start(ctx) { fillIndicator = ctx; ctx.pushData(shownFills); },
      onBars() {}, onViewport() {}, setInputs() {},
      suspend() { fillIndicator?.pushData([]); }, resume() { fillIndicator?.pushData(shownFills); },
      stop() { fillIndicator?.pushData([]); fillIndicator = null; },
    }),
  });

  function applyMarkers() {
    shownFills = currentSymbol === markerSymbol ? activeFills : [];
    if (!workspace) return;
    if (shownFills.length && !workspace.chart.presentNativeIndicators().includes(layer)) workspace.chart.addNativeIndicator(layer);
    fillIndicator?.pushData(shownFills);
    workspace.chart.marks.set(shownFills.map((fill) => ({ id: fill.marker, time: Date.parse(fill.timestamp), group: layer,
      glyph: { color: '#3f6f9f', letter: roleLabel[fill.role] },
      title: roleText[fill.role], tooltip: `${roleText[fill.role]} ${fill.price} USDT`,
      content: { panel: { items: [
        { type: 'field', label: '成交价', value: `${fill.price} USDT` },
        { type: 'field', label: '时间', value: new Date(fill.timestamp).toLocaleString('zh-CN') },
        { type: 'button', label: '在 WaveKB 查看备注', run: () => bridge.select(fill.marker) },
      ] } },
    })));
    if (shownFills.length && focusedRevision !== revision) {
      const version = revision, activeChart = workspace.chart;
      const step = window.TXWebFeeds.SEC[periods[period.value][0]] * 1000;
      focusedRevision = revision;
      void activeChart.historyComplete().then(() => {
        if (version !== revision || !shownFills.length) return;
        const times = shownFills.map(({ timestamp }) => Date.parse(timestamp));
        const first = Math.min(...times), last = Math.max(...times);
        if (first >= firstHistoryMs && Date.now() - last > 80 * step) activeChart.setVisibleRange({ from: first - 25 * step, to: Math.min(last + 25 * step, Date.now()) });
      }).catch(() => {});
    }
  }

  function closeChoices() { choices.hidden = true; choices.replaceChildren(); }

  const bridge = window.WaveKBTradeBridge.start({
    market(value, lockSymbol) {
      contract.readOnly = lockSymbol;
      markerSymbol = lockSymbol ? value.symbol : '';
      if (currentSymbol !== value.symbol || period.value !== value.timeframe) openMarket(value.symbol, value.timeframe);
    },
    markers(value) { closeChoices(); activeFills = value; applyMarkers(); },
  });

  chart.addEventListener('click', (event) => {
    closeChoices();
    let closest, distance = 12;
    for (const entry of paintTargets) {
      const box = entry.canvas.getBoundingClientRect();
      const next = Math.hypot(event.clientX - box.left - entry.x, event.clientY - box.top - entry.y);
      if (next < distance) { distance = next; closest = entry; }
    }
    if (!closest) return;
    const overlap = paintTargets.filter((entry) => entry.canvas === closest.canvas && Math.hypot(entry.x - closest.x, entry.y - closest.y) < 6);
    if (overlap.length <= 1) { bridge.select(closest.id); return; }
    for (const entry of overlap) {
      const fill = shownFills.find((item) => item.marker === entry.id);
      if (!fill) continue;
      const item = document.createElement('button'); item.type = 'button';
      item.textContent = `${entry.id.slice(1)}. ${roleText[fill.role]} · ${fill.price} USDT · ${new Date(fill.timestamp).toLocaleTimeString('zh-CN')}`;
      item.addEventListener('click', () => { bridge.select(entry.id); closeChoices(); });
      choices.append(item);
    }
    choices.hidden = false;
    choices.querySelector('button')?.focus();
  }, true);
  choices.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeChoices(); });
  function show(state) {
    status.dataset.state = state;
    status.textContent = statusText[state];
  }
  function openMarket(symbol, interval) {
    if (!/^[A-Z0-9]{1,24}USDT$/.test(symbol) || !Object.hasOwn(periods, interval)) return;
    if (selectedMarket?.symbol === symbol && selectedMarket.interval === interval && status.dataset.state !== 'unavailable') return;
    const changedSymbol = currentSymbol !== symbol;
    if (workspace && changedSymbol) drawingsBySymbol.set(currentSymbol, workspace.chart.drawings.toJSON());
    const version = ++revision;
    stopSubscription?.(); stopSubscription = undefined;
    closeChoices();
    currentSymbol = symbol;
    paintTargets = [];
    firstHistoryMs = Infinity;
    show('loading');
    latest.textContent = '— USDT';
    latest.removeAttribute('data-candle-time');
    latest.removeAttribute('data-event-time');
    contract.value = symbol;
    period.value = interval;
    const ticker = `BINF_${symbol}`;
    const [feedPeriod, velaPeriod] = periods[interval];
    selectedMarket = { symbol, interval, ticker, feedPeriod, velaPeriod, historyTime: 0 };
    if (workspace) {
      const view = workspace.chart;
      if (changedSymbol) view.drawings.fromJSON(drawingsBySymbol.get(symbol) ?? { version: 1, drawings: [] });
      void view.setMarket({ symbol: `lab:${ticker}`, timeframe: velaPeriod }).then(() => {
        if (version === revision) applyMarkers();
      }).catch(() => { if (version === revision) show('unavailable'); });
      return;
    }

    const marketFor = (value, tf) => selectedMarket?.ticker === value && selectedMarket.velaPeriod === tf ? selectedMarket : null;
    const toVela = (bar) => ({ ...bar, time: bar.time * 1000 });
    const provider = {
      async listSymbols() { return [{ ticker: selectedMarket.ticker, description: `${selectedMarket.symbol} 永续合约`, type: 'crypto' }]; },
      async getBars(value, tf, range = {}) {
        const scope = marketFor(value, tf), version = revision;
        if (!scope) return [];
        try {
          const rows = await feed.history(scope.ticker, scope.feedPeriod, Math.min(range.limit || 600, 1500), range.to);
          if (version !== revision) return [];
          if (rows.length) {
            scope.historyTime = Math.max(scope.historyTime, rows.at(-1).time);
            firstHistoryMs = Math.min(firstHistoryMs, rows[0].time * 1000);
          }
          return rows.filter((row) => !range.from || row.time * 1000 >= range.from).map(toVela);
        } catch (error) {
          if (version === revision && status.dataset.state !== 'live') show('unavailable');
          throw error;
        }
      },
      subscribe(value, tf, onBar) {
        const scope = marketFor(value, tf), version = revision;
        if (!scope) return () => {};
        const stop = feed.live(scope.ticker, scope.feedPeriod, (bar, event) => {
          if (version !== revision) return;
          onBar(toVela(bar));
          if (event) {
            latest.textContent = `${bar.close.toLocaleString('en-US', { maximumFractionDigits: 12 })} USDT`;
            latest.dataset.candleTime = String(bar.time);
            latest.dataset.eventTime = String(event);
          }
        }, (state) => { if (version === revision) show(state); }, scope.historyTime);
        stopSubscription = stop;
        return () => { if (stopSubscription === stop) stopSubscription = undefined; stop(); };
      },
    };
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    workspace = new VelaLab.VelaWorkspace(chart, {
      layout: '1', symbol: `lab:${ticker}`, timeframe: velaPeriod, live: true, bars: 600, persist: false,
      providers: { lab: () => provider }, topbar: { left: ['style', 'indicators', 'undo-redo'] },
      theme: { background: dark ? '#111923' : '#f7f8fa', textColor: dark ? '#f0f4f8' : '#18212c', gridColor: dark ? '#354354' : '#d8dee7' },
    });
    try { TradeXFavBar.mount(workspace, chart); } catch (_) { /* optional drawing toolbar */ }
    workspace.chart.marks.defineGroup({ id: layer, label: '私人逐笔成交' });
    applyMarkers();
  }
  document.getElementById('market-controls').addEventListener('submit', (event) => {
    event.preventDefault();
    openMarket(contract.value.trim().toUpperCase(), period.value);
  });
  period.addEventListener('change', () => openMarket(contract.value.trim().toUpperCase(), period.value));
  openMarket('BTCUSDT', '1m');
})();
