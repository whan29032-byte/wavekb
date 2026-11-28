import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AcademyCatalogShell } from "./academy-catalog-shell";
import { AcademyStoryFrame } from "./academy-story-frame";
import { CourseCatalog } from "./course-catalog";

const meta = {
  title: "Academy/Course catalog",
  component: CourseCatalog,
  parameters: { layout: "fullscreen", nextjs: { navigation: { pathname: "/courses" } } },
  decorators: [(Story) => <AcademyStoryFrame><AcademyCatalogShell section="courses"><Story /></AcademyCatalogShell></AcademyStoryFrame>],
  args: {
    catalog: [{
      mentor_id: "33333333-3333-4333-8333-333333333333", display_name: "林澈", headline: "波浪结构与交易复盘", bio: "", avatar_url: null,
      specialties: ["结构分析"], credentials: [], languages: ["中文"], verification_label: "认证导师",
      offers: [
        { id: "44444444-4444-4444-8444-444444444444", mentor_id: "33333333-3333-4333-8333-333333333333", name: "30 天结构课程", description: "围绕主计数、备选计数、失效条件与执行复盘进行连续辅导。", image_url: null, price_cents: 12800, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true, sort_order: 10 },
        { id: "55555555-5555-4555-8555-555555555555", mentor_id: "33333333-3333-4333-8333-333333333333", name: "90 天进阶复盘", description: "按真实交易记录持续校准结构判断、仓位边界与复盘方法。", image_url: null, price_cents: 29800, currency: "USDT", duration_days: 90, weekly_questions: 5, active: true, sort_order: 20 },
      ],
    }],
  },
} satisfies Meta<typeof CourseCatalog>;

export default meta;
type Story = StoryObj<typeof meta>;

// Deterministic local fixture: renders no checkout component and performs no external reads or writes.
export const PublishedOffers: Story = {};
