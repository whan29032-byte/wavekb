import { cleanup, render, screen, within } from "@testing-library/react";
import type { MentorCatalogItem } from "@wavekb/domain";
import { afterEach, expect, it } from "vitest";
import { MentorAcademyCatalog } from "./mentor-academy-catalog";

const offer = { id: "offer", name: "交易复盘", description: "", image_url: null, price_cents: 12800, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true };
const mentor: MentorCatalogItem = {
  mentor_id: "mentor-1", display_name: "导师验收账号", headline: "一对一复盘", bio: "", avatar_url: null,
  specialties: ["风险管理"], credentials: [], languages: ["中文"], verification_label: "审核通过",
  offers: [offer, { ...offer, id: "starter", price_cents: 8800, duration_days: 14, weekly_questions: 2 }, { ...offer, id: "inactive", price_cents: 100, active: false }, { ...offer, id: "non-usdt", price_cents: 50, currency: "USD" }],
};

afterEach(cleanup);

it("renders verified profile details, the lowest live USDT price, and the actual detail route", () => {
  render(<MentorAcademyCatalog catalog={[mentor]} plans={[{ key: "vip", mentor_discount_bps: 1500 }, { key: "svip", mentor_discount_bps: 2500 }]} />);
  const card = within(screen.getByRole("article"));
  expect(card.getByRole("heading", { name: mentor.display_name })).toBeDefined();
  expect(card.getByRole("img", { name: `${mentor.display_name}头像` })).toBeDefined();
  expect(card.getByText("审核通过")).toBeDefined();
  expect(card.getByText("风险管理")).toBeDefined();
  expect(card.getByText("88 USDT 起")).toBeDefined();
  expect(card.getByText("服务 14 天 · 每周可提问 2 次")).toBeDefined();
  expect(card.getByText(/VIP 8.5 折 · SVIP 7.5 折/)).toBeDefined();
  expect(card.getByRole("link", { name: /查看方案/ }).getAttribute("href")).toBe("/mentors/mentor-1");
});

it("uses the signed-in member's verified entitlement when it differs from the published tiers", () => {
  render(<MentorAcademyCatalog catalog={[mentor]} plans={[{ key: "vip", mentor_discount_bps: 1000 }]}
    effective={{ user_id: "buyer", eligible: true, has_vip: true, membership_tier: "vip", ai_daily_limit: 50, mentor_discount_bps: 1200 }} />);
  expect(screen.getByText(/当前会员 8.8 折/)).toBeDefined();
});

it("distinguishes unavailable data from an empty catalog and invents no profiles", () => {
  const { rerender } = render(<MentorAcademyCatalog catalog={null} />);
  expect(screen.getByText(/暂时无法读取导师目录/)).toBeDefined();
  rerender(<MentorAcademyCatalog catalog={[]} />);
  expect(screen.getByText("暂无已上架的导师。")).toBeDefined();
  expect(screen.queryByRole("article")).toBeNull();
});

it.each([
  ["open", "已开放下单"],
  ["closed", "暂未开放下单"],
  ["unknown", "请在详情页核实下单状态"],
] as const)("explains %s settlement availability without removing terms or existing detail links", (state, label) => {
  render(<MentorAcademyCatalog catalog={[mentor]} availability={{ [mentor.mentor_id]: state }} />);
  expect(screen.getByText(label)).toBeDefined();
  expect(screen.getByText("88 USDT 起")).toBeDefined();
  expect(screen.getByRole("link", { name: /查看方案/ }).getAttribute("href")).toBe("/mentors/mentor-1");
});

it("ties the lowest price to its service and lists the other available terms", () => {
  const voice = { ...offer, name: "语音陪伴", id: "voice", price_cents: 1000, duration_days: 1 };
  render(<MentorAcademyCatalog catalog={[{...mentor, specialties:["全部"], offers:[offer, voice]}]} />);
  const terms = screen.getByText("10 USDT 起").parentElement!;
  expect(terms.firstElementChild?.textContent).toBe("语音陪伴");
  expect(terms.textContent).toContain("服务 1 天");
  expect(terms.textContent).toContain("交易复盘");
  expect(terms.textContent).toContain("128 USDT / 30 天");
  expect(screen.queryByText("全部")).toBeNull();
});
