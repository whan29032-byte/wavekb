import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { CommunityPost } from "@wavekb/domain";
import { PostCard } from "./post-card";
import type { PostPreview } from "./post-card-preview";

const post: CommunityPost = {
  id: "sample", board: "case_submission", title: "这段回调的起点应该标在哪？",
  body: "图中有两个转折点。我从前一个高点往下数了三段，换成后一个高点又像五段。大家会先看哪个级别？",
  author_id: "author", status: "published", created_at: "2026-12-01", updated_at: "2026-12-01",
  external_url: null, external_kind: null, external_references: [], timeline_nodes: [], chart_package: null,
  comments_enabled: true, post_images: [{ id: "cover", storage_path: "author/sample/chart.png", sort_order: 0 }],
  profiles: { id: "author", public_uid: 12345, display_name: "练习示例", avatar_url: null, role: "member" },
};

// Local illustration, no community account, storage or external data needed.
const chart = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270">
  <rect width="480" height="270" fill="#f4f1fe"/>
  <path d="M0 70H480M0 140H480M0 210H480M120 0V270M240 0V270M360 0V270" stroke="#d6cfec"/>
  <path d="M12 220L42 187L66 193L120 50L160 135L205 78L274 156L330 133L410 222L468 164" stroke="#514497" fill="none" stroke-width="5"/>
  <g fill="#402d85"><circle cx="120" cy="50" r="7"/><circle cx="205" cy="78" r="7"/>
  <text x="110" y="32" font-size="26">A</text><text x="195" y="60" font-size="26">B</text></g>
</svg>`)}`;

function PostExample({ post, previews, compact }: { post: CommunityPost; previews: PostPreview[]; compact?: boolean }) {
  return compact ? <PostCard post={post} compact previews={previews} /> : <PostCard post={post} withinBoard previews={previews} />;
}

const meta = {
  title: "Community/Post card",
  component: PostExample,
  parameters: { layout: "fullscreen" },
  decorators: [(Story) => <main className="mx-auto max-w-4xl px-4 py-8"><h2 className="type-heading">最新帖子</h2><Story /></main>],
  args: { post, previews: [{ url: chart, alt: "数浪练习图，标注两个备选起点 A 和 B" }] },
} satisfies Meta<typeof PostExample>;

export default meta;
type Story = StoryObj<typeof meta>;
export const WithChart: Story = {};
export const HomePreview: Story = { args: { compact: true } };
export const TextOnly: Story = { args: { post: { ...post, post_images: [], body: "确定分析级别以后，怎么选择数浪起点？" }, previews: [] } };
export const ImageUnavailable: Story = { args: { previews: [{ url: "data:image/png;base64,AA==", alt: "无法读取的图片" }] } };
