import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ComponentProps } from "react";
import { compileStructuredPost } from "@/lib/community/research-catalog";
import { prices } from "@/lib/knowledge/wave-example";
import { PostComments } from "./post-comments";
import { PostEngagement } from "./post-engagement";
import { PostReading } from "./post-reading";

// Isolated teaching example built from the same series as the public worked example.
const points = prices.map((price, index) => `${48 + index * 64},${54 + (100 - price) * 4}`).join(" ");
const diagram = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 928 368">
  <rect width="928" height="368" fill="#f8f7fe"/>
  <g stroke="#dfdbef" stroke-width="1">
    ${[54, 118, 182, 246, 310].map((y) => `<path d="M30 ${y}H900"/>`).join("")}
    ${[112, 240, 368, 496, 624, 752, 880].map((x) => `<path d="M${x} 40V326"/>`).join("")}
  </g>
  <path d="M368 70H900" fill="none" stroke="#7d649f" stroke-width="2" stroke-dasharray="8 7"/>
  <polygon points="48,310 ${points} 880,310" fill="#826ee6" opacity=".09"/>
  <polyline points="${points}" stroke="#5745a9" stroke-width="4" fill="none" stroke-linejoin="round"/>
  <polyline points="48,54 368,214 560,118 880,310" stroke="#ac6827" stroke-width="2.5" stroke-dasharray="7 5" fill="none"/>
  <g font-family="sans-serif" font-size="22" font-weight="600" fill="#372c69" text-anchor="middle">
    <text x="48" y="37">100</text><text x="368" y="244">A 60</text>
    <text x="560" y="105">B 84</text><text x="868" y="342">C 36</text>
    <text x="827" y="56">90% · 96</text>
  </g>
  <g fill="#fff" stroke="#5745a9" stroke-width="4">
    <circle cx="48" cy="54" r="6"/><circle cx="368" cy="214" r="6"/><circle cx="560" cy="118" r="6"/><circle cx="880" cy="310" r="6"/>
  </g>
</svg>`);

const author = { id: "example", public_uid: null, display_name: "数浪练习示例", avatar_url: null, role: "member" };
const article: ComponentProps<typeof PostReading>["post"] = {
  id: "example", board: "case_submission", profiles: author,
  title: "反弹收回六成，能算平台形吗？",
  created_at: "2026-08-15T07:43:00.000Z", updated_at: "2026-08-15T08:10:00.000Z",
  body: compileStructuredPost({
    market: "", instrument: "教学示意图", timeframe: "", pattern: "zigzag", position: "浪B", direction: "down",
    thesis: "从 100 跌到 60，再回到 84。反弹收回了前一段跌幅的 **60%**，离平台形要求的 90% 还差 12 个点。",
    primaryCount: "把 60 作为 A 浪终点，再核对两侧下跌段是否具备驱动结构。",
    alternateCount: "如果 A 浪提前在 70 结束，就需要解释中间低于 70 的转折点。",
    evidence: "1. A 浪下跌 40 点，B 浪反弹 24 点。\n2. 以 60 为起点，回撤 90% 需要反弹至 96。",
    confirmation: "继续核对 A、B、C 内部是否能分成 5、3、5 浪。",
    invalidation: "若 B 浪越过 100，这个锯齿计数不再成立。",
    question: "如果只看见前八个转折点，你会把 A 浪的终点放在哪里？",
    application: "", notes: "",
  }, "case_submission"),
  timeline_nodes: [{
    id: "example-review", subject_type: "post", post_id: "example", private_entry_id: null, author_id: author.id,
    kind: "review", body: "回看原图，60 和 84 之间还有两个小转折。先统一观察级别，再比较不同标法。",
    created_at: "2026-08-21T10:20:00.000Z", research_timeline_images: [], profiles: author,
  }],
};
const image = { id: "example-chart", url: diagram, alt: "三段回调的教学示意图", caption: "虚线连接 A、B、C 三个转折点，水平线标出 90% 的回撤位置。" };
const plain = {
  ...article, board: "idea_sharing" as const, title: "两种数浪方案，怎样记录分歧？", timeline_nodes: [],
  body: "我把同一张图交给两位同学。一个人从最高点开始，另一个人从后面的反弹高点开始。两人都标出了五段，但他们说的第一浪并不是同一段。\n\n把时间轴放大以后，我才注意到，他们用的观察级别不同。于是我们先擦掉所有标签，只留下各自选择的转折点和理由。\n\n# 先把分歧写清楚\n我习惯在图旁边留两行。\n第一行记下最初的判断。\n第二行写明什么情况会让我改变判断。\n\n> 下一次打开图时，我能不能说清楚，当时究竟看到了什么？\n\n# 再对照后来发生的事\n我保留了最初的图。每次回看，只补上一条能解释变化的证据，这样就能分清哪些是原先的判断，哪些是后来才发现的线索。",
};

const meta = {
  title: "Community/Research detail",
  component: PostReading,
  parameters: { layout: "fullscreen" },
  args: {
    post: article, images: [image],
    engagement: <PostEngagement postId="example" initialViews={0} initialLikes={0} initialLiked={false} />,
    children: <PostComments postId="example" comments={[]} activeMember={false} commentsEnabled />,
  },
} satisfies Meta<typeof PostReading>;

export default meta;
type Story = StoryObj<typeof meta>;
export const CompleteResearchArticle: Story = {};
export const PlainArticle: Story = { args: { post: plain, images: [] } };
export const MultipleImages: Story = { args: { images: [image, { ...image, id: "second", alt: "转折点复查图" }] } };
