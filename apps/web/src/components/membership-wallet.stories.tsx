import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { MembershipWalletSummary } from "./membership-wallet";
import { walletPreviewMine, walletPreviewOrder, walletPreviewVerification } from "./membership-wallet.fixtures";
import { membershipPreviewCatalog } from "./membership-commerce.fixtures";
import { AcademyPageShell } from "./academy-page-shell";

const meta = { title: "Membership/Wallet", component: MembershipWalletSummary, parameters: { layout: "fullscreen", docs: { description: { component: "确定性虚拟预览：不读取账号、不访问网络、不写入订单，付款与复制操作均禁用。" } } }, decorators: [(Story) => <AcademyPageShell eyebrow="ACADEMY CITY · MEMBERSHIP" title="订阅" description="选择年度 VIP 或 SVIP，并在站内通过 USDT 钱包完成一次性付款。不会自动续费。"><Story /></AcademyPageShell>], args: { mine: walletPreviewMine(true), plans: membershipPreviewCatalog(true).plans, preview: true, onRefresh: () => {}, onRecover: () => {}, onCreate: () => {}, onSubmit: () => {} } } satisfies Meta<typeof MembershipWalletSummary>;
export default meta;
type Story = StoryObj<typeof meta>;
export const AnnualCheckout: Story = {};
export const SelectedAnnual: Story = { args: { initialPlanKey: "svip" } };
export const Unconfigured: Story = { args: { mine: walletPreviewMine() } };
export const Pending: Story = { args: { mine: { ...walletPreviewMine(true), orders: [walletPreviewOrder()] } } };
export const Checking: Story = { args: { mine: { ...walletPreviewMine(true), orders: [walletPreviewOrder()], verifications: [walletPreviewVerification()] } } };
export const WaitingConfirmation: Story = { args: { mine: { ...walletPreviewMine(true), orders: [walletPreviewOrder()], verifications: [walletPreviewVerification("waiting")] } } };
export const Review: Story = { args: { mine: { ...walletPreviewMine(true), orders: [walletPreviewOrder("review")], verifications: [walletPreviewVerification("review")] } } };
export const Paid: Story = { args: { mine: { ...walletPreviewMine(true), orders: [walletPreviewOrder("paid")], verifications: [walletPreviewVerification("settled")], effective: { ...walletPreviewMine().effective, has_vip: true, membership_tier: "vip", ai_daily_limit: 50, mentor_discount_bps: 1000 }, purchase_grants: [{ id: "00000000-0000-4000-8000-000000000114", order_id: walletPreviewOrder().id, plan_key: "vip", title: "VIP 会员", benefits: {}, ai_daily_limit: 50, mentor_discount_bps: 1000, starts_at: "2099-10-10T00:10:00Z", ends_at: "2099-11-10T00:10:00Z", status: "active" }] } } };
export const MultipleNetworks: Story = { args: { mine: walletPreviewMine(true) } };
export const UnknownReceipt: Story = { args: { mine: walletPreviewMine(true), blocked: true, hasAttempt: true, message: "结果仍不确定，原请求已保留。请先核对订单，不要重复转账。" } };
