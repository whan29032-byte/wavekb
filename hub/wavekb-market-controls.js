/* WaveKB standalone market controls. AGPL-3.0-only. */
(() => {
  'use strict';
  const contractCode = /^[A-Z0-9]{1,24}USDT$/;
  const perpetual = new Set(['PERPETUAL', 'TRADIFI_PERPETUAL']);
  const aliases = {
    BTC: ['比特币', 'Bitcoin'], ETH: ['以太坊', 'Ethereum'], SOL: ['Solana'],
    XAU: ['黄金', 'Gold'], XAG: ['白银', 'Silver'],
  };
  const groups = { all: '全部', crypto: '加密货币', index: '指数', forex: '外汇', commodity: '商品 / 贵金属', equity: '股票', other: '其他' };
  const shared = window.WaveKBReferenceMarkets;
  const sources = shared?.sources ?? { binance_futures: { label: '币安 · U 本位永续', vela: 'binance' } };
  const references = shared?.items ?? [];
  const referenceByKey = new Map(references.map((item) => [item.key, item]));
  const underlyingKinds = { COIN: 'crypto', COMMODITY: 'commodity', EQUITY: 'equity', STOCK: 'equity', INDEX: 'index', FOREX: 'forex' };
  const popular = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT'];
  const featured = ['BTCUSDT', 'DERIV:OTC_SPC', 'DERIV:OTC_NDX', 'BIQUOTE:DXY', 'DERIV:FRXEURUSD',
    'DERIV:FRXXAUUSD', 'DERIV:FRXXAGUSD', 'DERIV:FRXUSDJPY', 'ETHUSDT', 'BYBIT:BTCUSDT', 'OKX:BTC-USDT', 'COINBASE:BTC-USD', 'KRAKEN:XBTUSD', 'BINANCE_SPOT:BTCUSDT'];
  const watchKey = 'wavekb.market.watchlist.v1';
  const watchLimit = 24;
  const normalize = (query) => query.trim().toUpperCase().replace(/\.P$/, '').replace(/[\s/:&._-]+/g, '');
  const row = (symbol, base = symbol.slice(0, -4), kind = 'other') => ({
    symbol, base, kind, key: symbol, source: 'binance_futures', ticker: 'BINF_' + symbol, chartTicker: symbol, currency: 'USDT',
    name: aliases[base]?.[0] ?? base, aliases: aliases[base] ?? [], venue: sources.binance_futures.label, vela: 'binance',
  });

  function publicMarkets(binance) {
    return [...(binance.length ? binance : popular.map((symbol) => row(symbol, undefined, 'crypto'))), ...references];
  }

  function catalogFrom(response) {
    const seen = new Map();
    for (const item of Array.isArray(response?.symbols) ? response.symbols : []) {
      if (!item || typeof item.symbol !== 'string' || !contractCode.test(item.symbol) ||
          item.status !== 'TRADING' || !perpetual.has(item.contractType) ||
          item.quoteAsset !== 'USDT' || item.marginAsset !== 'USDT') continue;
      const base = item.symbol.slice(0, -4);
      const kind = Object.hasOwn(underlyingKinds, item.underlyingType) ? underlyingKinds[item.underlyingType] : 'other';
      const tick = Array.isArray(item.filters) && item.filters.find((filter) => filter?.filterType === 'PRICE_FILTER')?.tickSize;
      const tickSize = typeof tick === 'string' && /^\d+(?:\.\d+)?$/.test(tick) ? Number(tick) : NaN;
      const onboardTime = Number.isSafeInteger(item.onboardDate) && item.onboardDate > 0 ? Math.floor(item.onboardDate / 1000) : undefined;
      seen.set(item.symbol, { ...row(item.symbol, base, kind), onboardTime, ...(Number.isFinite(tickSize) && tickSize > 0 ? { tickSize } : {}) });
    }
    return [...seen.values()];
  }

  function findMarkets(catalog, query, filter = 'all', source = 'all') {
    const term = normalize(query);
    return catalog.flatMap((market) => {
      if (filter !== 'all' && market.kind !== filter) return [];
      if (source !== 'all' && market.source !== source) return [];
      if (!term) {
        const index = featured.indexOf(market.key);
        return [{ market, rank: index === -1 ? featured.length : index }];
      }
      const names = [market.symbol, market.base, market.name, market.key, ...(market.aliases ?? [])].filter(Boolean).map(normalize);
      const rank = names.includes(term) ? 0 : names.some((name) => name.startsWith(term)) ? 1 : names.some((name) => name.includes(term)) ? 2 : -1;
      return rank === -1 ? [] : [{ market, rank }];
    }).sort((a, b) => a.rank - b.rank || a.market.symbol.localeCompare(b.market.symbol)
      || (a.market.source === 'binance_futures' ? -1 : b.market.source === 'binance_futures' ? 1 : a.market.key.localeCompare(b.market.key)))
      .map(({ market }) => market);
  }

  function mount(onMarket) {
    const byId = (id) => document.getElementById(id);
    const trigger = byId('market-symbol'), dialog = byId('market-search'), query = byId('market-query');
    const chips = byId('market-filters'), results = byId('market-results'), searchStatus = byId('market-search-status');
    const sourceFilter = byId('market-source-filter');
    const watchlist = byId('watchlist'), watchToggle = byId('watchlist-toggle'), watchAdd = byId('watchlist-add');
    const watchRows = byId('watchlist-rows');
    let picked = '', locked = false, filter = 'all', catalogState = 'idle', catalogLoad;
    let catalog = publicMarkets([]);
    let watch = ['BTCUSDT', 'DERIV:OTC_SPC', 'DERIV:OTC_NDX', 'BIQUOTE:DXY', 'DERIV:FRXXAUUSD'].filter(validKey);
    function validKey(key) { return typeof key === 'string' && (contractCode.test(key) || referenceByKey.has(key)); }
    function getMarket(key) { return catalog.find((market) => market.key === key) ?? (contractCode.test(key) ? row(key) : undefined); }
    try {
      const stored = JSON.parse(localStorage.getItem(watchKey));
      if (Array.isArray(stored)) watch = [...new Set(stored.filter(validKey))].slice(0, watchLimit);
    } catch (_) { /* Watchlist remains usable if browser storage is unavailable. */ }

    const element = (tag, text, className) => {
      const node = document.createElement(tag);
      if (text != null) node.textContent = text;
      if (className) node.className = className;
      return node;
    };
    const button = (text, run, className) => {
      const node = element('button', text, className);
      node.type = 'button';
      node.addEventListener('click', run);
      return node;
    };
    function toggleWatch(code) {
      if (watch.includes(code)) watch = watch.filter((item) => item !== code);
      else if (watch.length < watchLimit) watch = [...watch, code];
      try { localStorage.setItem(watchKey, JSON.stringify(watch)); } catch (_) {}
      renderWatch();
    }
    for (const [key, metadata] of Object.entries(sources)) {
      const option = element('option', metadata.label);
      option.value = key; sourceFilter.append(option);
    }
    function pick(code) {
      if (locked || !validKey(code)) return;
      if (dialog.open) dialog.close();
      if (window.matchMedia('(max-width: 660px)').matches) setWatchOpen(false);
      onMarket(code);
    }
    function makeMarketRow(market, inWatch) {
      const node = element('div', null, 'market-row');
      const select = button(null, () => pick(market.key), 'market-row-select');
      select.disabled = locked || (inWatch && catalogState === 'ready' && !catalog.some(({ key }) => key === market.key));
      if (market.key === picked) select.setAttribute('aria-current', 'true');
      select.append(element('strong', market.symbol), element('span', `${market.name} · ${groups[market.kind]}`, 'market-row-detail'),
        element('span', market.venue, 'market-source-badge'));
      const mark = button(null, () => {
        toggleWatch(market.key);
        if (!inWatch) paintMark();
      }, 'market-row-mark');
      function paintMark() {
        const saved = watch.includes(market.key);
        const label = inWatch ? '移除' : saved ? '已自选' : '加自选';
        mark.textContent = label;
        mark.title = saved ? '移出自选' : watch.length >= watchLimit ? `自选最多 ${watchLimit} 项` : '加入自选';
        mark.setAttribute('aria-label', `${mark.title}：${market.symbol} · ${market.venue}`);
        mark.setAttribute('aria-pressed', String(saved));
      }
      paintMark();
      node.append(select, mark);
      return node;
    }
    function renderWatch() {
      watchRows.replaceChildren();
      if (!watch.length) {
        watchRows.append(element('p', '还没有自选商品。', 'market-empty'));
        return;
      }
      for (const key of watch) {
        const market = getMarket(key);
        if (market) watchRows.append(makeMarketRow(market, true));
      }
    }
    function setWatchOpen(open) {
      watchlist.hidden = !open;
      watchToggle.setAttribute('aria-expanded', String(open));
      if (open) { renderWatch(); void loadCatalog(); }
    }
    function renderResults() {
      const matched = findMarkets(catalog, query.value, filter, sourceFilter.value);
      const limit = 60;
      results.replaceChildren(...matched.slice(0, limit).map((market) => makeMarketRow(market, false)));
      if (!matched.length) results.append(element('p', '没有匹配的商品；可切换分类、来源或关键词。', 'market-empty'));
      const suffix = catalogState === 'loading' ? ' · 正在刷新币安合约目录' :
        catalogState === 'offline' ? ' · 完整币安合约目录暂不可用，其他来源不受影响' : '';
      searchStatus.textContent = `${matched.length} 个结果${matched.length > limit ? ' · 请按代码搜索更多' : ''}${suffix}`;
    }
    function renderFilters() {
      chips.replaceChildren();
      for (const [key, name] of Object.entries(groups)) {
        if (key !== 'all' && !catalog.some((item) => item.kind === key)) continue;
        const chip = button(name, () => {
          filter = key;
          for (const control of chips.children) control.setAttribute('aria-pressed', String(control === chip));
          renderResults();
        });
        chip.setAttribute('aria-pressed', String(filter === key));
        chips.append(chip);
      }
    }
    async function loadCatalog() {
      if (catalogState === 'ready') return;
      if (catalogLoad) return catalogLoad;
      catalogState = 'loading';
      if (dialog.open) renderResults();
      catalogLoad = (async () => {
        try {
          const response = await fetch('https://fapi.binance.com/fapi/v1/exchangeInfo', {
            credentials: 'omit', signal: window.AbortSignal?.timeout?.(8000),
          });
          if (!response.ok) throw new Error('Market catalog unavailable');
          const data = catalogFrom(await response.json());
          if (!data.length) throw new Error('Market catalog empty');
          catalog = publicMarkets(data);
          catalogState = 'ready';
        } catch (_) {
          catalogState = 'offline';
        }
        if (dialog.open) { renderFilters(); renderResults(); }
        if (!watchlist.hidden) renderWatch();
      })().finally(() => { catalogLoad = undefined; });
      return catalogLoad;
    }
    function openSearch() {
      if (locked || dialog.open) return;
      filter = 'all'; sourceFilter.value = 'all'; query.value = '';
      renderFilters(); renderResults();
      dialog.showModal();
      query.focus();
      void loadCatalog();
    }
    trigger.addEventListener('click', openSearch);
    watchAdd.addEventListener('click', openSearch);
    byId('market-search-close').addEventListener('click', () => dialog.close());
    watchToggle.addEventListener('click', () => setWatchOpen(watchlist.hidden));
    query.addEventListener('input', renderResults);
    sourceFilter.addEventListener('change', renderResults);
    query.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      const term = normalize(query.value);
      const matches = findMarkets(catalog, query.value, filter, sourceFilter.value);
      const exact = matches.filter((market) => [market.key, market.symbol, market.name, ...market.aliases].some((value) => normalize(value) === term));
      const chosen = exact.length === 1 ? exact[0] : matches.length === 1 ? matches[0] : null;
      if (chosen && term) {
        event.preventDefault();
        pick(chosen.key);
      }
    });
    return {
      getMarket,
      async marketInfo(key) { if (contractCode.test(key)) await loadCatalog(); return getMarket(key); },
      setMarket(key) {
        const market = getMarket(key);
        if (!market) return;
        picked = key;
        trigger.textContent = market.symbol;
        trigger.setAttribute('aria-label', locked ? `当前复盘合约 ${market.symbol}` : `搜索商品代码，当前 ${market.symbol}`);
        if (!watchlist.hidden) renderWatch();
      },
      setLocked(value) {
        locked = value;
        trigger.disabled = watchAdd.disabled = value;
        trigger.title = value ? '复盘图表与当前成交的合约绑定' : '搜索商品代码';
        const symbol = getMarket(picked)?.symbol ?? '';
        trigger.setAttribute('aria-label', value ? `当前复盘合约 ${symbol}` : `搜索商品代码，当前 ${symbol}`);
        if (value && dialog.open) dialog.close();
        if (!watchlist.hidden) renderWatch();
      },
    };
  }

  window.WaveKBMarketControls = { catalogFrom, publicMarkets, findMarkets, mount };
})();
