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

import { PortfolioChart } from "./trading/portfolio-chart";
import { Attribution, TradeReviewList, providerLabels, type ReviewJump } from "./trading/trade-review-list";
import { tone } from "./trading/amounts";
import styles from "./trading/desk.module.css";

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
      className={`group ${styles.manage}`}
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

type DashboardProps = {
  actorId: string;
  liveMarketEnabled?: boolean;
  requireAuthSession?: boolean;
};

export function TradingWorkbenchDashboard(props: DashboardProps) {
  // A different member must never inherit the last account's rows or active filters.
  return <Dashboard key={props.actorId} {...props} />;
}

function Dashboard({
  actorId,
  liveMarketEnabled = false,
  requireAuthSession = true,
}: DashboardProps) {
  const review = useRef<ReviewJump>(null);
  const [range, setRange] = useState<TradingRange>("30d");
  const [provider, setProvider] = useState("");
  const [connectionId, setConnectionId] = useState("");
  const [data, setData] = useState<TradingWorkbenchView | null>(null);
  const [settledRequest, setSettledRequest] = useState("");
  const [failure, setFailure] = useState<{ request: string; message: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [accounts, setAccounts] = useState<TradingWorkbenchView["connections"]>([]);
  const timezone = browserTimezone();
  const requestKey = `${range}|${provider}|${connectionId}|${timezone}|${refreshKey}`;

  useEffect(() => {
    let active = true;
    void getTradingWorkbench({ range, provider: provider || undefined, connectionId: connectionId || undefined, timezone })
      .then(value => {
        if (!active) return;
        setData(value);
        setFailure(null);
        // Filtered replies contain just the chosen connection. Keep sibling accounts selectable.
        if (!connectionId) setAccounts(value.connections);
      })
      .catch(() => { if (active) setFailure({ request: requestKey, message: "交易数据暂时无法读取，请稍后重试。" }); })
      .finally(() => { if (active) setSettledRequest(requestKey); });
    return () => { active = false; };
  }, [range, provider, connectionId, timezone, requestKey]);

  const loading = settledRequest !== requestKey;
  const error = failure?.request === requestKey ? failure.message
    : !loading && data?.status.kind === "error" ? "交易数据暂时无法读取，请稍后重试。" : "";

  const availableAccounts = accounts.filter(item => !provider || item.provider === provider);
  const result = !loading && !error ? data : null;
  const pending = result?.trades.filter(t => t.review_status === "none").length ?? 0;
  return <main data-testid="workbench-dashboard" className={styles.page}>
    <div className={styles.heading}>
      <PageHeader title="交易工作台" className={styles.title}
        description={<span className={styles.private}><SiteGlyph kind="security" size={16} />仅当前账号可见</span>}
      />
      {result && result.trades.length > 0 && <button type="button" className={styles.jump}
        onClick={() => review.current?.open(pending > 0)} aria-controls="workbench-trades">
        {pending ? `待复盘 ${pending} 笔` : "查看交易"}<CaretRight size={15} aria-hidden />
      </button>}
      {liveMarketEnabled && <Button asChild variant="secondary" className={styles.market}>
        <Link href="/workbench/market"><SiteGlyph kind="market" size={18} />实时行情</Link>
      </Button>}
      <WorkbenchAccountManagement actorId={actorId} requireAuthSession={requireAuthSession} />
    </div>

    <section className={styles.filters} aria-label="工作台筛选">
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
      <Button variant="secondary" disabled={loading} onClick={() => setRefreshKey(value => value + 1)}>
        <ArrowsClockwise aria-hidden size={17} />刷新数据
      </Button>
    </section>
    {loading ? <p role="status" className="rounded-card border border-dashed border-border p-8 text-sm text-muted-foreground">正在读取已发布交易数据…</p> : null}
    {error ? (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-destructive/30 bg-destructive-surface p-4 text-sm text-destructive">
        <p className="flex items-center gap-2"><WarningCircle aria-hidden size={20} className="shrink-0" />{error}</p>
        <Button type="button" variant="secondary" onClick={() => setRefreshKey((value) => value + 1)}><ArrowsClockwise aria-hidden />重试</Button>
      </div>
    ) : null}
    {result ? <DashboardContent review={review} key={requestKey} data={result} /> : null}
      <nav className={styles.tools} aria-label="工作台次级入口">
        <Link className={secondaryLinkClass} href="/workbench/entries/new?kind=journal"><SiteGlyph kind="record" size={18} /><span>私人记录</span></Link>
        <Link className={secondaryLinkClass} href="/workbench/entries/new?kind=draft"><SiteGlyph kind="report" size={18} /><span>研究草稿</span></Link>
        <Link className={secondaryLinkClass} href="/workbench/analysis/new?step=0"><SiteGlyph kind="analysis" size={18} /><span>历史分析工具</span></Link>
        <Link className={secondaryLinkClass} href="/workbench/ai"><SiteGlyph kind="assistant" size={18} /><span>AI 模型设置</span></Link>
      </nav>
  </main>;
}

function DashboardContent({ data, review }: { data: TradingWorkbenchView; review: React.Ref<ReviewJump> }) {
  const metricTones: Record<string, string | null> = {
    return: data.metrics?.time_weighted_return, profit: data.metrics?.cumulative_profit_usd, realized: data.metrics?.realized_net_pnl_usd,
  };
  return <>
    {data.status.kind === "no_connections" && <section className={styles.notice}>
      <h2>先连接一个只读交易账户</h2><p>在「管理交易账户」中选择 Binance、OKX、Bybit、Bitget 或 Exness。</p>
    </section>}
    {data.status.kind === "empty" && <p className={styles.notice} role="status">所选范围暂无已同步数据，请切换平台、账户或统计范围。</p>}
    {data.status.messages.length > 0 && (
      <section className="grid gap-2 rounded-card border border-warning/30 bg-warning-surface p-4 text-sm text-warning" aria-label="同步和覆盖状态">
        {data.status.messages.map(message => <p key={message} className="flex items-start gap-2"><WarningCircle aria-hidden className="mt-0.5 shrink-0" size={18} />{message}</p>)}
      </section>
    )}
    {data.headline_metrics.length > 0 && <section className={styles.metrics} aria-label="核心指标">
      {data.headline_metrics.map(item => <article key={item.key} data-testid={`headline-${item.key}`}>
        <span>{item.label}</span>
        <strong data-tone={tone(metricTones[item.key])}>{item.value}</strong>
      </article>)}
    </section>}
    <div className={styles.summary}>
      <PortfolioChart series={data.series} timezone={data.timezone} />
      <TradingPnlCalendar calendar={data.calendar} timezone={data.timezone} trades={data.trades} />
    </div>
    <div className={styles.lower}>
      <TradeReviewList ref={review} trades={data.trades} timezone={data.timezone} />
      <Attribution attributions={data.attributions} />
    </div>
  </>;
}
