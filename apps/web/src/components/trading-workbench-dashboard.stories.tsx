import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { TradingWorkbenchDashboard } from "./trading-workbench-dashboard";
import floating from "./social-desktop.module.css";

function WorkbenchWithFriendsFixture({ friendsInitiallyOpen }: { friendsInitiallyOpen: boolean }) {
  const [open, setOpen] = useState(friendsInitiallyOpen);

  return <>
    <div className="sticky top-0 z-20 h-16 border-b bg-background" aria-hidden="true" />
    <TradingWorkbenchDashboard actorId="00000000-0000-4000-8000-000000000001" liveMarketEnabled requireAuthSession={false} />
    {/* Actual floating-panel styles and default geometry; no social API or account data. */}
    {open ? <section aria-label="好友与聊天" data-floating-window="friends" data-edge="right"
      className={floating.friendPanel} style={{ left: "max(12px, calc(100vw - 324px))", top: 82 }}>
      <header className={floating.panelTitle}>
        <span>验收浮窗</span>
        <div className={floating.windowControls}>
          <button type="button" aria-label="关闭" onClick={() => setOpen(false)}>×</button>
        </div>
      </header>
      <div className={floating.panelTabs}>好友</div>
      <div className={floating.panelBody}>隔离验收，不读取好友资料。</div>
    </section> : <button type="button" aria-label="打开好友面板" className={floating.launcher}
      onClick={() => setOpen(true)}>好友</button>}
  </>;
}

const meta = {
  title: "Workbench/Account management with floating friends",
  component: WorkbenchWithFriendsFixture,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof WorkbenchWithFriendsFixture>;

export default meta;
type Story = StoryObj<typeof meta>;
export const DefaultOpen: Story = { args: { friendsInitiallyOpen: true } };
export const AlreadyClosed: Story = { args: { friendsInitiallyOpen: false } };
