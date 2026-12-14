"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowsClockwise, CaretDown, CaretRight, MagnifyingGlass, X } from "@phosphor-icons/react";
import type { TradingLeaderboardEntry } from "@wavekb/domain";
import { Button, Input, PageHeader, Select } from "@wavekb/ui";
import { SiteGlyph } from "../home-glyph";
import { AvatarFrame, IdentityName, Nameplate } from "../nameplate";
import { compareAmounts, publicAmount, tone } from "./amounts";
import styles from "./rankings.module.css";

export type TradingRow = Omit<TradingLeaderboardEntry, "user_id" | "display_title">;
type Order = "return_rate" | "current_equity_usdt" | "cumulative_profit_usdt" | "last_synced_at";
const headings = {
  return_rate: "实时收益率", current_equity_usdt: "当前权益",
  cumulative_profit_usdt: "累计盈利", last_synced_at: "最近同步",
};
const rates = new Intl.NumberFormat("zh-CN", {
  style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "always",
});
const clock = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", hour12: false, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});
const date = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
});

function percent(rate: number) {
  if (!Number.isFinite(rate)) return "—";
  if (rate && Math.abs(rate) < .00005) return rate < 0 ? "−<0.01%" : "+<0.01%";
  return rates.format(rate);
}

function at(value: string, withYear = false) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? (withYear ? date : clock).format(timestamp) : "—";
}

function compare(a: TradingRow, b: TradingRow, order: Order, ascending: boolean) {
  const av = a[order], bv = b[order];
  const valid = (value: number | string) => order === "last_synced_at" ? Number.isFinite(Date.parse(String(value)))
    : typeof value === "number" ? Number.isFinite(value) : /^-?\d+(?:\.\d*)?$/.test(value);
  if (!valid(av) || !valid(bv)) return Number(valid(bv)) - Number(valid(av)) || a.rank_no - b.rank_no;
  const delta = order === "last_synced_at" ? Date.parse(a.last_synced_at) - Date.parse(b.last_synced_at)
    : order === "return_rate" ? a.return_rate - b.return_rate : compareAmounts(a[order], b[order]);
  return (ascending ? delta : -delta) || a.rank_no - b.rank_no;
}

function Distribution({ rows }: { rows: TradingRow[] }) {
  const values = rows.map(r => r.return_rate).filter(Number.isFinite).sort((a, b) => a - b);
  if (values.length < 2) return null;
  const positive = values.filter(v => v > 0).length;
  const negative = values.filter(v => v < 0).length;
  const median = (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
  return <section aria-label="本榜概览" className={styles.snapshot}>
    <div><span>本榜人数</span><strong>{rows.length}</strong></div>
    <div><span>最高收益率</span><strong data-tone={tone(values[values.length - 1])}>{percent(values[values.length - 1])}</strong></div>
    <div><span>收益率中位数</span><strong>{percent(median)}</strong></div>
    <div className={styles.spread}>
      <div><span>正收益 <b data-tone="up">{positive}</b></span><span>持平 <b>{values.length - positive - negative}</b></span><span>负收益 <b data-tone="down">{negative}</b></span></div>
      <div aria-hidden className={styles.bar}><i style={{ flex: positive }} /><i style={{ flex: values.length - positive - negative }} /><i style={{ flex: negative }} /></div>
    </div>
  </section>;
}

function NoRankings({ unavailable }: { unavailable: boolean }) {
  return <div className={styles.intro} role={unavailable ? "alert" : "status"}>
    <div>
      <SiteGlyph kind={unavailable ? "replay" : "leaderboard"} size={36} />
      <h2>{unavailable ? "暂时无法读取榜单" : "暂无公开排名"}</h2>
      <p>{unavailable ? "请稍后点击「重新加载」。" : "暂时没有已公开并保持同步的绑定账户。连接只读账户后，你可以自行决定是否加入。"}</p>
    </div>
    <dl>
      <div><dt><SiteGlyph kind="security" size={19} />公开范围</dt>
        <dd>选择「加入收益榜」后将公开昵称、UID、收益率、当前权益和累计盈利。仓位和订单保持私密。</dd></div>
      <div><dt><SiteGlyph kind="replay" size={19} />同步条件</dt>
        <dd>账户需保持有效，并在最近 6 小时内成功同步。你可以在「管理交易账户」中查看状态或退出收益榜。</dd></div>
    </dl>
  </div>;
}

export function TradingRankings({ rows, viewerUid, accountPanel }: {
  rows: TradingRow[] | null; viewerUid?: number; accountPanel?: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [baseline, setBaseline] = useState<Map<number, number> | null>(null);
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<Order>("return_rate");
  const [ascending, setAscending] = useState(false);
  const key = query.trim().toLocaleLowerCase();
  const matches = (rows ?? []).filter(row => !key || row.display_name.toLocaleLowerCase().includes(key) || String(row.public_uid).includes(key))
    .sort((a, b) => compare(a, b, order, ascending));
  const bound = Math.max(...(rows ?? []).map(row => Math.abs(row.return_rate)).filter(Number.isFinite), 0);
  const compared = baseline && !pending;
  function refresh() {
    if (rows) setBaseline(new Map(rows.map(r => [r.public_uid, r.rank_no])));
    startTransition(() => router.refresh());
  }
  function changeOrder(next: Order) {
    setAscending(next === order && !ascending);
    setOrder(next);
  }
  const Arrow = ascending ? ArrowUp : ArrowDown;
  return <main className={styles.page}>
    <PageHeader className={styles.heading} title="交易收益排行榜"
      description="按绑定以来的时间加权收益率排名，最多展示前 50 名。"
      actions={<>
        <Button variant="secondary" type="button" disabled={pending} onClick={refresh}>
          <ArrowsClockwise aria-hidden size={17} />{pending ? "刷新中" : rows ? "刷新榜单" : "重新加载"}
        </Button>
        <Button asChild><Link href={viewerUid ? "/workbench" : "/login?next=%2Fworkbench"} prefetch={false}>
          {viewerUid ? "交易工作台" : "登录后连接"}<CaretRight size={16} aria-hidden /></Link></Button>
      </>} />
    {accountPanel && <details className={styles.account}>
      <summary>管理交易账户与公开设置<CaretDown size={16} aria-hidden /></summary>
      {accountPanel}
    </details>}
    {rows && <Distribution rows={rows} />}
    <section aria-label="收益排名" aria-busy={pending}>
      {!rows?.length ? <NoRankings unavailable={!rows} /> : <>
        <div className={styles.toolbar}>
          <div className={styles.search}>
            <MagnifyingGlass size={18} aria-hidden />
            <Input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label="搜索昵称或 UID" placeholder="搜索昵称或 UID" />
            {query && <button aria-label="清空搜索" type="button" onClick={e => {
              e.currentTarget.parentElement?.querySelector("input")?.focus();
              setQuery("");
            }}><X size={16} aria-hidden /></button>}
          </div>
          <p role="status">{pending ? "正在读取公开榜单…" :
            (key ? `找到 ${matches.length} 人 · ` : "") + "当前权益为公开展示金额，可能由后台设置"}
            {compared && rows ? " · 与刷新前对比" : ""}</p>
          <div className={styles.mobileSort}>
            <Select value={order} aria-label="排序依据" onChange={e => changeOrder(e.target.value as Order)}>
              {Object.entries(headings).map(([value, title]) => <option key={value} value={value}>{title === "实时收益率" ? "按收益率" : "按" + title}</option>)}
            </Select>
            <Button size="icon" variant="secondary" aria-label={ascending ? "改为降序" : "改为升序"} onClick={() => changeOrder(order)}><Arrow aria-hidden size={17}/></Button>
          </div>
        </div>
        <table className={styles.table} aria-label="公开收益排名">
          <thead><tr><th scope="col">排名</th><th scope="col">交易员</th>
            {(Object.keys(headings) as Order[]).map(field => (
              <th scope="col" key={field} aria-label={headings[field]} aria-sort={field === order ? ascending ? "ascending" : "descending" : undefined}>
                <button type="button" onClick={() => changeOrder(field)}>
                  <span>{headings[field]}</span>{field === order && <Arrow size={14} aria-hidden />}
                </button>
              </th>
            ))}
          </tr></thead>
          <tbody>{matches.map(row => {
            const prior = baseline?.get(row.public_uid);
            const diff = prior ? prior - row.rank_no : 0;
            return <tr key={row.public_uid} data-self={viewerUid === row.public_uid || undefined}>
              <td className={styles.rank} data-top={row.rank_no <= 3 || undefined}><strong>{String(row.rank_no).padStart(2,"0")}</strong>
                {compared && <small data-tone={tone(diff)} aria-label={diff ? `较刷新前${diff > 0 ? "上升" : "下降"}${Math.abs(diff)}名` : prior ? "名次不变" : "上次未上榜"}>
                  {!prior ? "新" : diff > 0 ? `↑${diff}` : diff < 0 ? `↓${-diff}` : "—"}
                </small>}
              </td>
              <th scope="row" className={styles.owner}>
                <Link href={`/member/${row.public_uid}`} prefetch={false} className={styles.person}>
                  <AvatarFrame size="small" profile={row} />
                  <span><IdentityName profile={row} as="strong" />{row.public_uid === viewerUid && <em>我</em>}
                  <Nameplate uid={row.public_uid} style={row.nameplate_style} compact /></span>
                </Link>
              </th>
              <td className={styles.rate} data-tone={tone(row.return_rate)}>
                <strong>{percent(row.return_rate)}</strong>
                <span aria-hidden className={styles.rateBar}><i style={{ width: bound && Number.isFinite(row.return_rate) ? `${100 * Math.abs(row.return_rate) / bound}%` : 0 }} /></span>
              </td>
              <td className={styles.amount}><small aria-hidden>当前权益</small><span>{publicAmount(row.current_equity_usdt)}</span></td>
              <td className={styles.amount}><small aria-hidden>累计盈利</small><span data-tone={tone(row.cumulative_profit_usdt)}>{publicAmount(row.cumulative_profit_usdt)}</span></td>
              <td className={styles.time}><span>同步 <time dateTime={row.last_synced_at}>{at(row.last_synced_at)}</time></span>
                <span>起始 <time dateTime={row.tracking_started_at}>{at(row.tracking_started_at, true)}</time></span></td>
            </tr>;
          })}</tbody>
        </table>
        {!matches.length && <div className={styles.blank}>
          <p>本榜没有匹配的交易员。</p><Button variant="secondary" onClick={() => setQuery("")}>显示全部</Button>
        </div>}
        <p className={styles.note}>按北京时间显示。切换排序保留原名次，色条长度表示收益率绝对值的相对大小。</p>
      </>}
    </section>
    <details className={styles.rules}>
      <summary>排名怎么算？哪些数据会公开？<CaretDown size={16} aria-hidden /></summary>
      <p>每个同步区间的收益率为（期末权益 − 净转入转出 − 期初权益）÷ 期初权益，再按区间连乘。多个账户按各自的基准权益加权合并，基准权益合计为零时取平均值。累计盈利按实际权益变化扣除净转入转出计算，不能从公开展示金额直接推算。</p>
      <p>用户同意公开后，榜单只展示身份和收益汇总，不公开仓位、订单、资金流水或密钥。关闭公开、停用账户或超过 6 小时未同步的账户不再计入。</p>
      <p>平台只能验证读取能力。请在交易平台关闭交易与提现权限并设置 IP 白名单。榜单仅供观察，不构成业绩承诺或跟单建议。</p>
    </details>
  </main>;
}
