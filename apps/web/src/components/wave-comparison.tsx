"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { casePath, discussionPath, exampleCount, highsAfter, lows, prices, type WaveCount } from "@/lib/knowledge/wave-example";
import { WavePlot } from "./wave-plot";
import styles from "./wave-case.module.css";

const subscribe = () => () => undefined;

function CountFigure({ title, count }: { title: string; count: WaveCount }) {
  const { a, b } = count;
  const retracement = 100 * (prices[b] - prices[a]) / (prices[0] - prices[a]);
  return (
    <figure>
      <figcaption><strong>{title}</strong> · B 浪回撤 {Number(retracement.toFixed(1))}%</figcaption>
      <WavePlot count={count} />
      <p>100 → A {prices[a]} → B {prices[b]} → C 36</p>
      <p>这段反弹未到 90% 线，不能按平台形解释。</p>
      {prices.slice(a + 1, b).some((price) => price < prices[a]) && (
        <p>这段反弹中还有更低的点，先核对 A 浪是否提前结束。</p>
      )}
    </figure>
  );
}

export function WaveComparison({ author }: { author?: WaveCount }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const reference = author ?? exampleCount;
  const [count, setCount] = useState<WaveCount>(reference.a === exampleCount.a && reference.b === exampleCount.b
    ? { a: 3, b: 8 } : exampleCount);
  const highs = highsAfter(count.a);
  return (
    <div className={styles.compare}>
      <p>从左向右，起点为 100，终点为 36。选择两个转折点，虚线连接你划分的三段。回撤比例只检验一个条件。</p>
      <div className={styles.pickers}>
        <label>A 浪终点
          <select disabled={!hydrated} value={count.a} onChange={(event) => {
            const a = Number(event.target.value);
            const choices = highsAfter(a);
            setCount({ a, b: choices.includes(count.b) ? count.b : choices[0] });
          }}>
            {lows.map(i => <option key={i} value={i}>第 {i} 段末 · {prices[i]}</option>)}
          </select>
        </label>
        <label>B 浪终点
          <select disabled={!hydrated} value={count.b} onChange={(event) => setCount({ ...count, b: Number(event.target.value) })}>
            {highs.map(i => <option key={i} value={i}>第 {i} 段末 · {prices[i]}</option>)}
          </select>
        </label>
      </div>
      <noscript>启用 JavaScript 后可以更换转折点。下方两种标法可直接对照。</noscript>
      <div className={styles.pair} aria-live="polite">
        <CountFigure title={author ? "作者的标法" : "示例标法"} count={reference} />
        <CountFigure title="我的标法" count={count} />
      </div>
      <div className={styles.sources}>
        {author && <Link href={casePath} prefetch={false}>查阅案例和原书</Link>}
        <Link href={discussionPath(count)} prefetch={false}>带着我的标法去讨论 →</Link>
      </div>
      <p>打开可编辑的问答草稿。发布前需要登录并激活 UID。</p>
    </div>
  );
}
