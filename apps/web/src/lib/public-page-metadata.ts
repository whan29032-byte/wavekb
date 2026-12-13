import type { Metadata } from "next";
import { BOARDS, isBoardSlug } from "@wavekb/domain";
import { publicMetadata } from "@/lib/seo";

const pages = {
  research: { title: "机构研报", description: "在学园都市阅读已同步保存的近期机构研报与研究摘要。", path: "/research" },
  subscribe: { title: "订阅 · 会员方案", description: "比较学园都市年度 VIP 与 SVIP 的平台 AI 次数和导师优惠，查看升级与续费规则。", path: "/subscribe" },
  mentors: { title: "订阅 · 导师辅导", description: "查看学园都市平台导师、服务方案和一对一辅导权益。", path: "/subscribe?tab=mentors" },
  courses: { title: "订阅 · 课程", description: "了解导师一对一辅导的提问方式、服务周期与报价。课程单独购买，年度会员不含辅导。", path: "/subscribe?tab=courses" },
  leaderboard: { title: "交易收益排行榜", description: "按币安 U 本位合约只读账户绑定以来的最新时间加权收益率排序。", path: "/leaderboard" },
} as const;

export function publicPageMetadata(key: keyof typeof pages | "community", slug?: string): Metadata {
  if (key === "community") {
    if (!slug || !isBoardSlug(slug)) return {};
    return publicMetadata({ title: BOARDS[slug].title, description: BOARDS[slug].description, path: `/community/${slug}` });
  }
  return publicMetadata(pages[key]);
}
