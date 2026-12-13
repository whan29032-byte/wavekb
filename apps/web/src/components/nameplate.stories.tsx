import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AvatarFrame, IdentityName, Nameplate } from "./nameplate";
import { AppearanceSettings } from "./appearance-settings";

function IdentityGallery() {
  return <div className="grid gap-6 bg-background p-6 text-foreground"><AppearanceSettings /><button className="bg-primary p-3 text-primary-foreground">主题对比度</button>{["classic", "premium", "blackgold", "platinum", "purplegold", "rainbow", "newyear"].map((style) => {
    const profile = { display_name: "浪型记录者", avatar_url: null, nameplate_style: style };
    return <section key={style} data-tier={style} className="flex flex-wrap items-center gap-5 rounded-xl bg-surface p-5"><AvatarFrame profile={profile} size="large" /><div className="grid gap-2"><IdentityName profile={profile} as="h2" /><p className="identity-effect" data-nameplate={style}>只保留可以复查的判断。</p><Nameplate uid={12345} style={style} /><Nameplate uid={12345} style={style} compact /></div></section>;
  })}</div>;
}
export default { title: "Member/Identity gallery", component: IdentityGallery, parameters: { layout: "fullscreen" } } satisfies Meta<typeof IdentityGallery>;
export const AllTiers: StoryObj<typeof IdentityGallery> = {};

const examples = [
  ["classic", "经典"], ["premium", "金色"], ["blackgold", "黑金"], ["platinum", "铂光序列"],
  ["purplegold", "紫曜鎏金"], ["rainbow", "炫彩"], ["newyear", "新岁星霜"],
] as const;

export const ProfileBadges: StoryObj<typeof IdentityGallery> = {
  render: () => (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 text-foreground sm:px-8">
      <header className="grid gap-2">
        <h1 className="type-editorial text-3xl">身份铭牌</h1>
        <p className="text-sm text-muted-foreground">样式预览 · 同一个号码在个人名片和帖子里的显示效果</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        {examples.map(([style, label]) => (
          <section key={style} data-tier={style} className="grid min-w-0 gap-4 rounded-xl border bg-surface p-5">
            <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
            <div className="flex flex-wrap items-center gap-3">
              <AvatarFrame profile={{ display_name: "听潮手记", avatar_url: null, nameplate_style: style }} />
              <IdentityName profile={{ display_name: "听潮手记", nameplate_style: style }} className="font-semibold" />
              <Nameplate uid={33333} style={style} featured />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
              帖子中的铭牌 <Nameplate uid={33333} style={style} compact />
            </div>
          </section>
        ))}
      </div>
    </main>
  ),
};
