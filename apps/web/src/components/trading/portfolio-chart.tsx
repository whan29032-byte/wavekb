"use client";

import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { CaretDown } from "@phosphor-icons/react";
import type { TradingWorkbenchView } from "@/lib/trading/workbench-repository";
import { dollars, tone } from "./amounts";
import styles from "./portfolio-chart.module.css";

type Series = TradingWorkbenchView["series"];
type Field = "cumulative_profit_usd" | "equity_usd";
const choices: Record<Field, string> = { cumulative_profit_usd: "累计净盈利", equity_usd: "合并权益" };
const axis = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2, notation: "compact" });

function plot(series: Series, field: Field) {
  const samples = series.map((point) => {
    const value = point[field]?.trim();
    return { at: Date.parse(point.at), value: value && Number.isFinite(Number(value)) ? Number(value) : null };
  });
  const valid = samples.flatMap(p => p.value === null ? [] : [p.value]);
  if (!valid.length) return null;
  const low = Math.min(...valid);
  const high = Math.max(...valid);
  const target = Math.max(Number.EPSILON, low === high ? Math.max(.01, Math.abs(low) * .01) : (high - low) / 4);
  const unit = 10 ** Math.floor(Math.log10(target));
  const step = ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(n => n * unit >= target) ?? 10) * unit;
  const bottom = Math.floor(low / step) - (low === high ? 2 : 0);
  const intervals = low === high ? 4 : Math.max(1, Math.ceil(high / step) - bottom);
  const floor = bottom * step;
  const ceiling = (bottom + intervals) * step;
  const ticks = Array.from({ length: intervals + 1 }, (_, i) => (bottom + intervals - i) * step);
  const labels = ticks.map(n => axis.format(n));
  const tickLabels = new Set(labels).size === labels.length ? labels : ticks.map(n =>
    n.toLocaleString("zh-CN", { maximumFractionDigits: Math.min(16, Math.max(0, 1 - Math.floor(Math.log10(step)))) }));
  const start = samples[0].at;
  const duration = samples[samples.length - 1].at - start;
  const y = (value: number) => (ceiling - value) / (ceiling - floor) * 100;
  const points = samples.map(p => ({
    x: duration > 0 ? (p.at - start) / duration * 100 : 50,
    y: p.value === null ? null : y(p.value),
  }));
  const runs: Array<Array<{ x: number; y: number }>> = [];
  let run: typeof runs[number] = [];
  for (const point of points) {
    if (point.y === null) { run = []; continue; }
    if (!run.length) runs.push(run);
    run.push({ x: point.x, y: point.y });
  }
  return { points, runs, tickLabels, zero: y(0), missing: samples.length - valid.length };
}

export function PortfolioChart({ series, timezone }: Pick<TradingWorkbenchView, "series" | "timezone">) {
  const gradient = useId();
  const [field, setField] = useState<Field>("cumulative_profit_usd");
  const [position, setPosition] = useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const data = useMemo(() => series.filter(p => Number.isFinite(Date.parse(p.at))).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)), [series]);
  const chart = useMemo(() => plot(data, field), [data, field]);
  const last = data.length - 1;
  const index = Math.min(position ?? last, last);
  const current = data[index];
  const marker = chart?.points[index];
  const isProfit = field === "cumulative_profit_usd";
  const amount = current && chart ? dollars(current[field], isProfit) : "—";
  const date = useMemo(() => new Intl.DateTimeFormat("zh-CN", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }), [timezone]);
  const tick = useMemo(() => new Intl.DateTimeFormat("zh-CN", { timeZone: timezone, month: "2-digit", day: "2-digit",
    ...(last > 0 && Date.parse(data[last].at) - Date.parse(data[0].at) < 86400000 ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }), [timezone, last, data]);
  function choose(event: PointerEvent<HTMLDivElement>) {
    if (!chart || last < 1) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 100;
    setPosition(chart.points.reduce((best, point, i) =>
      Math.abs(point.x - x) < Math.abs(chart.points[best].x - x) ? i : best, 0));
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const next: Record<string, number> = {
      ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1,
      Home: 0, End: last, PageUp: index + 10, PageDown: index - 10,
    };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    setPosition(Math.max(0, Math.min(last, next[event.key])));
  }
  return <section className={styles.panel} aria-label="合并权益与累计净盈利">
    <header>
      <h2>账户走势</h2>
      <div role="group" aria-label="图表指标">
        {(Object.keys(choices) as Field[]).map(key => (
          <button type="button" key={key} aria-pressed={field === key} onClick={() => setField(key)}>{choices[key]}</button>
        ))}
      </div>
    </header>
    {chart && current && marker ? <>
      <div className={styles.readout}>
        <strong data-tone={isProfit ? tone(current[field]) : undefined}>{amount}</strong>
        <time dateTime={current.at}>{date.format(new Date(current.at))}</time>
        {last > 0 && <button type="button" style={{ visibility: index === last ? "hidden" : "visible" }}
          onClick={() => setPosition(null)}>回到最新</button>}
      </div>
      <div className={styles.chart}>
        <div className={styles.axis} aria-hidden>{chart.tickLabels.map((label, i) =>
          <span key={i}>{label}</span>)}</div>
        <div className={styles.plot} role="slider" tabIndex={0} aria-label={choices[field] + "快照"}
          aria-valuemin={0} aria-valuemax={last} aria-valuenow={index} aria-valuetext={`${date.format(new Date(current.at))}，${amount === "—" ? "缺少估值" : amount}`}
          onKeyDown={navigate} onPointerDown={choose} onPointerMove={e => { if (e.pointerType !== "touch" || e.buttons) choose(e); }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <defs><linearGradient id={gradient} x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".2" /><stop offset="100%" stopColor="currentColor" stopOpacity=".015" />
            </linearGradient></defs>
            {chart.tickLabels.map((_, i) => {
              const y = i * 100 / (chart.tickLabels.length - 1);
              return <line key={i} x1={0} x2={100} y1={y} y2={y} className={styles.grid} />;
            })}
            {chart.zero >= 0 && chart.zero <= 100 && <line x1={0} x2={100} y1={chart.zero} y2={chart.zero} className={styles.zero} />}
            {chart.runs.map((run, i) => {
              const first = run[0].x;
              const path = "M" + run.map(p => `${p.x},${p.y}`).join(" L");
              return <g key={i}>
                <path d={`${path} L${run[run.length - 1].x},100 L${first},100 Z`} fill={`url(#${gradient})`} />
                <path d={path + (run.length === 1 ? " l0,0" : "")} fill="none" stroke="currentColor"
                  strokeLinecap="round" strokeLinejoin="round" strokeWidth={run.length === 1 ? 6 : 2.4} vectorEffect="non-scaling-stroke" />
              </g>;
            })}
          </svg>
          <span className={styles.cursor} style={{ left: marker.x + "%" }} aria-hidden>
            {marker.y !== null && <i style={{ top: marker.y + "%" }} />}
          </span>
        </div>
        <div aria-hidden className={styles.dates}>
          <span>{tick.format(new Date(data[0].at))}</span>
          {last > 0 && <span>{tick.format(new Date(data[last].at))}</span>}
        </div>
      </div>
      <p className={styles.help}>USD · {timezone} · {data.length} 个快照{chart.missing > 0 && `，${chart.missing} 个缺少估值，曲线留空`}</p>
    </> : <p className={styles.empty}>{data.length ? "当前指标没有可用估值，可切换指标查看。" : "当前范围暂无权益快照。"}</p>}
    {data.length > 0 && <details className={styles.history} onToggle={e => setHistoryOpen(e.currentTarget.open)}>
      <summary>快照明细<CaretDown size={15} aria-hidden /></summary>
      {historyOpen && <div tabIndex={0} role="region" aria-label="按时间查看快照">
        <table><thead><tr><th>时间</th><th>权益</th><th>净盈利</th></tr></thead>
          <tbody>{[...data].reverse().map((p, i) => <tr key={i}>
            <td>{date.format(new Date(p.at))}</td><td>{dollars(p.equity_usd, false)}</td>
            <td data-tone={tone(p.cumulative_profit_usd)}>{dollars(p.cumulative_profit_usd)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </details>}
  </section>;
}
