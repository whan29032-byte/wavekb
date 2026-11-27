import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { MentorManagement } from "./mentor-management";

const mentorId = "33333333-3333-4333-8333-333333333333";
const meta = {
  title: "Academy/Mentor course management",
  component: MentorManagement,
  parameters: { layout: "padded" },
  args: {
    initialSettings: {
      profile: { id: mentorId, owner_id: "fixture", display_name: "林澈", headline: "", bio: "", avatar_url: null, specialties: [], credentials: [], languages: [], verification_label: "认证导师", active: true, sort_order: 10, created_at: "2026-01-01", updated_at: "2026-01-01" },
      offers: [{
        id: "44444444-4444-4444-8444-444444444444", mentor_id: mentorId, name: "30 天结构课程",
        description: "围绕主计数、备选计数、失效条件与执行复盘进行连续辅导。",
        image_url: `/storage/v1/object/public/mentor-course-covers/${mentorId}/44444444-4444-4444-8444-444444444444/cover.webp`, price_cents: 12800, currency: "USDT",
        duration_days: 30, weekly_questions: 3, active: true, sort_order: 10,
      }],
      payment_methods: [],
    },
    initialStudents: [],
    initialClaims: [],
  },
} satisfies Meta<typeof MentorManagement>;

export default meta;

export const CourseCoverEditor: StoryObj<typeof meta> = {};
