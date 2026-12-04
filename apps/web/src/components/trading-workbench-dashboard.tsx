"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowsClockwise, CaretRight, WarningCircle } from "@phosphor-icons/react";
import { Button, Field, Label, PageHeader, Select } from "@wavekb/ui";
import { SiteGlyph } from "./home-glyph";
import { ExchangeAccountManager } from "./exchange-account-manager";
import { TradingPnlCalendar } from "./trading/pnl-calendar";
import { publicSupabaseConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { browserTimezone, getTradingWorkbench, type TradingWorkbenchView } from "@/lib/trading/workbench-repository";
import type { TradingRange } from "@wavekb/domain/trading-review";

const providerLabels: Record<string, string> = { binance: "Binance", okx: "OKX", bybit: "Bybit", bitget: "Bitget", exness: "Exness" };
const money = (value: string | null) => value === null ? "—" : new Intl.NumberFormat("zh-CN", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Number(value));
const secondaryLinkClass = "flex min-w-0 flex-wrap items-center gap-2 rounded-lg p-3 text-sm font-medium [overflow-wrap:anywhere] hover:bg-muted [&>svg]:shrink-0 [&>svg]:text-primary";

function readSessionId(accessToken: string): string | null {
  const payload = accessToken.split(".")[1];
  if (!payload) return null;
  try {
    const { session_id: sessionId } = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { session_id?: unknown };
    return typeof sessionId === "string" ? sessionId : null;
  } catch {
    return null;
  }
}

function WorkbenchAccountManagement({ actorId, requireAuthSession = true }: { actorId: string; requireAuthSession?: boolean }) {
  const authConfigured = requireAuthSession && publicSupabaseConfig().configured;
  const labelId = useId();
  const details = useRef<HTMLDetailsElement>(null);
  const [hasOpened, setHasOpened] = useState(false);
  const [sessionStatus, setSessionStatus] = useState<"checking" | "ready" | "changed">(authConfigured ? "checking" : "ready");

  useEffect(() => {
    if (!authConfigured) return;
    let active = true;
    let previousSessionId: string | null | undefined;
    let subscription: { unsubscribe: () => void } | undefined;
    try {
      subscription = createClient().auth.onAuthStateChange((_event, session) => {
        if (!active) return;
        const sameActor = session?.user.id === actorId;
        // Tokens rotate within the same login. The session ID scopes the draft, while the API still authenticates each request.
        const sessionId = sameActor ? readSessionId(session.access_token) : null;
        if (!sameActor || (previousSessionId !== undefined && sessionId !== previousSessionId)) {
          setHasOpened(false);
          if (details.current) details.current.open = false;
        }
        previousSessionId = sameActor ? sessionId : undefined;
        setSessionStatus(sameActor ? "ready" : "changed");
      }).data.subscription;
    } catch {
      queueMicrotask(() => { if (active) setSessionStatus("changed"); });
    }
    return () => { active = false; subscription?.unsubscribe(); };
  }, [actorId, authConfigured]);

  return (
    <details
      ref={details}
      aria-labelledby={labelId}
      onToggle={(event) => { if (event.currentTarget.open) setHasOpened(true); }}
      className="group min-w-0 rounded-panel border border-border bg-surface lg:justify-self-end lg:open:col-span-2 lg:open:w-full"
    >
      <summary id={labelId} className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-panel px-4 py-2.5 text-sm font-semibold hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        管理交易账户 <CaretRight aria-hidden size={16} className="shrink-0 group-open:rotate-90" />
      </summary>
      {hasOpened && sessionStatus === "ready" ? <div className="max-w-4xl p-4 pt-5"><ExchangeAccountManager actorId={actorId} /></div> : null}
      {sessionStatus !== "ready" ? (
        <p role="status" className="px-4 py-5 text-sm text-muted-foreground">
          {sessionStatus === "checking" ? "正在确认当前会话…" : "会话已变更，请刷新工作台后继续。"}
        </p>
      ) : null}
    </details>
  );
}

export function TradingWorkbenchDashboard({
  actorId,
  liveMarketEnabled = false,
  requireAuthSession = true,
}: {
  actorId: string;
  liveMarketEnabled?: boolean;
  requireAuthSession?: boolean;
}) {
  const [range, setRange] = useState<TradingRange>("30d");
  const [provider, setProvider] = useState("");
  const [connectionId, setConnectionId] = useState("");
  const [data, setData] = useState<TradingWorkbenchView | null>(null);
  const [settledRequest, setSettledRequest] = useState("");
  const [failure, setFailure] = useState<{ request: string; message: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const tradeLinks = useRef<Array<HTMLAnchorElement | null>>([]);
  const timezone = browserTimezone();
  const requestKey = `${range}|${provider}|${connectionId}|${timezone}|${refreshKey}`;

  useEffect(() => {
    let active = true;
    void getTradingWorkbench({ range, provider: provider || undefined, connectionId: connectionId || undefined, timezone })
      .then((value) => { if (active) { setData(value); setFailure(null); } })
      .catch(() => { if (active) setFailure({ request: requestKey, message: "交易数据暂时无法读取，请稍后重试。" }); })
      .finally(() => { if (active) setSettledRequest(requestKey); });
    return () => { active = false; };
  }, [range, provider, connectionId, timezone, requestKey]);

  const loading = settledRequest !== requestKey;
  const error = failure?.request === requestKey ? failure.message : "";

  const availableAccounts = (data?.connections ?? []).filter((item) => !provider || item.provider === provider);
  function moveTradeFocus(index: number, key: string) {
    if (key !== "ArrowDown" && key !== "ArrowUp") return;
    const next = key === "ArrowDown" ? Math.min(index + 1, tradeLinks.current.length - 1) : Math.max(index - 1, 0);
    tradeLinks.current[next]?.focus();
  }

  return <main data-testid="workbench-dashboard" className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:px-8">
    <div className="grid gap-4 border-b border-border pb-6 md:pb-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
      <div className="grid gap-4">
        <PageHeader
          eyebrow="仅当前账号可见"
          icon={<SiteGlyph kind="security" size={18} className="text-primary" />}
          title="交易工作台"
          description="同步多平台只读交易记录，查看权益、盈利与每笔交易复盘。"
          className="border-b-0 pb-0 md:grid-cols-1 md:pb-0"
        />
        {liveMarketEnabled ? <Button asChild variant="secondary" className="w-fit"><Link href="/workbench/market"><SiteGlyph kind="market" size={18} />实时行情</Link></Button> : null}
      </div>
      <WorkbenchAccountManagement key={actorId} actorId={actorId} requireAuthSession={requireAuthSession} />
    </div>

    <section className="grid gap-4 rounded-panel border border-border bg-surface-subtle p-4 sm:grid-cols-3" aria-label="工作台筛选">
      <Field className="min-w-0">
        <Label htmlFor="workbench-range">统计范围</Label>
        <Select id="workbench-range" value={range} onChange={(event) => setRange(event.target.value as TradingRange)}>
          <option value="7d">近 7 天</option><option value="30d">近 30 天</option><option value="90d">近 90 天</option><option value="all">全部可用</option>
        </Select>
      </Field>
      <Field className="min-w-0">
        <Label htmlFor="workbench-provider">交易平台</Label>
        <Select id="workbench-provider" value={provider} onChange={(event) => { setProvider(event.target.value); setConnectionId(""); }}>
          <option value="">全部平台</option>{Object.entries(providerLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </Field>
      <Field className="min-w-0">
        <Label htmlFor="workbench-connection">交易账户</Label>
        <Select id="workbench-connection" value={connectionId} onChange={(event) => setConnectionId(event.target.value)}>
          <option value="">全部账户</option>{availableAccounts.map((item) => <option key={item.id} value={item.id}>{item.account_label} {item.account_identifier_mask}</option>)}
        </Select>
      </Field>
    </section>

    {loading && !data ? <p role="status" className="rounded-card border border-dashed border-border p-8 text-sm text-muted-foreground">正在读取已发布交易数据…</p> : null}
    {error ? (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-destructive/30 bg-destructive-surface p-4 text-sm text-destructive">
        <p className="flex items-center gap-2"><WarningCircle aria-hidden size={20} className="shrink-0" />{error}</p>
        <Button type="button" variant="secondary" onClick={() => setRefreshKey((value) => value + 1)}><ArrowsClockwise aria-hidden />重试</Button>
      </div>
    ) : null}
    {data ? <>
      {data.status.kind === "no_connections" ? <section className="rounded-card border border-dashed border-border p-8"><h2 className="type-heading text-heading">先连接一个只读交易账户</h2><p className="mt-2 text-sm text-muted-foreground">支持 Binance、OKX、Bybit、Bitget 和 Exness。</p></section> : null}
      {data.status.messages.length ? (
        <section className="grid gap-2 rounded-card border border-warning/30 bg-warning-surface p-4 text-sm text-warning" aria-label="同步和覆盖状态">
          {data.status.messages.map((message) => <p key={message} className="flex items-start gap-2"><WarningCircle aria-hidden className="mt-0.5 shrink-0" size={18} />{message}</p>)}
        </section>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6" aria-label="核心指标">{data.headline_metrics.map((item) => <article key={item.key} data-testid={`headline-${item.key}`} className="rounded-xl border bg-surface p-4"><span className="text-xs text-muted-foreground">{item.label}</span><strong className="mt-2 block text-xl tabular-nums">{item.value}</strong></article>)}</section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="min-w-0 rounded-xl border bg-surface p-5"><h2 className="type-heading text-xl">合并权益与累计净盈利</h2><div className="mt-4 max-h-64 overflow-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted-foreground"><th className="py-2">时间</th><th>权益</th><th>净盈利</th></tr></thead><tbody>{data.series.slice(-12).map((point) => <tr key={point.at} className="border-t"><td className="py-2">{new Date(point.at).toLocaleString("zh-CN")}</td><td>{money(point.equity_usd)}</td><td>{money(point.cumulative_profit_usd)}</td></tr>)}</tbody></table></div></article>
        <TradingPnlCalendar calendar={data.calendar} timezone={data.timezone} trades={data.trades} />
      </section>

      <section className="grid gap-4"><h2 className="type-heading text-xl">归因分析</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{Object.entries(data.attributions).map(([name, items]) => <article key={name} className="rounded-xl border bg-surface p-4"><h3 className="font-semibold">{{ provider: "平台", account: "账户", symbol: "品种", direction: "方向", session: "时段" }[name]}</h3><ul className="mt-3 grid gap-2 text-sm">{items.slice(0, 5).map((item) => <li key={item.key} className="flex justify-between gap-2"><span className="truncate">{item.label}</span><span className="tabular-nums">{money(item.net_pnl_usd)}</span></li>)}</ul></article>)}</div></section>

      <section className="grid gap-4"><div><h2 className="type-heading text-xl">最近交易周期</h2><p className="mt-1 text-sm text-muted-foreground">按当前范围、平台和账户筛选后的完整周期。</p></div><ul role="list" aria-label="最近交易周期" className="grid gap-2">{data.trades.map((trade, index) => <li key={trade.id}><Link ref={(node) => { tradeLinks.current[index] = node; }} onKeyDown={(event) => moveTradeFocus(index, event.key)} href={`/workbench/trades/${trade.id}`} className="grid gap-3 rounded-xl border bg-surface p-4 hover:border-primary/45 focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div><div className="flex flex-wrap items-center gap-2"><strong>{trade.symbol}</strong><span className="rounded-md bg-muted px-2 py-1 text-xs">{providerLabels[trade.provider]}</span><span className="text-xs text-muted-foreground">{trade.direction === "long" ? "多头" : "空头"} · {trade.account_label}</span></div><p className="mt-2 text-xs text-muted-foreground">{new Date(trade.opened_at).toLocaleString("zh-CN")} · {trade.review_status === "none" ? "待复盘" : trade.review_status === "needs_reconciliation" ? "需处理复盘冲突" : "已复盘"}</p></div><span className="flex items-center justify-between gap-3 font-semibold tabular-nums sm:justify-end">{money(trade.usd_net_pnl)}<CaretRight /></span></Link></li>)}</ul></section>

      <nav className="grid grid-cols-2 gap-2 rounded-xl border bg-surface p-4 sm:grid-cols-4" aria-label="工作台次级入口">
        <Link className={secondaryLinkClass} href="/workbench/entries/new?kind=journal"><SiteGlyph kind="record" size={18} /><span>私人记录</span></Link>
        <Link className={secondaryLinkClass} href="/workbench/entries/new?kind=draft"><SiteGlyph kind="report" size={18} /><span>研究草稿</span></Link>
        <Link className={secondaryLinkClass} href="/workbench/analysis/new?step=0"><SiteGlyph kind="analysis" size={18} /><span>历史分析工具</span></Link>
        <Link className={secondaryLinkClass} href="/workbench/ai"><SiteGlyph kind="assistant" size={18} /><span>AI 模型设置</span></Link>
      </nav>
    </> : null}
  </main>;
}
