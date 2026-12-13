import { exampleCount, prices, type WaveCount } from "@/lib/knowledge/wave-example";
import styles from "./wave-case.module.css";

const x = (index: number) => 18 + index * 29;
const y = (value: number) => 25 + (100 - value) * 1.95;
const points = prices.map((price, i) => `${x(i)},${y(price)}`).join(" ");
export function WavePlot({ compact = false, count, threshold = false }: { compact?: boolean; count?: WaveCount; threshold?: boolean }) {
  const { a, b } = count ?? exampleCount;
  const pivots = [
    { index: 0, wave: "", offset: -9 },
    { index: a, wave: "A", offset: 27 },
    { index: b, wave: "B", offset: -8 },
    { index: 13, wave: "C", offset: 27 },
  ] as const;

  return (
    <svg aria-hidden="true" viewBox="0 0 414 182" className={styles.plot}>
      <g stroke="currentColor" opacity=".11">
        {[40, 60, 80, 100].map((value) => <line key={value} x1="6" x2="408" y1={y(value)} y2={y(value)} />)}
        {[1, 3, 5, 7, 9, 11, 13].map((i) => <line key={i} x1={x(i)} x2={x(i)} y1="10" y2="168" />)}
      </g>
      <polygon points={`18,168 ${points} 395,168`} fill="currentColor" opacity=".06" />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth={compact ? 4 : 2.5} strokeLinejoin="round" strokeLinecap="round" />
      {count && <polyline points={[0, a, b, 13].map(i => `${x(i)},${y(prices[i])}`).join(" ")} fill="none" stroke="var(--warning)" strokeDasharray="4 3" strokeWidth="2" />}
      <g className={styles.pivots}>
        {pivots.map(({ index, wave, offset }) => (
          <g key={index} transform={`translate(${x(index)} ${y(prices[index])})`}>
            <circle r={compact ? 6 : 4} stroke="currentColor" strokeWidth="2.5" fill="var(--surface)" />
            <text x={!compact && wave === "C" ? 8 : 0} y={compact && wave === "B" ? -12 : offset} textAnchor={!compact && wave === "C" ? "end" : "middle"}>
              {compact ? wave : [wave, prices[index]].join(" ").trim()}
            </text>
          </g>
        ))}
      </g>
      {threshold && (
        <g className={styles.threshold}>
          <line x1={x(5)} x2="408" y1={y(96)} y2={y(96)} stroke="currentColor" strokeDasharray="5 4" strokeWidth="1.5" />
          <text x="406" y={y(96) - 7} textAnchor="end">90% 线 · 96</text>
        </g>
      )}
    </svg>
  );
}
