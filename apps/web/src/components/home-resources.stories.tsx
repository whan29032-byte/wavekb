import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { HomeSubscription } from "./home-resources";

const meta = {
  title: "Home/Subscription",
  component: HomeSubscription,
  parameters: { layout: "fullscreen", nextjs: { navigation: { pathname: "/" } } },
} satisfies Meta<typeof HomeSubscription>;

export default meta;
export const Overview: StoryObj<typeof meta> = {};
