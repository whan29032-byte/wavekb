import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AcademyStoryFrame } from "./academy-story-frame";
import { MembershipPlansView } from "./membership-plans-view";
import { membershipPreviewCatalog } from "./membership-commerce.fixtures";
import { walletPreviewMine } from "./membership-wallet.fixtures";

const meta = {
  title: "Membership/PublicPlans",
  component: MembershipPlansView,
  parameters: { layout: "fullscreen", nextjs: { navigation: { pathname: "/membership/plans" } } },
  decorators: [(Story) => <AcademyStoryFrame><Story /></AcademyStoryFrame>],
  args: { catalog: membershipPreviewCatalog(), walletCatalog: walletPreviewMine().catalog, signedIn: false },
} satisfies Meta<typeof MembershipPlansView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const PublishedPaymentClosed: Story = {};
export const ServiceUnavailable: Story = { args: { catalog: null, error: "会员购买服务尚未部署，暂不可使用。" } };
// Fixture availability only. These links enter the real route shape without issuing a wallet request.
export const TestPurchasePreview: Story = { args: { walletCatalog: walletPreviewMine(true).catalog } };
