/* Modified from TradeX's Vela workspace and browser candle adapter (AGPL-3.0-only). */
(() => {
  'use strict';
  VelaLab.registerLocale(VelaLab.zhHans);
  // The chart page carries the visible Vela project credit in its footer.
  VelaLab.registerRendererDefaults({ attribution: false });
  const drawingMessages = {
    'drawing.toolbar.group.patternsWavesHarmonics': '图表形态',
    'drawing.toolbar.section.patterns': '图表形态',
    'drawing.toolbar.section.elliottWaves': '艾略特波浪',
    'drawing.xabcd.label': 'XABCD 形态',
    'drawing.cypher.label': '赛福形态',
    'drawing.headshoulders.label': '头肩形态',
    'drawing.abcd.label': 'ABCD 形态',
    'drawing.trianglepattern.label': '三角形态',
    'drawing.threedrives.label': '三驱形态',
    'drawing.elliottimpulse.label': '艾略特脉冲波（1·2·3·4·5）',
    'drawing.elliottcorrection.label': '艾略特修正浪（A·B·C）',
    'drawing.elliotttriangle.label': '艾略特三角波（A·B·C·D·E）',
    'drawing.elliottdoublethree.label': '艾略特双重组合浪（W·X·Y）',
    'drawing.elliotttriplethree.label': '艾略特三重组合浪（W·X·Y·X·Z）',
    'drawing.elliott.degree': '级别',
    'drawing.elliott.degree.supermillennium': '超千年浪',
    'drawing.elliott.degree.millennium': '千年浪',
    'drawing.elliott.degree.submillennium': '次千年浪',
    'drawing.elliott.degree.grandSupercycle': '超级循环浪',
    'drawing.elliott.degree.supercycle': '大循环浪',
    'drawing.elliott.degree.cycle': '循环',
    'drawing.elliott.degree.primary': '主要',
    'drawing.elliott.degree.intermediate': '中浪',
    'drawing.elliott.degree.minor': '小浪',
    'drawing.elliott.degree.minute': '分钟',
    'drawing.elliott.degree.minuette': '微浪',
    'drawing.elliott.degree.subminuette': '次微浪',
    'drawing.elliott.degree.micro': '微小浪',
    'drawing.elliott.degree.submicro': '次微小浪',
    'drawing.elliott.degree.minuscule': '极小浪',
    'drawing.toolbar.section.analysis': '分析',
    'drawing.pricerange.label': '价格范围',
    'drawing.daterange.label': '日期范围',
    'drawing.datepricerange.label': '日期和价格范围',
  };
  const periods = window.WaveKBPeriods;
  const futureFeed = window.TXWebFeeds.feeds.binance, reference = window.WaveKBReferenceFeeds, dxy = window.WaveKBDxyFeed;
  const statusText = { loading: '正在加载历史行情', connecting: '正在连接行情', live: '实时行情',
    reference: '最近参考行情', polling: '定时更新行情', 'market-closed': '已休市 · 最近行情', reconnecting: '正在重新连接',
    stale: '行情暂未更新，正在重连', backfilling: '正在补齐断线行情', gap: '行情有缺口，正在重试', unavailable: '行情源暂不可用' };
  const chart = document.getElementById('chart');
  const status = document.getElementById('market-status');
  const latest = document.getElementById('market-latest');
  const venue = document.getElementById('market-venue');
  const choices = document.getElementById('fill-choices');
  const layer = 'wavekb-private-fills';
  const roleLabel = { open: '开', add: '+', reduce: '−', close: '平', reverse_open: '反' };
  const roleText = { open: '开仓', add: '加仓', reduce: '减仓', close: '平仓', reverse_open: '反手开仓' };
  let workspace, revision = 0, currentSymbol = '', markerSymbol = '', activeFills = [], shownFills = [], fillIndicator, paintTargets = [], firstHistoryMs = Infinity;
  let focusedRevision = 0, selectedMarket = null, stopSubscription;
  let liveState, readyScope = null, lastCaptured = '', chartLoad = Promise.resolve(), activePointer = null;
  let guestLayoutSymbol = '';
  const sessionLayouts = new Map();
  const periodMenu = window.WaveKBPeriodMenu.mount((interval) => openMarket(currentSymbol, interval));
  const controls = window.WaveKBMarketControls.mount((symbol) => openMarket(symbol, periodMenu.active));

  function containsTradeTime(bars, when) {
    let lo = 0, hi = bars.length;
    while (lo < hi) {
      const middle = (lo + hi) >>> 1;
      if (bars[middle].time <= when) lo = middle + 1;
      else hi = middle;
    }
    const open = bars[lo - 1]?.time;
    return open !== undefined && when < periods.shift(periodMenu.active, open / 1000) * 1000;
  }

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
          if (!containsTradeTime(args.bars, when)) continue;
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
      const step = periods.span(periodMenu.active, Date.now() / 1000) * 1000;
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

  function confirmPaneRemove(run) {
    const dialog = document.getElementById('pane-removal');
    if (dialog.open) return;
    dialog.returnValue = 'cancel';
    dialog.addEventListener('close', () => { if (dialog.returnValue === 'remove') run(); }, { once: true });
    dialog.showModal();
  }
  function synchronize() {
    if (!readyScope || !bridge.isCurrent(readyScope) || !liveState || activePointer !== null) return;
    const draft = liveState.capture();
    const fingerprint = draft ? JSON.stringify(draft) : 'invalid';
    if (fingerprint === lastCaptured) return;
    lastCaptured = fingerprint;
    bridge.publish(draft);
  }
  function activateScope(symbol) {
    readyScope = null;
    lastCaptured = '';
    chart.inert = true;
    bridge.openScope(symbol);
  }
  const bridge = window.WaveKBTradeBridge.start({
    market(value, lockSymbol) {
      controls.setLocked(lockSymbol);
      markerSymbol = lockSymbol ? value.symbol : '';
      if (currentSymbol !== value.symbol || periodMenu.active !== value.timeframe) openMarket(value.symbol, value.timeframe);
    },
    markers(value) { closeChoices(); activeFills = value; applyMarkers(); },
    enableSync() { if (liveState && currentSymbol) activateScope(currentSymbol); },
    resetSync() {
      readyScope = null; lastCaptured = '';
      liveState?.leave(currentSymbol, true);
      guestLayoutSymbol = currentSymbol;
      chart.inert = false;
    },
    restore(binding, document) {
      const load = chartLoad;
      void load.then(async () => {
        if (!bridge.isCurrent(binding) || binding.symbol !== currentSymbol || !liveState) return;
        const incomplete = await liveState.apply(binding.symbol, document);
        if (!bridge.isCurrent(binding) || binding.symbol !== currentSymbol) return;
        lastCaptured = JSON.stringify(liveState.capture());
        readyScope = binding;
        chart.inert = false;
        bridge.restored(binding, incomplete);
        applyMarkers();
      }).catch(() => {});
    },
  });
  chart.addEventListener('pointerdown', (event) => { activePointer = event.pointerId; }, true);
  function finishPointer(event) {
    if (event.pointerId !== activePointer) return;
    activePointer = null;
    queueMicrotask(synchronize);
  }
  window.addEventListener('pointerup', finishPointer, true);
  window.addEventListener('pointercancel', finishPointer, true);
  window.addEventListener('blur', () => { activePointer = null; });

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
    if (!Object.hasOwn(statusText, state)) return;
    status.dataset.state = state;
    const label = latest.dataset.candleTime ? statusText[state] :
      state === 'market-closed' ? '已休市 · 暂无报价' : state === 'reference' ? '正在等待参考行情' : statusText[state];
    if (status.textContent !== label) status.textContent = label;
  }
  const isFutures = (market) => market.source === 'binance_futures';
  const supports = (market, id) => isFutures(market) ? !!periods.get(id) :
    market.source === 'biquote' ? !!dxy?.supports(id) : !!reference?.supports(market.source, id);
  const hasVolume = (market) => market.source !== 'deriv' && market.source !== 'biquote';
  function readPrice(scope, bar, event) {
    if (scope.lastCandle > bar.time || (scope.lastCandle === bar.time && !event && latest.dataset.eventTime)) return;
    scope.lastCandle = bar.time;
    latest.textContent = bar.close.toLocaleString('en-US', { maximumFractionDigits: 12 }) + (scope.market.currency ? ' ' + scope.market.currency : '');
    latest.dataset.candleTime = String(bar.time);
    if (event) latest.dataset.eventTime = String(event); else latest.removeAttribute('data-event-time');
    latest.title = (event ? '行情时间：' : '最新 K 线开始：') + new Date(event || bar.time * 1000).toLocaleString('zh-CN');
    if (status.dataset.state === 'market-closed' || status.dataset.state === 'reference') show(status.dataset.state);
  }
  function openMarket(symbol, interval) {
    const market = controls.getMarket(symbol);
    if (!market || (markerSymbol && markerSymbol !== symbol)) return;
    if (!supports(market, interval)) interval = supports(market, '1m') ? '1m' : '1d';
    const config = periods.get(interval);
    if (!config || !supports(market, interval)) return;
    if (selectedMarket?.symbol === symbol && selectedMarket.interval === interval && status.dataset.state !== 'unavailable') return;
    const changedSymbol = currentSymbol !== symbol, privateSync = bridge.syncing();
    if (workspace && changedSymbol) {
      if (privateSync) {
        synchronize();
        // An out-of-contract document has no saved/parent draft to restore after a switch.
        if (lastCaptured === 'invalid') return;
        liveState?.leave(readyScope?.symbol === currentSymbol ? currentSymbol : '');
      } else {
        const loaded = guestLayoutSymbol === currentSymbol;
        if (loaded) {
          const layout = liveState?.capture();
          if (layout === null) return;
          if (layout) sessionLayouts.set(currentSymbol, layout);
        }
        liveState?.leave(loaded ? currentSymbol : '');
        guestLayoutSymbol = '';
      }
    }
    const version = ++revision;
    stopSubscription?.(); stopSubscription = undefined;
    closeChoices();
    currentSymbol = symbol;
    paintTargets = [];
    firstHistoryMs = Infinity;
    latest.textContent = market.currency ? '— ' + market.currency : '—';
    latest.title = '';
    venue.textContent = market.venue + (market.source === 'biquote' ? ' · 延迟未知' : '') + (hasVolume(market) ? '' : ' · 无成交量');
    latest.removeAttribute('data-candle-time');
    latest.removeAttribute('data-event-time');
    show('loading');
    controls.setMarket(symbol);
    periodMenu.setSupported((id) => supports(market, id));
    periodMenu.setActive(interval);
    const velaPeriod = config.vela;
    const chartSymbol = market.vela + ':' + market.chartTicker;
    const series = isFutures(market) ? periods.series(futureFeed, market.ticker, interval, async () => (await controls.marketInfo(symbol))?.onboardTime) :
      market.source === 'biquote' ? dxy.series(market, interval) : reference.series(market, interval);
    selectedMarket = { symbol, market, interval, velaPeriod, series, lastCandle: 0 };
    if (workspace) {
      const view = workspace.chart;
      const restoreGuest = !privateSync && guestLayoutSymbol !== symbol;
      if (changedSymbol) applyMarkers();
      if (restoreGuest) {
        // A period change can supersede an unfinished symbol restore. Keep the
        // original saved layout and give the latest chart load responsibility.
        if (!changedSymbol) liveState?.leave('');
        chart.inert = true;
      }
      chartLoad = view.setMarket({ symbol: chartSymbol, timeframe: velaPeriod }).then(async () => {
        if (version !== revision) return;
        if (restoreGuest && !bridge.syncing()) {
          await liveState?.apply(symbol, sessionLayouts.get(symbol) ?? null);
          if (version === revision && !bridge.syncing()) guestLayoutSymbol = symbol;
        }
        if (version === revision) applyMarkers();
      }).catch(() => { if (version === revision) show('unavailable'); });
      if (changedSymbol && privateSync) activateScope(symbol);
      else if (restoreGuest) void chartLoad.finally(() => { if (version === revision && !bridge.syncing()) chart.inert = false; });
      return;
    }

    const marketFor = (source, value, tf) => selectedMarket?.market.vela === source && selectedMarket.market.chartTicker === value
      && (tf === undefined || selectedMarket.velaPeriod === tf) ? selectedMarket : null;
    const toVela = ({ volume, ...bar }, spec) => ({ ...bar, time: bar.time * 1000, ...(hasVolume(spec) ? { volume } : {}) });
    const provider = (source) => ({
      async listSymbols() {
        if (selectedMarket?.market.vela !== source) return [];
        const { chartTicker, name, kind } = selectedMarket.market;
        return [{ ticker: chartTicker, description: name, type: kind }];
      },
      async getSymbolInfo(value) {
        const scope = marketFor(source, value);
        if (!scope) return undefined;
        const quote = await controls.marketInfo(scope.symbol);
        return { ticker: value, description: scope.market.name, mintick: quote?.tickSize, currency: scope.market.currency, type: scope.market.kind };
      },
      async getBars(value, tf, range = {}) {
        const scope = marketFor(source, value, tf), version = revision;
        if (!scope) return [];
        try {
          const rows = await scope.series.history(Math.min(range.limit || 600, 1500), range.to);
          if (version !== revision) return [];
          if (rows.length) {
            firstHistoryMs = Math.min(firstHistoryMs, rows[0].time * 1000);
            if (!isFutures(scope.market) && !range.to) {
              readPrice(scope, rows.at(-1));
              if (status.dataset.state === 'loading') show('reference');
            }
          }
          if (!rows.length && !range.to && !scope.lastCandle && status.dataset.state !== 'market-closed') show('unavailable');
          return rows.filter((row) => !range.from || row.time * 1000 >= range.from).map((bar) => toVela(bar, scope.market));
        } catch (error) {
          if (version === revision && !['live', 'market-closed'].includes(status.dataset.state)) show('unavailable');
          throw error;
        }
      },
      subscribe(value, tf, onBar) {
        const scope = marketFor(source, value, tf), version = revision;
        if (!scope) return () => {};
        const stop = scope.series.live((bar, event) => {
          if (version !== revision) return;
          onBar(toVela(bar, scope.market));
          if (event || !isFutures(scope.market)) readPrice(scope, bar, event);
        }, (state) => {
          if (version === revision && !(state === 'connecting' && !isFutures(scope.market) && scope.lastCandle)) show(state);
        });
        stopSubscription = stop;
        return () => { if (stopSubscription === stop) stopSubscription = undefined; stop(); };
      },
    });
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    workspace = new VelaLab.VelaWorkspace(chart, {
      layout: '1', symbol: chartSymbol, timeframe: velaPeriod, live: true, bars: 600, persist: false, watermark: false,
      locale: 'zh-Hans', messages: drawingMessages, marketControls: false,
      providers: Object.fromEntries(Object.values(window.WaveKBReferenceMarkets.sources).map(({ vela }) => [vela, () => provider(vela)])),
      topbar: { left: ['style', 'indicators', 'undo-redo'] },
      theme: { background: dark ? '#111923' : '#f7f8fa', textColor: dark ? '#f0f4f8' : '#18212c', gridColor: dark ? '#354354' : '#d8dee7' },
    });
    try { TradeXFavBar.mount(workspace, chart); } catch (_) { /* optional drawing toolbar */ }
    const history = workspace.active.history;
    liveState = window.WaveKBChartState.create(workspace.chart, confirmPaneRemove, history);
    guestLayoutSymbol = symbol;
    workspace.on('state:changed', synchronize);
    history.onChange(() => queueMicrotask(synchronize));
    for (const name of ['drawing:created','drawing:edited','drawing:removed','indicator:added','indicator:removed','indicator:inputs','indicator:visibility','pane:changed']) {
      workspace.chart.on(name, () => queueMicrotask(synchronize));
    }
    workspace.chart.marks.defineGroup({ id: layer, label: '私人逐笔成交' });
    applyMarkers();
  }
  openMarket('BTCUSDT', '1m');
})();
