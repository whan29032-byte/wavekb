import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { CommunityPost, EditableMemberProfile } from "@wavekb/domain";
import { AcademyStoryFrame } from "./academy-story-frame";
import { MemberProfileView } from "./member-profile-view";
import { ProfileSettings } from "./profile-settings";
import { YoutubeConnectionPanel } from "./youtube-connection";

const profile: EditableMemberProfile = {
  id: "00000000-0000-4000-8000-000000000001", public_uid: 28419, display_name: "听潮手记",
  role: "member", avatar_url: null, cover_url: null, cover_style: "midnight", nameplate_style: "classic",
  display_title: "波浪研究者", created_at: "2026-01-03", markets: ["黄金", "股指"], timeframes: ["日线", "4小时"],
  bio: "用日线判断方向，用 4 小时图记录每一次分歧。",
};
const post: CommunityPost = {
  id: "sample", author_id: profile.id, board: "idea_sharing", title: "横盘之后，怎样确认上一段调整已经结束？",
  body: "我把上周标出的三个转折点放回日线图，发现最后一个低点还没有突破前一段的通道。大家会等收盘确认吗？",
  status: "published", created_at: "2026-12-10", updated_at: "2026-12-10", external_url: null, external_kind: null,
  external_references: [], timeline_nodes: [], chart_package: null, post_images: [], comments_enabled: true,
  profiles: profile, view_count: 124, like_count: 9,
};
const meta = {
  title: "Member/Profile page", component: MemberProfileView,
  parameters: { layout: "fullscreen", nextjs: { navigation: { pathname: "/member/28419" } } },
  decorators: [(Story, { args }) => (
    <AcademyStoryFrame accountNavigation={args.actorId ? <span className="text-sm text-muted-foreground">本地预览</span> : undefined}>
      <Story />
    </AcademyStoryFrame>
  )],
  args: {
    profile, actorId: profile.id, social: { following: false, connection: null },
    personal: { points: 1240, reviews: 16, journals: 32, drafts: 3, analyses: 9 },
    published: { items: [post, { ...post, id: "second", title: "如何区分短线反弹和更大级别的反转？", board: "question_answers",
      body: "同一段行情放到两个周期里，转折点的意义不同。想听听大家如何选择观察周期。", created_at: "2026-12-06", like_count: 6, view_count: 88 }], total: 2, boardCount: 2, hasNext: false },
    page: 1,
  },
} satisfies Meta<typeof MemberProfileView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Owner: Story = {};
export const BlackGold: Story = {
  args: {
    profile: { ...profile, public_uid: 33333, nameplate_style: "blackgold" },
    published: {
      ...meta.args.published, items: meta.args.published.items.map((item) => ({
        ...item, profiles: { ...profile, public_uid: 33333, nameplate_style: "blackgold" },
      })),
    },
  },
};
export const Visitor: Story = { args: { actorId: null, personal: null } };
export const LongProfile: Story = { args: {
  profile: { ...profile, display_name: "Research".repeat(4), nameplate_style: "blackgold", bio: "W".repeat(200), markets: ["M".repeat(100)] },
  personal: null, published: { items: [], total: 0, hasNext: false, boardCount: 0 },
} };
export const Settings: Story = {
  render: () => <ProfileSettings profile={profile} nameplates={[]}>
    <YoutubeConnectionPanel actorId={profile.id} preview initialStatus={{ configured: false, connection: null }} />
  </ProfileSettings>,
};
