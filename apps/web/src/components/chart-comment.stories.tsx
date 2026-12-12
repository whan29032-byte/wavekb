import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PostComments } from "./post-comments";

const postId = "11111111-1111-4111-8111-111111111111";
const imageId = "22222222-2222-4222-8222-222222222222";
const chart = (path: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300">
  <defs><pattern id="grid" patternUnits="userSpaceOnUse" width="60" height="50"><path d="M60 0H0V50" fill="none" stroke="#243755"/></pattern></defs>
  <rect width="600" height="300" fill="#101d36"/><rect width="600" height="300" fill="url(#grid)"/>
  <path d="${path}" fill="none" stroke="#93dbd5" stroke-width="3.5" stroke-linejoin="round"/>
</svg>`)}`;

const meta = {
  title: "Community/Chart comment",
  component: PostComments,
  parameters: { layout: "fullscreen" },
  decorators: [(Story) => (
    <main className="mx-auto max-w-3xl px-4 py-8" onSubmitCapture={(event) => {
      event.preventDefault();
      event.stopPropagation();
    }}>
      <h1 className="mb-6 text-xl font-semibold">同图不同数浪 · 本地练习图</h1>
      <Story />
    </main>
  )],
  args: {
    postId,
    actorId: "44444444-4444-4444-8444-444444444444",
    activeMember: true,
    commentsEnabled: true,
    chartImages: [
      { id: imageId, alt: "转折点练习图", url: chart("M0 49L40 97L56 82L96 155L120 240L150 172L180 187L211 98L235 111L270 60L312 157L333 129L360 190L393 169L420 225L460 157L482 193L540 55L574 79L600 23") },
      { id: "33333333-3333-4333-8333-333333333333", alt: "另一张练习图", url: chart("M0 230L140 75L195 152L246 125L355 254L404 180L464 228L600 69") },
    ],
    comments: [{
      id: "example", post_id: postId, author_id: "other", parent_id: null, status: "visible", marker_key: null,
      created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
      body: `我把第二个高点当作 B 浪终点，你会怎么标？\n【数浪图 ${imageId}】 A(20%,80%) B(45%,20%) C(70%,75%)`,
      profiles: { id: "other", display_name: "练习示例", public_uid: null, avatar_url: null, role: "member" },
    }],
  },
} satisfies Meta<typeof PostComments>;

export default meta;
type Story = StoryObj<typeof meta>;
export const CompareCounts: Story = {};
