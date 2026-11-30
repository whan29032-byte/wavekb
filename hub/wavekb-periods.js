/* WaveKB's read-only Binance USD-M chart periods. All times here are UTC seconds. */
(() => {
  'use strict';
  const { binanceBucket: bucket, binanceShift: advance } = window.TXWebFeeds;
  const groups = [
    ['分钟', [
      ['1m','1 分钟','1分','1','M1'], ['3m','3 分钟','3分','3','M3'], ['5m','5 分钟','5分','5','M5'],
      ['15m','15 分钟','15分','15','M15'], ['30m','30 分钟','30分','30','M30'], ['45m','45 分钟','45分','45','M45','M15',3],
    ]],
    ['小时', [
      ['1h','1 小时','1小时','60','H1'], ['2h','2 小时','2小时','120','H2'],
      ['3h','3 小时','3小时','180','H3','H1',3], ['4h','4 小时','4小时','240','H4'],
    ]],
    ['日、周、月', [
      ['1d','1 日','1日','1D','D1'], ['1w','1 周','1周','1W','W1'], ['1M','1 月','1月','1M','MN1'],
      ['3M','3 月','3月','3M','MN3','MN1',3], ['6M','6 月','6月','6M','MN6','MN1',6], ['12M','12 月','12月','12M','MN12','MN1',12],
    ]],
  ].map(([label, rows]) => ({ label, rows: rows.map(([id, label, short, vela, unit, source = unit, factor = 1]) =>
    ({ id, label, short, vela, unit, source, factor })) }));
  const periods = new Map(groups.flatMap(({ rows }) => rows.map((row) => [row.id, row])));
  const get = (id) => periods.get(id);
  const shift = (id, time, n) => advance(get(id)?.unit, time, n);
  const span = (id, time) => { const start = bucket(get(id)?.unit, time); return shift(id, start) - start; };

  function aggregate(parts, time) {
    return { time, open: parts[0].open, high: Math.max(...parts.map((row) => row.high)),
      low: Math.min(...parts.map((row) => row.low)), close: parts.at(-1).close, volume: parts.reduce((sum, row) => sum + row.volume, 0) };
  }
  function contiguous(parts, start, source) {
    return parts.every((row, i) => row.time === (i ? advance(source, parts[i - 1].time) : start));
  }
  function series(feed, ticker, id, listedAt) {
    const period = get(id);
    if (!period) throw new Error('unsupported chart period');
    const { unit, source, factor } = period;
    let highest = 0, liveBucket, constituents = new Map(), subscribed = false, firstListedBar;
    const bucketStart = (time) => firstListedBar && bucket(unit, firstListedBar) === time ? firstListedBar : time;
    return {
      async history(limit, toMs) {
        const cap = Math.min(1500, factor === 1 ? limit : limit * factor + factor);
        const [history, listing] = await Promise.all([
          feed.history(ticker, source, cap, toMs), factor > 1 ? listedAt?.() : undefined,
        ]);
        if (!history.length) return [];
        const newest = history.at(-1).time;
        if (factor === 1) { highest = Math.max(highest, newest); return history; }
        if (Number.isSafeInteger(listing) && listing > 0 && listing <= advance(source, newest)) firstListedBar = bucket(source, listing);
        const latestBucket = bucket(unit, newest), grouped = new Map();
        for (const row of history) {
          const time = bucket(unit, row.time);
          if (!grouped.has(time)) grouped.set(time, []);
          grouped.get(time).push(row);
        }
        // The most recent bucket may still be forming. Never create a closed OHLC bar across a hole.
        const output = [];
        for (const [time, parts] of grouped) {
          const complete = advance(source, parts.at(-1).time) === advance(unit, time);
          if (!contiguous(parts, bucketStart(time), source) || (time !== latestBucket && !complete)) continue;
          // Pagination can end mid-bucket even though this bar is already closed in the main chart.
          if (time === latestBucket && !complete && toMs && toMs < advance(unit, time) * 1000 - 1) continue;
          output.push(aggregate(parts, time));
        }
        if (!subscribed && newest >= highest) {
          highest = newest; liveBucket = latestBucket;
          constituents = new Map(grouped.get(latestBucket).map((row) => [row.time, row]));
        }
        return output.slice(-limit);
      },
      live(onBar, onStatus) {
        subscribed = true;
        if (factor === 1) return feed.live(ticker, source, onBar, onStatus, highest);
        return feed.live(ticker, source, (row, event) => {
          const time = bucket(unit, row.time);
          if (time !== liveBucket) { liveBucket = time; constituents.clear(); }
          constituents.set(row.time, row); // replace the live constituent; its volume is cumulative
          const parts = [...constituents.values()].sort((a, b) => a.time - b.time);
          if (contiguous(parts, bucketStart(time), source)) onBar(aggregate(parts, time), event);
        }, onStatus, highest);
      },
    };
  }
  window.WaveKBPeriods = { groups, get, series, shift, span };
})();
