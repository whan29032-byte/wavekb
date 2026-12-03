import { Card } from "@wavekb/ui";
import type { AnalyticsOverview } from "@/lib/analytics/dashboard-server";

const areaLabels: Record<string, string> = {
  home: "首页",
  community: "社区",
  library: "图书馆",
  knowledge: "知识库",
  tools: "工具",
  account: "账号",
  membership: "会员",
  learning: "课程与导师",
  research: "研报",
  other: "其他栏目",
};

const sourceLabels: Record<string, string> = {
  direct: "直接访问／来源未知",
  search: "搜索引擎",
  social: "社交平台",
  external: "其他站外链接",
  internal: "站内链接",
};

const eventLabels: Record<string, string> = {
  reading_start: "打开阅读",
  reading_search: "使用阅读搜索",
  community_open: "打开社区",
  post_published: "发布帖子",
  comment_published: "发布评论",
  tool_open: "打开工具",
  login_completed: "登录成功",
  sign_up_completed: "邮箱注册成功",
  uid_activated: "激活 UID",
  checkout_open: "打开结账",
};

const funnelStages = [
  { key: "visited", label: "访问网站" },
  { key: "signup", label: "完成邮箱注册" },
  { key: "activated", label: "激活 UID" },
];

const whole = new Intl.NumberFormat("zh-CN");
const concise = new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 });
const decimal = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });
const percentage = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 });
const tableStyles = {
  table: "w-full table-fixed text-sm tabular-nums [overflow-wrap:anywhere] @max-[13rem]:block",
  head: "text-muted-foreground @max-[13rem]:sr-only",
  row: "border-t border-border-subtle @max-[13rem]:grid @max-[13rem]:gap-1 @max-[13rem]:py-2",
  name: "py-2.5 pr-2 text-left font-normal @max-[13rem]:p-0 @max-[13rem]:font-semibold",
};

function share(value: number, total: number) {
  return total > 0 ? percentage.format(value / total) : "—";
}

function TableValue({ label, value }: { label: string; value: string }) {
  return (
    <td role="cell" className="py-2.5 pl-1 text-right @max-[13rem]:flex @max-[13rem]:flex-wrap @max-[13rem]:justify-between @max-[13rem]:gap-x-2 @max-[13rem]:p-0 @max-[13rem]:text-left">
      <span aria-hidden="true" className="hidden text-muted-foreground @max-[13rem]:inline">{label}</span>
      <span className="min-w-0">{value}</span>
    </td>
  );
}

function Trend({ trend }: { trend: AnalyticsOverview["trend"] }) {
  const top = Math.max(4, Math.ceil(Math.max(0, ...trend.flatMap(({ views, visitors }) => [views, visitors])) / 4) * 4);
  const grid = [1, 0.75, 0.5, 0.25, 0];
  const toLine = (metric: "views" | "visitors") => trend.map((day, index) => {
    const x = trend.length === 1 ? 300 : index / (trend.length - 1) * 600;
    const y = 160 - day[metric] / top * 160;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ");
  const last = trend.at(-1);
  const labels = [trend[0], trend[Math.floor((trend.length - 1) / 2)], last]
    .filter((point, index, all): point is (typeof trend)[number] => point !== undefined && all.indexOf(point) === index);

  return (
    <Card asChild className="@container grid min-w-0 content-start gap-4 p-3 sm:p-5 md:p-6">
      <section aria-labelledby="analytics-trend-title">
        <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <h2 id="analytics-trend-title" className="text-lg font-semibold">访问趋势</h2>
          <ul aria-label="图例" className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <li className="flex items-center gap-2"><span aria-hidden="true" className="w-5 border-t-2 border-primary" />页面浏览</li>
            <li className="flex items-center gap-2"><span aria-hidden="true" className="w-5 border-t-2 border-dashed border-muted-foreground" />独立浏览器</li>
          </ul>
        </header>
        <figure className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2">
          <div aria-hidden="true" className="flex flex-col justify-between text-right text-xs leading-none text-muted-foreground tabular-nums">
            {grid.map((tick) => <span key={tick}>{concise.format(top * tick)}</span>)}
          </div>
          <svg viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true" focusable="false" className="h-40 w-full overflow-visible sm:h-52">
            {grid.map((tick) => <line key={tick} x1="0" x2="600" y1={(1 - tick) * 160} y2={(1 - tick) * 160} className="stroke-border" vectorEffect="non-scaling-stroke" />)}
            {trend.length === 1 ? (
              <>
                <circle cx="300" cy={160 - trend[0].views / top * 160} r="3" className="fill-primary" />
                <circle cx="300" cy={160 - trend[0].visitors / top * 160} r="2" className="fill-muted-foreground" />
              </>
            ) : (
              <>
                <polyline points={toLine("views")} fill="none" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-primary" />
                <polyline points={toLine("visitors")} fill="none" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="stroke-muted-foreground" />
              </>
            )}
          </svg>
          <figcaption className="col-start-2 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            {labels.map(({ date }) => <time key={date} dateTime={date}>{date.slice(5)}</time>)}
          </figcaption>
        </figure>
        <details className="border-t border-border pt-2">
          <summary className="min-h-11 cursor-pointer rounded-control py-3 text-sm font-medium text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring">查看每日数值</summary>
          <table role="table" className={tableStyles.table}>
            <caption className="sr-only">每日访问数据（UTC）</caption>
            <thead role="rowgroup" className={tableStyles.head}>
              <tr role="row">
                <th scope="col" className="w-2/5 py-2 text-left font-medium">日期</th>
                <th scope="col" className="py-2 text-right font-medium">页面浏览</th>
                <th scope="col" className="py-2 text-right font-medium">独立浏览器</th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="@max-[13rem]:block">
              {trend.map(({ date, views, visitors }) => (
                <tr key={date} role="row" className={tableStyles.row}>
                  <th scope="row" role="rowheader" className={tableStyles.name}><time dateTime={date}>{date}</time></th>
                  <TableValue label="页面浏览" value={whole.format(views)} />
                  <TableValue label="独立浏览器" value={whole.format(visitors)} />
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
    </Card>
  );
}

function Funnel({ funnel }: { funnel: AnalyticsOverview["funnel"] }) {
  const stages = funnelStages.map((stage) => ({ ...stage, count: funnel.find(({ key }) => key === stage.key)?.sessions ?? 0 }));
  const first = stages[0].count;

  return (
    <Card asChild className="grid min-w-0 content-start gap-4 p-3 sm:p-5 md:p-6">
      <section aria-labelledby="analytics-funnel-title">
        <header className="grid gap-1">
          <h2 id="analytics-funnel-title" className="text-lg font-semibold">注册转化</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">从访问网站开始，按同一会话内的完成顺序统计。</p>
        </header>
        <ol className="grid gap-4">
          {stages.map(({ key, label, count }, index) => (
            <li key={key} className="grid min-w-0 gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-sm font-medium">{label}</span>
                <span className="text-sm tabular-nums [overflow-wrap:anywhere]">{whole.format(count)} 次会话</span>
              </div>
              <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-surface-subtle">
                <div className="h-full rounded-full bg-primary" style={{ width: `${first > 0 ? Math.min(1, count / first) * 100 : 0}%` }} />
              </div>
              {index > 0 ? <p className="text-xs text-muted-foreground tabular-nums">占上一步 {share(count, stages[index - 1].count)}</p> : null}
            </li>
          ))}
        </ol>
      </section>
    </Card>
  );
}

function MetricTable({ title, columns, rows, empty, className = "" }: { title: string; columns: [string, string]; rows: { key: string; label: string; first: string; second: string }[]; empty: string; className?: string }) {
  return (
    <Card asChild className={`@container grid min-w-0 content-start gap-3 p-3 sm:p-5 md:p-6 ${className}`}>
      <section aria-label={title}>
        <h2 className="text-lg font-semibold">{title}</h2>
        {rows.length ? (
          <table role="table" className={tableStyles.table}>
            <caption className="sr-only">{title}</caption>
            <thead role="rowgroup" className={tableStyles.head}>
              <tr role="row">
                <th scope="col" className="w-[42%] py-2 pr-2 text-left font-medium">项目</th>
                <th scope="col" className="py-2 text-right font-medium">{columns[0]}</th>
                <th scope="col" className="py-2 text-right font-medium">{columns[1]}</th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="@max-[13rem]:block">
              {rows.map(({ key, label, first, second }) => (
                <tr key={key} role="row" className={tableStyles.row}>
                  <th scope="row" role="rowheader" className={tableStyles.name}>{label}</th>
                  <TableValue label={columns[0]} value={first} />
                  <TableValue label={columns[1]} value={second} />
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm leading-relaxed text-muted-foreground">{empty}</p>}
      </section>
    </Card>
  );
}

export function AnalyticsDashboard({ overview }: { overview: AnalyticsOverview }) {
  const { totals, trend, funnel, sources, areas, events } = overview;
  const metrics = [
    { label: "页面浏览", value: whole.format(totals.views), detail: "纳入统计的页面访问次数" },
    { label: "独立浏览器", value: whole.format(totals.visitors), detail: "按匿名浏览器标识去重" },
    { label: "访问会话", value: whole.format(totals.sessions), detail: "有页面浏览记录的会话" },
    { label: "每次会话浏览", value: totals.sessions > 0 ? decimal.format(totals.views / totals.sessions) : "—", detail: "页面浏览 ÷ 访问会话" },
  ];
  const hasData = totals.views > 0 || events.some(({ count }) => count > 0);
  const sourceTotal = sources.reduce((sum, row) => sum + row.sessions, 0);
  return (
    <>
      <Card asChild padding="none" className="min-w-0 overflow-hidden">
        <dl aria-label="流量概览" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-px bg-border-subtle">
          {metrics.map(({ label, value, detail }) => (
            <div key={label} className="grid min-w-0 content-start gap-2 bg-surface p-3 sm:p-5">
              <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-semibold leading-tight tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-3xl">{value}</dd>
              <dd className="text-xs leading-relaxed text-muted-foreground">{detail}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {hasData ? (
        <>
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Trend trend={trend} />
            <Funnel funnel={funnel} />
          </div>
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <MetricTable title="来访来源" columns={["会话数", "占比"]} empty="这个时间范围内还没有来访记录。"
              rows={sources.map(({ key, sessions }) => ({ key, label: sourceLabels[key] ?? "其他来源", first: whole.format(sessions), second: share(sessions, sourceTotal) }))} />
            <MetricTable title="各栏目浏览" columns={["页面浏览", "独立浏览器"]} empty="这个时间范围内还没有栏目访问。"
              rows={areas.map(({ key, views, visitors }) => ({ key, label: areaLabels[key] ?? "其他栏目", first: whole.format(views), second: whole.format(visitors) }))} />
            <MetricTable title="关键行为" columns={["次数", "会话数"]} empty="这个时间范围内还没有关键行为。" className="lg:col-span-2 xl:col-span-1"
              rows={events.filter(({ key }) => key !== "page_view").map(({ key, count, sessions }) => ({ key, label: eventLabels[key] ?? "其他行为", first: whole.format(count), second: whole.format(sessions) }))} />
          </div>
        </>
      ) : (
        <Card asChild variant="subtle">
          <section aria-labelledby="analytics-empty-title" className="grid gap-2">
            <h2 id="analytics-empty-title" className="text-lg font-semibold">这个时间范围内还没有统计数据</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">有页面访问或关键行为进入统计后，这里会显示趋势、来源与转化。</p>
          </section>
        </Card>
      )}
      <p className="text-sm leading-relaxed text-muted-foreground">
        只统计配置采集的栏目与操作。独立浏览器是估算值，同一人使用多个设备可能计为多个浏览器。
      </p>
    </>
  );
}
