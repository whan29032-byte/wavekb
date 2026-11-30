/* Narrow WaveKB chart-state adapter for the pinned Vela 0.9.3 workspace. AGPL-3.0-only. */
(() => {
  'use strict';
  const schema = 'wavekb-live-chart-v1';
  const pointCounts = {
    trendline: 2, ray: 2, extendedline: 2, hline: 1, hray: 1, vline: 1, crossline: 1, infoline: 2, trendangle: 2,
    fibretracement: 2, fibextension: 2, fibextensiontrend: 3, fibfan: 2, fibtimezones: 2, fibchannel: 3,
    fibspeedfan: 2, trendfibtime: 3, fibcircles: 2, fibarcs: 2, fibwedge: 3, fibspiral: 2,
    pricerange: 2, daterange: 2, datepricerange: 2,
    elliottimpulse: 6, elliottcorrection: 4, elliotttriangle: 6, elliottdoublethree: 4, elliotttriplethree: 6,
  };
  const degrees = new Set('supermillennium millennium submillennium grand-supercycle supercycle cycle primary intermediate minor minute minuette subminuette micro submicro minuscule'.split(' '));
  const studies = new Set('volume vpvr sma ema moving-average rma zlema vidya ma-envelope lsma linear-regression-slope bollinger-bands percent-b bandwidth keltner-channels donchian-channels chandelier-exit chande-kroll-stop supertrend williams-alligator gator-oscillator rsi stochastic stochastic-rsi macd ppo awesome-oscillator commodity-channel-index williams-percent-r chande-momentum-oscillator connors-rsi fisher-transform trix true-strength-index smi-ergodic schaff-trend-cycle know-sure-thing coppock-curve detrended-price-oscillator rate-of-change ultimate-oscillator relative-vigor-index relative-volatility-index balance-of-power elder-ray ttm-squeeze aroon average-directional-index vortex-indicator average-true-range historical-volatility chaikin-volatility mass-index standard-deviation ulcer-index choppiness-index on-balance-volume accumulation-distribution chaikin-money-flow chaikin-oscillator ease-of-movement force-index klinger-oscillator money-flow-index negative-volume-index positive-volume-index price-volume-trend volume-oscillator pvo volume-flow-indicator intraday-intensity parabolic-sar vwap pivot-points 52-week-high-low zigzag williams-fractal'.split(' '));
  const styleFields = ['lineColor', 'lineWidth', 'lineStyle', 'fillColor', 'fillOpacity', 'arrowLeft', 'arrowRight', 'extendLeft', 'extendRight'];
  const fibFields = ['levels', 'numbersSize', 'labelsSize'];
  const fibLabels = ['showRatios', 'showPrices', 'labelSide', 'background'];
  const measurement = new Set(['pricerange','daterange','datepricerange']);
  const measurementSizes = ['small','normal','large','huge'];
  const bands = new Set(['s', '1', '5', '15', '60', '240', 'D', 'W', 'M']);
  const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const id = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value);
  const keys = (value, names) => record(value) && Object.keys(value).every((key) => names.includes(key));
  const pick = (value, names) => Object.fromEntries(names.filter((key) => value && Object.hasOwn(value, key)).map((key) => [key, value[key]]));
  const privateDrawing = ({ type }) => Object.hasOwn(pointCounts, type);
  const nativeStudy = ({ nativeType }) => studies.has(nativeType);
  const scalar = (value) => typeof value === 'number' ? Number.isFinite(value) && Math.abs(value) <= 1e9
    : typeof value === 'boolean' || (typeof value === 'string' && value.length <= 128);
  const inputKey = (key) => /^[A-Za-z0-9_]{1,50}$/.test(key) && !['__proto__', 'constructor', 'prototype'].includes(key);
  const styleValue = (key, value) => {
    if (key.endsWith('Color')) return typeof value === 'string' && /^(?:#[\da-f]{3,8}|transparent|rgba?\([0-9.,\s]+\))$/i.test(value) && value.length <= 64;
    if (key === 'lineStyle') return ['solid', 'dashed', 'dotted'].includes(value);
    if (key === 'lineWidth') return Number.isFinite(value) && value >= 0.5 && value <= 16;
    if (key === 'fillOpacity') return Number.isFinite(value) && value >= 0 && value <= 1;
    return typeof value === 'boolean';
  };
  function isAnchor(point, main) {
    return keys(point, ['time', 'price']) && Number.isSafeInteger(point.time) && point.time >= 0 && point.time <= 8.64e15
      && Number.isFinite(point.price) && Math.abs(point.price) <= 1e20 && (!main || point.price > 0);
  }
  function propFields(type) {
    if (type.startsWith('elliott')) return ['waveDegree'];
    if (measurement.has(type)) return ['labelColor','labelSize', ...(type === 'datepricerange' ? ['showDate','showPrice'] : [])];
    if (type === 'fibretracement') return [...fibFields, ...fibLabels, 'reverse'];
    if (type === 'fibextension') return [...fibFields, ...fibLabels];
    return type !== 'fibspiral' && (type.startsWith('fib') || type === 'trendfibtime') ? fibFields : [];
  }
  function validProps(type, props) {
    return keys(props, propFields(type)) && Object.entries(props).every(([key, value]) => {
      if (key === 'waveDegree') return degrees.has(value);
      if (key === 'levels') return Array.isArray(value) && value.length <= 80 && value.every((level) => keys(level, ['ratio', 'color', 'enabled'])
        && Number.isFinite(level.ratio) && Math.abs(level.ratio) <= 1e6 && styleValue('lineColor', level.color) && typeof level.enabled === 'boolean');
      if (key === 'labelSide') return value === 'left' || value === 'right';
      if (key === 'labelColor') return styleValue(key, value);
      if (key === 'labelSize') return measurementSizes.includes(value);
      if (key.endsWith('Size')) return ['tiny','small','normal','large','huge','auto'].includes(value);
      return typeof value === 'boolean';
    });
  }
  function valid(value) {
    if (!keys(value, ['schema','panes','drawings','indicators']) || value.schema !== schema
      || !Array.isArray(value.panes) || value.panes.length > 32 || !value.panes.every((pane) => id(pane) && pane !== 'price')
      || new Set(value.panes).size !== value.panes.length
      || !Array.isArray(value.drawings) || value.drawings.length > 100 || !Array.isArray(value.indicators) || value.indicators.length > 32) return false;
    const panes = new Set(['price', ...value.panes]), drawingIds = new Set(), studyIds = new Set(), single = new Set();
    for (const row of value.drawings) {
      if (!keys(row, ['id','type','pane','anchors','style','locked','visible','zIndex','props','showOn'])
        || !id(row.id) || drawingIds.has(row.id) || !privateDrawing(row) || !panes.has(row.pane)
        || !Array.isArray(row.anchors) || row.anchors.length !== pointCounts[row.type] || !row.anchors.every((point) => isAnchor(point, row.pane === 'price'))
        || !keys(row.style, styleFields) || !Object.entries(row.style).every(([key, field]) => styleValue(key, field))
        || !Number.isFinite(row.zIndex) || Math.abs(row.zIndex) > 1e6 || typeof row.locked !== 'boolean' || typeof row.visible !== 'boolean'
        || (row.props !== undefined && !validProps(row.type, row.props))
        || (row.showOn !== undefined && (!Array.isArray(row.showOn) || row.showOn.length > bands.size || !row.showOn.every((band) => bands.has(band))))) return false;
      drawingIds.add(row.id);
    }
    for (const row of value.indicators) {
      if (!keys(row, ['id','type','pane','ownScale','visible','inputs']) || !id(row.id) || studyIds.has(row.id) || !panes.has(row.pane)
        || !studies.has(row.type) || typeof row.ownScale !== 'boolean' || typeof row.visible !== 'boolean'
        || !record(row.inputs) || Object.keys(row.inputs).length > 32 || !Object.entries(row.inputs).every(([key, field]) => inputKey(key) && scalar(field))) return false;
      studyIds.add(row.id);
      if (row.type === 'volume' || row.type === 'vpvr') { if (single.has(row.type)) return false; single.add(row.type); }
    }
    return new TextEncoder().encode(JSON.stringify(value)).length <= 256 * 1024;
  }

  const generate = (prefix) => prefix + crypto.randomUUID();
  const empty = () => ({ schema, panes: [], drawings: [], indicators: [] });
  function create(view, ask, history) {
    const runtimePanes = new Map([['price', 'price']]);
    const runtimeStudies = new Map(), runtimeDrawings = new Map(), session = new Map();
    let scope = '', busy = 0, generation = 0, dormant = empty(), draftPane = null;
    const all = () => view.drawings.toJSON().drawings;
    const suppress = (task) => { busy++; try { return task(); } finally { busy--; } };
    // Vela maintains a distinct workspace Undo/Redo stack in addition to drawings.fromJSON's stack.
    function isolateHistory(task) {
      if (!history?.silently) return suppress(task);
      let result;
      history.silently(() => { result = suppress(task); });
      return result;
    }
    function resetHistory() {
      if (!Array.isArray(history?.undoStack) || !Array.isArray(history?.redoStack)) return;
      history.undoStack.length = 0;
      history.redoStack.length = 0;
      history.notify();
    }
    view.on?.('drawing:draft', ({ doc }) => { draftPane = doc?.paneId ?? null; });
    view.on?.('drawing:created', () => { draftPane = null; });
    function track(map, native, prefix) {
      if (!map.has(native)) map.set(native, generate(prefix));
      return map.get(native);
    }
    const paneKey = (native) => track(runtimePanes, native, 'p-');
    const drawingKey = (native) => id(native) ? native : track(runtimeDrawings, native, 'd-');
    const paneAt = (handleId) => view.panes.list().find((pane) => pane.indicators.some((entry) => entry.id === handleId));
    const nativePanes = () => view.panes.list().sort((a, b) => a.order - b.order);

    function remember(symbol) {
      if (!symbol) return;
      const keep = { local: [], labels: new Map() };
      for (const item of all()) {
        const pane = paneKey(item.paneId);
        if (!privateDrawing(item)) keep.local.push({ item, pane });
        else if (item.text !== undefined) keep.labels.set(drawingKey(item.id), item.text);
      }
      session.set(symbol, keep);
      if (session.size > 64) session.delete(session.keys().next().value);
    }
    function clear() {
      if (draftPane !== null) view.drawings.setTool(null);
      draftPane = null;
      view.drawings.fromJSON({ version: 1, drawings: [] });
      for (const handle of view.indicators().filter(nativeStudy)) handle.remove();
      runtimePanes.clear(); runtimePanes.set('price', 'price');
      runtimeStudies.clear(); runtimeDrawings.clear();
    }
    function leave(symbol = scope, reset = false) {
      if (reset) session.clear();
      else remember(symbol);
      generation++;
      isolateHistory(clear);
      resetHistory();
      dormant = empty();
      scope = '';
    }
    function capture() {
      const document = empty();
      const source = nativePanes();
      const handles = new Map(view.indicators().filter(nativeStudy).map((handle) => [handle.id, handle]));
      const tracked = new Set();
      for (const pane of source) {
        const active = pane.indicators.filter((entry) => handles.has(entry.id));
        if (pane.id !== 'price' && !active.length && !all().some((drawing) => drawing.paneId === pane.id && privateDrawing(drawing))) continue;
        const paneId = paneKey(pane.id);
        if (pane.id !== 'price') document.panes.push(paneId);
        tracked.add(paneId);
        for (const item of active) {
          const handle = handles.get(item.id);
          const inputs = handle.inputValues();
          document.indicators.push({
            id: track(runtimeStudies, handle.id, 'i-'), type: handle.nativeType, pane: paneId,
            ownScale: item.ownScale === true, visible: handle.visible !== false,
            inputs: Object.fromEntries(Object.entries(inputs).filter(([key]) => inputKey(key))),
          });
        }
      }
      for (const item of all()) {
        if (!privateDrawing(item) || item.anchors?.length !== pointCounts[item.type]) continue;
        const pane = paneKey(item.paneId);
        if (pane !== 'price' && !tracked.has(pane)) continue;
        const props = pick(item.props, propFields(item.type));
        if (measurement.has(item.type)) {
          if (styleValue('labelColor', item.text?.color)) props.labelColor = item.text.color;
          if (measurementSizes.includes(item.text?.size)) props.labelSize = item.text.size;
        }
        if (Array.isArray(props.levels)) props.levels = props.levels.map((level) => pick(level, ['ratio','color','enabled']));
        document.drawings.push({ id: drawingKey(item.id), type: item.type, pane, anchors: item.anchors.map(({ time, price }) => ({ time: Math.round(time), price })),
          style: pick(item.style, styleFields), locked: item.locked === true, visible: item.visible !== false, zIndex: item.zIndex ?? 0,
          ...(Object.keys(props).length ? { props } : {}), ...(Array.isArray(item.showOn) ? { showOn: item.showOn } : {}) });
      }
      for (const pane of dormant.panes) if (!document.panes.includes(pane)) document.panes.push(pane);
      document.indicators.push(...dormant.indicators);
      document.drawings.push(...dormant.drawings);
      return valid(document) ? document : null;
    }
    function ownScale(handle, paneId, expected) {
      if ((paneAt(handle.id)?.indicators.find(({ id: nativeId }) => nativeId === handle.id)?.ownScale === true) === expected) return true;
      const engine = view.orchestrator, item = engine?.registry?.get(handle.id);
      if (!item?.model || !item.renderHandle || !engine.renderer?.setIndicatorPane) return false;
      item.model.ownScale = expected;
      engine.renderer.setIndicatorPane(item.renderHandle, paneId, { ownScale: expected });
      return true;
    }
    function mounted(handle) {
      if (!handle || !handle.id || paneAt(handle.id) || typeof handle.on !== 'function') return Promise.resolve();
      return new Promise((resolve) => {
        const finish = () => { clearTimeout(timer); offReady(); offError(); resolve(); };
        const timer = setTimeout(finish, 6000);
        const offReady = handle.on('ready', finish);
        const offError = handle.on('error', finish);
      });
    }
    async function apply(symbol, document) {
      if (document !== null && !valid(document)) throw new Error('invalid private chart document');
      if (scope === symbol) remember(symbol);
      else if (scope) leave();
      scope = symbol;
      const transition = ++generation;
      const desired = document ?? empty();
      const preparing = isolateHistory(() => {
        clear();
        resetHistory();
        dormant = empty();
        return desired.indicators.map((entry) => {
          try { return { entry, handle: view.addNativeIndicator(entry.type, { inputs: entry.inputs }) }; }
          catch { return { entry, handle: null }; }
        });
      });
      await Promise.all(preparing.map(({ handle }) => mounted(handle)));
      if (transition !== generation) return true;
      return isolateHistory(() => {
        const keep = session.get(symbol);
        const reverse = new Map([['price', 'price']]), failedPanes = new Set();
        for (const { entry, handle } of preparing) {
          try {
            if (!handle?.id || handle.nativeType !== entry.type) throw new Error('unavailable study');
            let at = paneAt(handle.id);
            const target = reverse.get(entry.pane);
            if (target && at?.id !== target) handle.moveTo(target === 'price' ? 'price' : { pane: target });
            else if (!target && (!at || at.id === 'price' || runtimePanes.has(at.id))) handle.moveTo({ newPane: true });
            at = paneAt(handle.id);
            if (!at || (target && at.id !== target) || (!target && at.id === 'price') || !ownScale(handle, at.id, entry.ownScale)) throw new Error('unavailable study pane');
            reverse.set(entry.pane, at.id);
            runtimePanes.set(at.id, entry.pane);
            runtimeStudies.set(handle.id, entry.id);
            handle.setVisible(entry.visible);
          } catch {
            handle?.remove?.();
            if (entry.pane !== 'price') failedPanes.add(entry.pane);
            dormant.indicators.push(entry);
          }
        }
        desired.panes.forEach((pane, index) => {
          const native = reverse.get(pane);
          if (!native) return;
          let actual = nativePanes().filter(({ kind }) => kind === 'study').findIndex(({ id }) => id === native);
          const next = desired.panes.slice(0, index).filter((key) => reverse.has(key)).length;
          while (actual > next) {
            view.panes.move(native, 'up');
            const moved = nativePanes().filter(({ kind }) => kind === 'study').findIndex(({ id }) => id === native);
            if (moved < 0 || moved >= actual) break;
            actual = moved;
          }
        });
        const restored = [];
        for (const entry of desired.drawings) {
          const paneId = reverse.get(entry.pane);
          if (!paneId || failedPanes.has(entry.pane)) { dormant.drawings.push(entry); continue; }
          const { pane, ...item } = entry;
          let text = keep?.labels.get(item.id);
          if (measurement.has(item.type) && item.props) {
            const { labelColor, labelSize, ...props } = item.props;
            if (labelColor !== undefined || labelSize !== undefined) {
              text = { ...text, ...(labelColor === undefined ? {} : { color: labelColor }), ...(labelSize === undefined ? {} : { size: labelSize }) };
            }
            item.props = props;
          }
          restored.push({ ...item, paneId, createdAt: Date.now(), ...(text === undefined ? {} : { text }) });
        }
        for (const item of keep?.local ?? []) if (reverse.has(item.pane)) {
          restored.push({ ...item.item, paneId: reverse.get(item.pane) });
        }
        dormant.panes = desired.panes.filter((pane) => !reverse.has(pane));
        view.drawings.fromJSON({ version: 1, drawings: restored });
        return dormant.indicators.length > 0 || dormant.drawings.length > 0 || dormant.panes.length > 0;
      });
    }

    // These pinned orchestrator entry points serve the pane menu, indicator legend and public pane API.
    const engine = view.orchestrator;
    function guard(paneId, operation) {
      if (busy || !paneId || paneId === 'price' || (draftPane !== paneId && !all().some((item) => item.paneId === paneId))) return operation();
      const state = generation;
      ask(() => {
        if (generation !== state) return;
        suppress(() => {
          if (draftPane === paneId) { view.drawings.setTool(null); draftPane = null; }
          operation();
          const left = all();
          if (left.some((item) => item.paneId === paneId)) view.drawings.fromJSON({
            version: 1, drawings: left.filter((item) => item.paneId !== paneId),
          });
        });
      });
    }
    if (engine?.removeIndicator && engine?.moveIndicator && engine?.removePaneAndIndicators) {
      const remove = engine.removeIndicator.bind(engine), move = engine.moveIndicator.bind(engine), removePane = engine.removePaneAndIndicators.bind(engine);
      engine.removeIndicator = (indicatorId, ...rest) => {
        const before = paneAt(indicatorId);
        return guard(before?.indicators.length === 1 ? before.id : null, () => remove(indicatorId, ...rest));
      };
      engine.moveIndicator = (indicatorId, target, ...rest) => {
        const before = paneAt(indicatorId);
        const next = target === 'price' ? 'price' : target?.pane;
        return guard(before?.indicators.length === 1 && before.id !== next ? before.id : null, () => move(indicatorId, target, ...rest));
      };
      engine.removePaneAndIndicators = (pane, ...rest) => guard(pane, () => removePane(pane, ...rest));
    }
    return { capture, apply, leave };
  }
  window.WaveKBChartState = { create, valid, points: Object.freeze(pointCounts) };
})();
