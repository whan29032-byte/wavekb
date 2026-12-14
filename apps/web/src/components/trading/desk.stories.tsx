import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SiteHeader } from "../site-header";
import { TradingWorkbenchDashboard } from "../trading-workbench-dashboard";
import { portfolioExample, publicRows } from "./desk.fixtures";
import { TradingRankings } from "./rankings";

const meta = {
  title: "Trading/Overview",
  parameters: { layout: "fullscreen" },
  decorators: [(Story) => <><SiteHeader accountNavigation={<span className="text-sm">本地示例</span>} /><Story /></>],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;
export const Rankings: Story = {
  parameters: { nextjs: { navigation: { pathname: "/leaderboard" } } },
  render: () => <TradingRankings rows={publicRows} />,
};
export const Empty: Story = { ...Rankings, render: () => <TradingRankings rows={[]} /> };
export const Offline: Story = { ...Rankings, render: () => <TradingRankings rows={null} /> };
export const LongValues: Story = { ...Rankings, render: () => <TradingRankings rows={[{
  ...publicRows[0], display_name: "观察者与超长中文名称ABC".repeat(4), return_rate: -2.34567,
  current_equity_usdt: "9007199254740993.99", cumulative_profit_usdt: "-12345678901234567.123",
}]} /> };

export const Portfolio: Story = {
  parameters: { nextjs: { navigation: { pathname: "/workbench" } } },
  beforeEach: ({ parameters }) => {
    const original = window.fetch;
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.pathname === "/api/trading/workbench") {
        const workbench = portfolioExample(url.searchParams);
        if (parameters.gaps) return Response.json({ workbench: {
          ...workbench, status: { kind: "partial", messages: ["部分日期缺少估值"] },
          series: workbench.series.map((p, i) => i % 7 === 3 ? { ...p, cumulative_profit_usd: null } : p),
        } });
        return Response.json({ workbench });
      }
      if (url.pathname.startsWith("/api/")) return new Response(null, { status: 403 });
      return original(input, init);
    };
    return () => { window.fetch = original; };
  },
  render: () => <TradingWorkbenchDashboard actorId="local-preview" liveMarketEnabled requireAuthSession={false} />,
};
export const Gaps: Story = {
  ...Portfolio, parameters: { ...Portfolio.parameters, gaps: true },
};
