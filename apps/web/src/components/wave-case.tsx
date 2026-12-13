import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { casePath, discussionPath, exampleCount } from "@/lib/knowledge/wave-example";
import { SOURCE_BOOK_ID } from "@/lib/knowledge/book-catalog";
import { HomeGlyph } from "./home-glyph";
import { WavePlot } from "./wave-plot";
import { WaveComparison } from "./wave-comparison";
import styles from "./wave-case.module.css";

export function WaveCaseLink() {
  return (
    <div className={styles.preview}>
      <div className={styles.previewTop}>
        <span className={styles.eyebrow}><HomeGlyph kind="analysis" size={19} />公开图解</span>
        <label><input type="checkbox" defaultChecked />显示标注</label>
      </div>
      <div className={styles.plotArea}>
        <WavePlot />
        <span className="sr-only">教学示意图。从 100 下跌至 60，反弹至 84，再跌到 36。</span>
      </div>
      <Link href={casePath} prefetch={false} className={styles.summary}>
        <strong>锯齿还是平台？</strong>
        <span className={styles.action}>看标浪过程 <ArrowUpRight weight="bold" size={16} aria-hidden /></span>
      </Link>
    </div>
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
