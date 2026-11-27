import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { MentorCatalogItem } from "@wavekb/domain";
import { AcademyBrand } from "./academy-brand";
import { AcademyPageShell } from "./academy-page-shell";
import { MentorAcademyCatalog, MentorSettlementRail } from "./mentor-academy-catalog";
import { MobileNavigation } from "./mobile-navigation";
import { SiteNavigation } from "./site-navigation";

const mentor: MentorCatalogItem = {
  mentor_id: "33333333-3333-4333-8333-333333333333",
  display_name: "视觉验收导师甲",
  headline: "一对一结构分析",
  bio: "",
  avatar_url: null,
  specialties: ["波浪理论", "交易复盘"],
  credentials: [],
  languages: ["中文"],
  verification_label: "认证导师",
  offers: [{ id: "44444444-4444-4444-8444-444444444444", name: "结构课程", description: "", image_url: null, price_cents: 8800, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true }],
};

const meta = {
  title: "Academy/Mentor catalog",
  component: MentorAcademyCatalog,
  parameters: { layout: "fullscreen", nextjs: { navigation: { pathname: "/mentors" } } },
  decorators: [(Story) => <>
    <aside className="academy-site-rail"><AcademyBrand /><SiteNavigation /></aside>
    <header className="academy-mobile-header"><AcademyBrand compact /><MobileNavigation /></header>
    <main className="academy-site-content">
      <AcademyPageShell title="导师" description="选择导师，查看课程与一对一服务方案。" footerRail={<MentorSettlementRail />}>
        <Story />
      </AcademyPageShell>
    </main>
  </>],
  args: {
    hideHeading: true,
    plans: [{ key: "vip", mentor_discount_bps: 1000 }, { key: "svip", mentor_discount_bps: 2000 }],
    catalog: [mentor, {
      ...mentor,
      mentor_id: "55555555-5555-4555-8555-555555555555",
      display_name: "视觉验收导师乙",
      headline: "交易计划与复盘",
      specialties: ["风险管理"],
      offers: [{ ...mentor.offers[0], id: "66666666-6666-4666-8666-666666666666", name: "风险管理课程", price_cents: 12800 }],
    }],
  },
} satisfies Meta<typeof MentorAcademyCatalog>;

export default meta;
type Story = StoryObj<typeof meta>;

// Storybook-only data exercises the layout independently of a live account.
export const Published: Story = {};
export const Empty: Story = { args: { catalog: [] } };
export const Unavailable: Story = { args: { catalog: null } };
