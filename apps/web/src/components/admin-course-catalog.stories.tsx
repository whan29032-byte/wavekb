import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminCourseCatalog } from "./admin-course-catalog";

// Isolated layout fixtures only. Never used by the admin route.
const meta = {
  title: "Admin/Course catalog",
  component: AdminCourseCatalog,
  parameters: {layout:"fullscreen"},
  decorators: [(Story) => <main className="mx-auto max-w-6xl p-4"><Story/></main>],
  args: {
    actorId:"storybook-fixture",
    initial:{
      courses:[{id:"fixture-course",title:"波浪结构研究与多周期实盘复核课程",description:"本地布局验收",sort_order:10,published:true,image_url:null,revision:1}],
      mentors:[{id:"fixture-mentor",display_name:"研究工作台多周期复盘授课导师",active:true}],
      offers:[{id:"fixture-offer",mentor_id:"fixture-mentor",name:"四周结构复盘辅导方案",price_cents:12800,currency:"USDT",active:true}],
      bindings:[{course_id:"fixture-course",mentor_id:"fixture-mentor",offer_id:"fixture-offer",sort_order:10,enabled:true}],
    },
  },
} satisfies Meta<typeof AdminCourseCatalog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Populated:Story = {};
export const Empty:Story = {args:{initial:{courses:[],mentors:[],offers:[],bindings:[]}}};
