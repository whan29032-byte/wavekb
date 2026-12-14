import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { casePath, discussionPath, exampleCount } from "@/lib/knowledge/wave-example";
import { SOURCE_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { WavePlot } from "./wave-plot";
import { WaveComparison } from "./wave-comparison";
import styles from "./wave-case.module.css";

export function WaveCaseLink() {
  return (
    <fieldset className={`${styles.steps} ${styles.preview}`}>
      <legend className="sr-only">选择图解步骤</legend>
      <div className={styles.previewTop}>
        <h2>锯齿还是平台？</h2>
        <div className={styles.options}>
          <label><input type="radio" name="home-wave-step" value="raw" />原图</label>
          <label><input type="radio" name="home-wave-step" value="count" defaultChecked />标浪</label>
          <label><input type="radio" name="home-wave-step" value="check" />验证</label>
        </div>
      </div>
      <WavePlot threshold />
      <span className="sr-only">教学示意图。从 100 下跌至 60，反弹至 84，再跌到 36。</span>
      <div className={styles.summary}>
        <div aria-live="polite">
          <p className={styles.raw}>先找出两个主要转折点。</p>
          <p className={styles.count}>从 60 反弹到 84，够高吗？</p>
          <p className={styles.check}>回撤 60%，未达平台形的 90%。</p>
        </div>
        <Link href={casePath} prefetch={false} className={styles.action}>看完整图解 <ArrowUpRight weight="bold" size={16} aria-hidden /></Link>
      </div>
    </fieldset>
  );
}

export function WaveCaseStudy() {
  return (
    <section className={styles.study} aria-labelledby="wave-case-title">
      <header>
        <h2 id="wave-case-title">这段反弹够高吗？</h2>
        <span>教学示意图 · 非实时行情</span>
      </header>
      <fieldset className={styles.steps}>
        <legend className="sr-only">选择图解步骤</legend>
        <div className={styles.options}>
          <label><input type="radio" name="wave-step" value="raw" defaultChecked />看原图</label>
          <label><input type="radio" name="wave-step" value="count" />标出三浪</label>
          <label><input type="radio" name="wave-step" value="check" />检验平台</label>
        </div>
        <WavePlot threshold />
        <div className={styles.notes} aria-live="polite">
          <p className={styles.raw}><strong>先找两个转折点。</strong> 从 100 跌至 60，反弹到 84，再跌至 36。试着把这段回调分成三段，哪一段是 B 浪？</p>
          <p className={styles.count}><strong>按锯齿形试标。</strong> A 浪从 100 跌至 60，B 浪反弹至 84，C 浪再跌至 36。三段分别能数出 5、3、5 个子浪。</p>
          <p className={styles.check}><strong>可以排除平台形。</strong> B 浪回撤幅度为 (84 − 60) ÷ (100 − 60) = 60%，低于平台形要求的 90%（图中虚线 96）。还要核对 A、C 浪的内部结构，才能判断锯齿形是否成立。</p>
        </div>
      </fieldset>
      <nav aria-label="本例的原书依据" className={styles.sources}>
        <Link href={`/knowledge/books/${SOURCE_BOOK_ID}#page-57`} prefetch={false}>第 11 版 · 第 57 页 · 锯齿形</Link>
        <Link href={`/knowledge/books/${SOURCE_BOOK_ID}#page-60`} prefetch={false}>第 11 版 · 第 60 页 · 平台形</Link>
        <Link href="/knowledge/unit-ewp-rule-flat" prefetch={false}>第 10 版 · 90% 规则</Link>
      </nav>
      {/* Browsers expand this disclosure before hydration on a #compare-counts visit. */}
      <details className={styles.practice} suppressHydrationWarning>
        <summary>同图不同数浪 · 试着标出你的 A、B 浪</summary>
        <div id="compare-counts" className="scroll-mt-32" tabIndex={-1}><WaveComparison /></div>
      </details>
      <footer>
        <a href="#question-stage-rule_exclusion">核对两种浪形的规则 <ArrowRight size={16} aria-hidden /></a>
        <Link href={discussionPath(exampleCount)} prefetch={false}>带着示例图去社区提问 <ArrowUpRight size={16} aria-hidden /></Link>
      </footer>
    </section>
  );
}
