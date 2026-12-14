import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { CommunityPost } from "@wavekb/domain";
import { CommunityBoard } from "./community-board";
import { HomeCommunity } from "./home-community";
import { PostCard } from "./post-card";
import { SiteHeader } from "./site-header";
import home from "@/app/home.module.css";

// Local examples only. These charts do not represent any live instrument.
function illustration(variant: "pullback" | "channel") {
  const pullback = variant === "pullback";
  const points = pullback
    ? "24,40 49,80 68,65 111,137 147,104 166,125 212,84 246,137 266,113 296,174 315,147 354,210 392,172 413,186 456,128"
    : "24,213 50,178 74,190 123,124 160,166 189,136 212,152 256,85 284,110 314,69 353,116 401,61 418,82 456,37";
  const accent = pullback ? "#654da4" : "#136961";
  const labels = pullback
    ? '<text x="99" y="166">A</text><text x="204" y="65">B</text><text x="345" y="240">C</text><path d="M24 40L354 210"/>'
    : '<text x="111" y="103">1</text><text x="154" y="196">2</text><text x="308" y="48">3</text><path d="M29 150L418 23M29 214L418 93"/>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270">
    <rect width="480" height="270" fill="${pullback ? "#f5f3fc" : "#f1f8f7"}"/>
    <path d="M0 54H480M0 108H480M0 162H480M0 216H480M80 0V270M160 0V270M240 0V270M320 0V270M400 0V270" stroke="${accent}" opacity=".12"/>
    <polygon points="24,270 ${points} 456,270" fill="${accent}" opacity=".07"/>
    <polyline points="${points}" stroke="${accent}" fill="none" stroke-width="4" stroke-linejoin="round"/>
    <g font-size="23" font-family="sans-serif" fill="${accent}" stroke="${accent}" stroke-dasharray="5 4">${labels}</g>
  </svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

function example(uid: number, name: string, title: string, body: string, chart?: "pullback" | "channel") {
  const id = `example-${uid}`;
  const post: CommunityPost = {
    id, board: "case_submission", title, body, author_id: id, status: "published",
    created_at: "2026-12-01", updated_at: "2026-12-01", external_url: null, external_kind: null,
    external_references: [], timeline_nodes: [], chart_package: null, comments_enabled: true,
    view_count: uid % 100 + 88, like_count: uid % 10 + 3,
    post_images: chart ? [{ id: "cover", storage_path: `${id}/${id}/chart.png`, sort_order: 0 }] : [],
    profiles: { id, public_uid: uid, display_name: name, avatar_url: null, role: "member" },
  };
  return { post, previews: chart ? [{ url: illustration(chart), alt: title + "的教学示意图" }] : [] };
}

const examples = [
  example(12345, "林舟", "这段回调，A 浪的终点该放在哪里？",
    "先看图里的两个低点。把 A 放在第一个低点，后面的反弹可以数出三段。如果移到第二个低点，前面的结构还成立吗？", "pullback"),
  example(23456, "海岸线", "同一段上升走势，两种数浪方案怎么取舍？",
    "【分析对象】\n品种：指数　市场：股指　周期：日线\n\n【首选计数】\n第三浪延长，第四浪还在整理。\n\n【备选计数】\n上一轮推动已经结束，当前处于调整浪。\n\n【失效条件】\n若第四浪进入第一浪价格区间，重新检验推动浪。", "channel"),
  example(34567, "问潮", "从周线切到日线后，你会怎样确认浪级？",
    "周线看起来是一整段调整，日线却出现两个相似的锯齿。把中间的横盘算作连接浪，会不会更合理？"),
];

const meta = {
  title: "Community/Board",
  component: CommunityBoard,
  parameters: { layout: "fullscreen", nextjs: { navigation: { pathname: "/community/case_submission" } } },
  render: (args) => <><SiteHeader accountNavigation={<span className="text-sm">本地预览</span>} /><CommunityBoard {...args} /></>,
  args: { board: "case_submission", entries: examples, total: examples.length, page: 1, hasNext: false, configured: true },
} satisfies Meta<typeof CommunityBoard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Feed: Story = {};
export const Visitor: Story = {
  args: { entries: examples.map(({ post }) => ({ post, previews: [] })) },
};
export const TextOnly: Story = {
  args: { entries: examples.slice(2), total: 1 },
};
export const HomeMember: Story = {
  parameters: { nextjs: { navigation: { pathname: "/" } } },
  args: {
    entries: examples.map((entry, index) => ({
      ...entry,
      post: { ...entry.post, board: (["question_answers", "case_submission", "idea_sharing"] as const)[index] },
    })),
  },
  render: ({ entries }) => (
    <main className={`nyatwa-landing ${home.home}`}>
      <HomeCommunity>
        <ul role="list" aria-label="最近发布的帖子" className={home.discussions}>
          {entries.map(({ post, previews }) => (
            <li key={post.id}><PostCard post={post} compact previews={previews} /></li>
          ))}
        </ul>
      </HomeCommunity>
    </main>
  ),
};
export const ChooseBoard: Story = {
  play: ({ canvasElement }) => {
    canvasElement.querySelector<HTMLButtonElement>('button[popovertarget="board-destinations"]')?.click();
  },
};
export const LongText: Story = {
  args: { entries: [example(45678, "观察与记录".repeat(4), "很长的中文标题和连续符号".repeat(7), "ABC0123456789".repeat(18), "pullback")], total: 1 },
};
export const Unavailable: Story = { args: { entries: [], configured: false, total: 0 } };
