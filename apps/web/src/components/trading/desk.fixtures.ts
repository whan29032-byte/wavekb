import type { TradingLeaderboardEntry } from "@wavekb/domain";
import type { TradingWorkbenchView } from "@/lib/trading/workbench-repository";

// Synthetic display examples for isolated stories and tests only.
export const publicRows = [
  ["林舟", 0.3286, "23560.91", "5827.64"],
  ["听潮手记", 0.2691, "8174.56", "1733.54"],
  ["折线之间", 0.1842, "62480.18", "9720.64"],
  ["北屿", 0.1174, "12649.52", "1190.54"],
  ["岸边的观察者", 0.0753, "8221.43", "575.82"],
  ["纸上波浪", 0.0427, "3672.60", "128.69"],
  ["山岚", 0, "6405.04", "0"],
  ["海岸线", -0.0239, "18401.80", "-455.33"],
  ["见微", -0.0766, "4962.11", "-411.68"],
  ["湖畔笔记", -0.1264, "14269.68", "-2064.74"],
].map(([name, rate, equity, profit], index) => ({
  rank_no: index + 1, public_uid: 28015 + index * 1439, display_name: String(name),
  avatar_url: null, display_title: "", nameplate_style: "classic" as const,
  return_rate: Number(rate), current_equity_usdt: String(equity), cumulative_profit_usdt: String(profit),
  tracking_started_at: new Date(Date.UTC(2026, 2 + index % 7, 8 + index)).toISOString(),
  last_synced_at: new Date(Date.UTC(2026, 11, 14, 2, 36 - index * 2)).toISOString(),
})) satisfies Omit<TradingLeaderboardEntry, "user_id">[];

const profits = [0, 92, 75, 160, 74, -24, -108, 117, 168, 215, 162, 383, 352, 510, 461, 521, 378, 562, 705, 630, 720, 742, 691, 877, 952, 870, 872, 941, 1105, 1064, 1182];
const series = profits.map((profit, i) => ({
  at: new Date(Date.UTC(2026, 10, 14 + i, 2, 30)).toISOString(),
  equity_usd: String(20000 + profit), cumulative_profit_usd: String(profit),
}));
const trades = profits.slice(1).map((profit, i) => ({
  id: "cycle-" + i, revision: 1, provider: "binance", connection_id: "sample", account_label: "主账户", account_currency: "USDT",
  product: "usdt_perpetual", symbol: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BTCUSDT", "ETHUSDT"][i % 5],
  native_position_id: null, direction: i % 3 ? "long" : "short", opened_at: new Date(Date.UTC(2026, 10, 15 + i, 0, 20)).toISOString(),
  closed_at: series[i + 1].at, entry_price: "100", exit_price: "102", quantity: "1", realized_pnl: String(profit - profits[i]), fees: "0",
  funding_or_swap: "0", dividends: "0", net_pnl: String(profit - profits[i]), usd_net_pnl: String(profit - profits[i]),
  valuation_status: "approximate", completeness: "complete", review_status: i === 27 ? "needs_reconciliation" : i % 3 === 2 ? "none" : "saved", ai_status: "none",
} satisfies TradingWorkbenchView["trades"][number])).reverse();
const count = trades.filter(t => Number(t.net_pnl) > 0).length;
function attribution(key: "provider" | "account_label" | "symbol" | "direction", trades: TradingWorkbenchView["trades"]) {
  return [...new Set(trades.map(t => t[key]))].map(label => {
    const group = trades.filter(t => t[key] === label);
    return { key: label, label: label === "long" ? "多头" : label === "short" ? "空头" : label, trade_count: group.length,
      net_pnl_usd: String(group.reduce((v, t) => v + Number(t.usd_net_pnl), 0)) };
  });
}

export const exampleDesk: TradingWorkbenchView = {
  timezone: "Asia/Shanghai", range: "30d", status: { kind: "ready", messages: [] },
  connections: [{ id: "sample", provider: "binance", account_label: "主账户", account_identifier_mask: "••••1029", account_currency: "USDT",
    products: ["usdt_perpetual"], read_only_status: "verified", status: "active", public_enabled: false,
    history_coverage_started_at: series[0].at, equity_tracking_started_at: series[0].at, last_synced_at: series.at(-1)!.at,
    last_error_code: "", consecutive_failures: 0 }],
  metrics: { current_equity_usd: "21182", cumulative_profit_usd: "1182", time_weighted_return: ".0591", maximum_drawdown: ".0133",
    realized_net_pnl_usd: "1182", win_rate: String(count / 30), average_win_loss_ratio: null, profit_factor: null, closed_trade_count: 30,
    included_connection_count: 1, excluded_connection_count: 0, is_complete: true, incomplete_reasons: [] },
  headline_metrics: [
    { key: "equity", label: "当前权益", value: "US$21,182.00" }, { key: "profit", label: "累计净盈利", value: "US$1,182.00" },
    { key: "return", label: "收益率", value: "5.91%" }, { key: "drawdown", label: "最大回撤", value: "1.33%" },
    { key: "realized", label: "已实现净盈利", value: "US$1,182.00" }, { key: "win_rate", label: "胜率", value: (count / 30).toLocaleString("zh-CN", { style: "percent", maximumFractionDigits: 2 }) },
  ],
  series, trades,
  calendar: trades.map(t => ({ local_date: t.closed_at.slice(0, 10), trade_count: 1, net_pnl_usd: t.usd_net_pnl })),
  attributions: { provider: attribution("provider", trades), account: attribution("account_label", trades), symbol: attribution("symbol", trades), direction: attribution("direction", trades),
    session: [{ key: "08-16", label: "08-16 时", trade_count: 30, net_pnl_usd: "1182" }] },
};

export function portfolioExample(params: URLSearchParams): TradingWorkbenchView {
  const requested = params.get("range");
  const range = requested === "7d" || requested === "90d" || requested === "all" ? requested : "30d";
  if (params.has("providers") && params.get("providers") !== "binance") {
    return {
      ...exampleDesk, range, status: { kind: "empty", messages: [] }, headline_metrics: [],
      connections: [], series: [], trades: [], calendar: [],
      metrics: { ...exampleDesk.metrics, current_equity_usd: null, cumulative_profit_usd: null,
        time_weighted_return: null, maximum_drawdown: null, realized_net_pnl_usd: null, win_rate: null,
        closed_trade_count: 0, included_connection_count: 0, is_complete: false },
      attributions: { symbol: [], provider: [], account: [], direction: [], session: [] },
    };
  }
  if (range !== "7d") return { ...exampleDesk, range };
  const week = trades.slice(0, 7);
  const points = series.slice(-8);
  const initial = Number(points[0].equity_usd);
  const delta = Number(points.at(-1)!.equity_usd) - initial;
  const wins = week.filter(t => Number(t.net_pnl) > 0).length;
  const drawdown = 82 / 20952;
  const values: Record<string, string> = { profit: `US$${delta}.00`, realized: `US$${delta}.00`,
    return: `${(delta / initial * 100).toFixed(2)}%`, drawdown: `${(drawdown * 100).toFixed(2)}%`,
    win_rate: `${(wins / week.length * 100).toFixed(2)}%` };
  return {
    ...exampleDesk, range, trades: week, calendar: exampleDesk.calendar.slice(0, 7),
    metrics: { ...exampleDesk.metrics, cumulative_profit_usd: String(delta), realized_net_pnl_usd: String(delta),
      closed_trade_count: week.length, time_weighted_return: String(delta / initial), maximum_drawdown: String(drawdown),
      win_rate: String(wins / week.length) },
    headline_metrics: exampleDesk.headline_metrics.map(m => ({ ...m, value: values[m.key] ?? m.value })),
    series: points.map(p => ({ ...p, cumulative_profit_usd: String(Number(p.equity_usd) - initial) })),
    attributions: { symbol: attribution("symbol", week), provider: attribution("provider", week), account: attribution("account_label", week),
      direction: attribution("direction", week), session: [{ key: "08-16", label: "08-16 时", trade_count: week.length, net_pnl_usd: String(delta) }] },
  };
}
