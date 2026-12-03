import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminShell } from "./admin-shell";
import { SiteHeader } from "./site-header";

// Storybook only: mirror the root layout's sibling relationship to the authorized shell.
const meta = {
  title:"Admin/Authorized shell",
  component:AdminShell,
  parameters:{layout:"fullscreen",nextjs:{appDirectory:true,navigation:{pathname:"/admin/courses"}}},
  decorators:[Story=><><SiteHeader/><div className="academy-site-content"><Story/></div></>],
  args:{actorName:"本地验收管理员",children:<main className="p-4"><h1>课程管理</h1></main>},
} satisfies Meta<typeof AdminShell>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Authorized:Story={};
export const LongActor:Story={args:{actorName:"WaveKBResearchGovernanceAdministratorForCommunityAndKnowledgeBase"}};
export const Denied:Story={render:()=> <main className="p-4"><h1>没有后台访问权限</h1></main>};
