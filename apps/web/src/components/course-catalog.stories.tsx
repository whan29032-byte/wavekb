import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { buildCourseCatalog } from "@/lib/mentor/academy-courses";
import { AcademyCatalogShell } from "./academy-catalog-shell";
import { AcademyStoryFrame } from "./academy-story-frame";
import { CourseCatalog } from "./course-catalog";

const meta = {
  title: "Academy/Course catalog",
  component: CourseCatalog,
  parameters: { layout: "fullscreen", nextjs: { navigation: { pathname: "/subscribe" } } },
  decorators: [(Story) => <AcademyStoryFrame><AcademyCatalogShell section="courses"><Story /></AcademyCatalogShell></AcademyStoryFrame>],
  args: {
    availability: {
      "33333333-3333-4333-8333-333333333333": "open",
      "77777777-7777-4777-8777-777777777777": "open",
    },
    courses: buildCourseCatalog({ courses: [], standalone_excluded_offer_ids: [] }, [{
      mentor_id: "33333333-3333-4333-8333-333333333333", display_name: "林澈", headline: "波浪结构与交易复盘", bio: "", avatar_url: null,
      specialties: ["结构分析"], credentials: [], languages: ["中文"], verification_label: "认证导师",
      offers: [
        { id: "44444444-4444-4444-8444-444444444444", mentor_id: "33333333-3333-4333-8333-333333333333", name: "30 天结构课程", description: "围绕主计数、备选计数、失效条件与执行复盘进行连续辅导。", image_url: null, price_cents: 12800, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true, sort_order: 10 },
        { id: "55555555-5555-4555-8555-555555555555", mentor_id: "33333333-3333-4333-8333-333333333333", name: "90 天进阶复盘", description: "按真实交易记录持续校准结构判断、仓位边界与复盘方法。", image_url: null, price_cents: 29800, currency: "USDT", duration_days: 90, weekly_questions: 5, active: true, sort_order: 20 },
      ],
    }]),
  },
} satisfies Meta<typeof CourseCatalog>;

export default meta;
type Story = StoryObj<typeof meta>;

// Deterministic local fixture: renders no checkout component and performs no external reads or writes.
export const PublishedOffers: Story = {};

export const NoDescription: Story = {
  args: { courses: meta.args.courses.slice(0, 1).map((course) => ({ ...course, description: "" })) },
};

export const GroupedCourses: Story = {
  args: {
    courses: buildCourseCatalog({ courses: [{
      id: "66666666-6666-4666-8666-666666666666", title: "波浪结构与交易复盘", description: "用主计数、备选计数和失效条件建立稳定的复盘流程。", image_url: null, sort_order: 10,
      instructors: [
        { mentor_id: "33333333-3333-4333-8333-333333333333", mentor_name: "林澈", mentor_headline: "波浪结构与交易复盘", offer_id: "44444444-4444-4444-8444-444444444444", price_cents: 12800, duration_days: 30, weekly_question_limit: 3 },
        { mentor_id: "77777777-7777-4777-8777-777777777777", mentor_name: "周宁（专注波浪结构、风险控制与多周期交易复盘）", mentor_headline: "长期跟踪情景变化与交易执行，帮助学员养成独立复盘的习惯。", offer_id: "55555555-5555-4555-8555-555555555555", price_cents: 29800, duration_days: 90, weekly_question_limit: 5 },
      ],
    }, {
      id: "88888888-8888-4888-8888-888888888888", title: "波浪理论基础", description: "认识波浪结构的基本概念。", image_url: null, sort_order: 20, instructors: [],
    }, {
      id: "99999999-9999-4999-8999-999999999999", title: "情景推演练习", description: "从分析走向盘面推演。", image_url: null, sort_order: 30,
      instructors: [
        { mentor_id: "33333333-3333-4333-8333-333333333333", mentor_name: "林澈", mentor_headline: "波浪结构与交易复盘", offer_id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", price_cents: 5800, duration_days: 14, weekly_question_limit: 2 },
      ],
    }], standalone_excluded_offer_ids: [] }, []),
  },
};

export const MixedAvailability: Story = {
  args: {
    courses: GroupedCourses.args!.courses,
    availability: {
      "33333333-3333-4333-8333-333333333333": "closed",
      "77777777-7777-4777-8777-777777777777": "unknown",
    },
  },
};
