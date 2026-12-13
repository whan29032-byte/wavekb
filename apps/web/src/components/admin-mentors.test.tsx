import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { AdminMentor } from "@/lib/admin/mentors-types";
import { AdminMentors } from "./admin-mentors";
import stories from "./admin-mentors.stories";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

it("shows listing, payment readiness and active offers separately for an administrator", () => {
  const mentor = stories.args.initialStore.mentors[0];
  const view = (row: AdminMentor) => (
    <AdminMentors actorId="admin" initialStore={{ mentors: [row], orders: [], services: [] }} />
  );
  const { container, rerender } = render(view({ ...mentor, payment_methods: [] }));
  const summary = () => container.querySelector("summary")?.textContent;
  expect(summary()).toContain("官网展示中");
  expect(summary()).toContain("1 个已上架方案");
  expect(summary()).toContain("未开通收款 · 暂未开放下单");
  rerender(view(mentor));
  expect(summary()).toContain("已开通收款");
  expect(summary()).not.toContain("暂未开放下单");
  rerender(view({ ...mentor, owner_id: null }));
  expect(summary()).toContain("暂未开放下单");
  rerender(view({ ...mentor, mentor_offers: [] }));
  expect(summary()).toContain("0 个已上架方案");
  expect(summary()).toContain("暂未开放下单");
});
