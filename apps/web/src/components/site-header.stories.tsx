import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { MobileAccountMenu } from "./account-navigation";
import { Nameplate } from "./nameplate";
import { SiteHeader } from "./site-header";

const meta = { title: "Shell/Site header", component: SiteHeader, parameters: { layout: "fullscreen" } } satisfies Meta<typeof SiteHeader>;
export default meta;
export const Default: StoryObj<typeof meta> = {
  parameters: { nextjs: { navigation: { pathname: "/tools" } } },
};

export const LegacyCourse: StoryObj<typeof meta> = {
  parameters: { nextjs: { navigation: { pathname: "/courses" } } },
};

const signedInAccount = {
  accountNavigation: <MobileAccountMenu profilePath="/member/123456" nameplate={<Nameplate uid={123456} style="blackgold" compact />} onSignOut={() => {}} />,
};

export const SignedInHome: StoryObj<typeof meta> = {
  args: signedInAccount,
  parameters: { nextjs: { navigation: { pathname: "/" } } },
};

export const SignedInInterior: StoryObj<typeof meta> = {
  args: signedInAccount,
  parameters: { nextjs: { navigation: { pathname: "/workbench" } } },
};
