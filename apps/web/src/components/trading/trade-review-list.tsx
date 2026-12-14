"use client";

import Link from "next/link";
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { CaretRight, MagnifyingGlass } from "@phosphor-icons/react";
import { Button, Input, Select } from "@wavekb/ui";
import type { TradingWorkbenchView } from "@/lib/trading/workbench-repository";
import { dollars, tone } from "./amounts";
import styles from "./desk.module.css";

export const providerLabels: Record<string, string> = { binance: "Binance", okx: "OKX", bybit: "Bybit", bitget: "Bitget", exness: "Exness" };
const reviewLabels = { none: "待复盘", saved: "已复盘", needs_reconciliation: "需处理复盘冲突" };
const groups = { symbol: "品种", provider: "平台", account: "账户", direction: "方向", session: "时段" };

export function Attribution({ attributions }: Pick<TradingWorkbenchView, "attributions">) {
  const [group, setGroup] = useState<keyof typeof groups>("symbol");
  const items = attributions[group];
  const max = items.reduce((largest, item) => Math.max(largest, Math.abs(Number(item.net_pnl_usd)) || 0), 0);
  return <section className={styles.breakdown} aria-label="归因分析">
    <header>
      <h2>盈亏归因</h2>
      <Select aria-label="归因维度" value={group} onChange={e => setGroup(e.target.value as keyof typeof groups)}>
        {Object.entries(groups).map(([key, label]) => <option key={key} value={key}>按{label}</option>)}
      </Select>
    </header>
    <p className={styles.muted}>按{groups[group]}统计交易笔数和净盈亏（USD）</p>
    {items.length ? <ul role="list" aria-label={groups[group] + "净盈亏"} tabIndex={items.length > 5 ? 0 : undefined}>
      {items.map(item => <li key={item.key}>
        <div><span>{item.label}</span><small>{item.trade_count} 笔</small>
          <strong data-tone={tone(item.net_pnl_usd)}>{dollars(item.net_pnl_usd)}</strong></div>
        <div className={styles.bar} aria-hidden><i data-tone={tone(item.net_pnl_usd)} style={{ width: max ? `${100 * Math.abs(Number(item.net_pnl_usd) || 0) / max}%` : 0 }} /></div>
      </li>)}
    </ul> : <p className={styles.quiet}>当前范围没有可按{groups[group]}统计的交易。</p>}
  </section>;
}

const batch = 12;
export type ReviewJump = { open: (pendingOnly: boolean) => void };
export function TradeReviewList({ trades, timezone, ref }: Pick<TradingWorkbenchView, "trades" | "timezone"> & { ref?: Ref<ReviewJump> }) {
  const section = useRef<HTMLElement>(null);
  const [status, setStatus] = useState("");
  const [filter, setFilter] = useState("");
  const [visible, setVisible] = useState(batch);
  const links = useRef<Array<HTMLAnchorElement | null>>([]);
  useImperativeHandle(ref, () => ({
    open(pendingOnly) {
      setStatus(pendingOnly ? "none" : "");
      setFilter("");
      setVisible(batch);
      section.current?.focus({ preventScroll: true });
      section.current?.scrollIntoView?.({ block: "start" });
    },
  }), []);
  const key = filter.trim().toLowerCase();
  const filtered = trades.filter(t => (!status || t.review_status === status)
    && (!key || [t.symbol, t.account_label, providerLabels[t.provider]].some(value => value?.toLowerCase().includes(key))));
  const items = filtered.slice(0, visible);
  const time = new Intl.DateTimeFormat("zh-CN", {
    timeZone: timezone, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  });
  function move(index: number, code: string) {
    const next = code === "ArrowDown" ? Math.min(index + 1, items.length - 1) : Math.max(index - 1, 0);
    links.current[next]?.focus();
  }
  return <section ref={section} id="workbench-trades" tabIndex={-1} className={styles.review} aria-label="交易复盘">
    <header>
      <h2>最近交易周期</h2>
      <p className={styles.muted} role="status">共 {filtered.length} 笔</p>
    </header>
    <div className={styles.find}>
      <div><MagnifyingGlass aria-hidden size={17} />
        <Input type="search" placeholder="品种、平台或账户" aria-label="搜索品种、平台或账户" value={filter}
          onChange={e => { setFilter(e.target.value); setVisible(batch); }} />
      </div>
      <Select aria-label="复盘状态" value={status} onChange={e => { setStatus(e.target.value); setVisible(batch); }}>
        <option value="">全部状态</option>
        {Object.entries(reviewLabels).map(([value, label]) => (
          <option key={value} value={value}>{label}（{trades.filter(t => t.review_status === value).length}）</option>
        ))}
      </Select>
    </div>
    <ul role="list" aria-label="最近交易周期">
      {items.map((trade, index) => <li key={trade.id}>
        <Link prefetch={false} ref={node => { links.current[index] = node; }}
          onKeyDown={e => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); move(index, e.key); }
          }}
          href={`/workbench/trades/${trade.id}`}>
          <span className={styles.instrument}><strong>{trade.symbol}</strong>
            <span>{trade.direction === "long" ? "多头" : "空头"}</span></span>
          <small className={styles.connection}>{providerLabels[trade.provider]} · {trade.account_label}</small>
          <span className={styles.state} data-review={trade.review_status}>{reviewLabels[trade.review_status]}</span>
          <small className={styles.opened}>开仓 <time dateTime={trade.opened_at} title={trade.opened_at}>{time.format(new Date(trade.opened_at))}</time></small>
          <strong className={styles.pnl} data-tone={tone(trade.usd_net_pnl)}>{dollars(trade.usd_net_pnl)}</strong>
          <CaretRight className={styles.chevron} aria-hidden size={16} />
        </Link>
      </li>)}
    </ul>
    {!items.length && <div className={styles.quiet}>
      <p>{trades.length ? "没有匹配的交易周期。" : "当前范围还没有交易周期。"}</p>
      {(status || filter) && <Button variant="secondary" onClick={() => { setStatus(""); setFilter(""); setVisible(batch); }}>清除筛选</Button>}
    </div>}
    {items.length < filtered.length && <Button variant="secondary" className="mt-4 w-full" onClick={() => {
      setVisible(visible + batch);
      requestAnimationFrame(() => links.current[visible]?.focus());
    }}>查看更多（还剩 {filtered.length - items.length} 笔）</Button>}
  </section>;
}
