import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { MentorCatalogItem } from "@wavekb/domain";
import { AcademyCatalogShell } from "./academy-catalog-shell";
import { AcademyStoryFrame } from "./academy-story-frame";
import { MentorAcademyCatalog } from "./mentor-academy-catalog";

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
  parameters: { layout: "fullscreen", nextjs: { navigation: { pathname: "/subscribe" } } },
  decorators: [(Story) => <AcademyStoryFrame><AcademyCatalogShell section="mentors"><Story /></AcademyCatalogShell></AcademyStoryFrame>],
  args: {
    hideHeading: true,
    availability: {
      [mentor.mentor_id]: "open",
      "55555555-5555-4555-8555-555555555555": "closed",
    },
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
export const Unverified: Story = { args: { availability: { [mentor.mentor_id]: "unknown" } } };
export const Empty: Story = { args: { catalog: [] } };
export const Unavailable: Story = { args: { catalog: null } };
