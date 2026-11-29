import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MentorSettings } from "@wavekb/domain";
import { MentorManagement } from "./mentor-management";

const repository = vi.hoisted(() => ({ saveOffer: vi.fn(), saveMethod: vi.fn(), review: vi.fn() }));
const covers = vi.hoisted(() => ({ replace: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/mentor/client-repository", () => ({
  saveMentorOffer: repository.saveOffer,
  saveMentorPaymentMethod: repository.saveMethod,
  reviewMentorPaymentClaim: repository.review,
}));
vi.mock("@/lib/mentor/course-images", async (original) => ({
  ...await original<typeof import("@/lib/mentor/course-images")>(),
  replaceMentorOfferCoverWithClient: covers.replace,
  removeMentorOfferCoverWithClient: covers.remove,
}));

const storageOrigin = "https://project.supabase.co";
const coverPrefix = "/storage/v1/object/public/mentor-course-covers/33333333-3333-4333-8333-333333333333/44444444-4444-4444-8444-444444444444";
const settings: MentorSettings = {
  profile: { id: "33333333-3333-4333-8333-333333333333", owner_id: "owner", display_name: "导师", headline: "", bio: "", avatar_url: null, specialties: [], credentials: [], languages: [], verification_label: "认证导师", active: true, sort_order: 10, created_at: "2026-01-01", updated_at: "2026-01-01" },
  offers: [{ id: "44444444-4444-4444-8444-444444444444", mentor_id: "33333333-3333-4333-8333-333333333333", name: "课程方案", description: "说明", image_url: `${coverPrefix}/old.webp`, price_cents: 5200, currency: "USDT", duration_days: 30, weekly_questions: 3, active: true, sort_order: 10 }],
  payment_methods: [],
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
beforeEach(() => {
  repository.saveOffer.mockReset(); repository.saveMethod.mockReset(); covers.replace.mockReset(); covers.remove.mockReset();
  repository.saveOffer.mockResolvedValue(settings.offers[0]);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", storageOrigin);
  const NativeURL = globalThis.URL;
  vi.stubGlobal("URL", class extends NativeURL { static createObjectURL = vi.fn(() => "blob:preview"); static revokeObjectURL = vi.fn(); });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

it("edits each of the two settlement networks independently", async () => {
  const tron = "TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7";
  const bsc = "0x1234567890abcdef1234567890abcdef12345678";
  repository.saveMethod.mockResolvedValue({ id: "tron-new", network: "TRC20", kind: "crypto", label: "USDT TRC20", account_value: tron, active: true });
  render(<MentorManagement initialSettings={settings} initialStudents={[]} initialClaims={[]} />);
  expect(screen.getAllByRole("textbox", { name: /USDT .*收款地址/ })).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("USDT TRC20 收款地址"), { target: { value: tron } });
  fireEvent.change(screen.getByLabelText("USDT BEP20 收款地址"), { target: { value: bsc } });
  fireEvent.click(screen.getByRole("button", { name: "保存 TRC20 地址" }));
  await screen.findByText("TRC20 地址已保存。");
  expect(repository.saveMethod).toHaveBeenCalledExactlyOnceWith(expect.anything(), { mentorId: settings.profile.id, network: "TRC20", address: tron, expectedMethodId: null });
  expect((screen.getByLabelText("USDT BEP20 收款地址") as HTMLInputElement).value).toBe(bsc);
});

it("previews a validated course cover, announces upload progress, and replaces it after saving the offer", async () => {
  let finish!: (value: { imageUrl: string; cleanupWarning: string }) => void;
  covers.replace.mockImplementation(async (_client, value) => {
    value.onProgress?.("uploading");
    return new Promise((resolve) => { finish = resolve; });
  });
  render(<MentorManagement initialSettings={settings} initialStudents={[]} initialClaims={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "编辑 课程方案" }));
  const file = new File(["cover"], "cover.webp", { type: "image/webp" });
  fireEvent.change(screen.getByLabelText("课程封面"), { target: { files: [file] } });
  expect(screen.getByRole("img", { name: "课程封面预览" }).getAttribute("src")).toBe("blob:preview");
  fireEvent.click(screen.getByRole("button", { name: "保存方案" }));
  expect((await screen.findByRole("status")).textContent).toContain("正在上传课程封面");
  finish({ imageUrl: `${coverPrefix}/new.webp`, cleanupWarning: "" });
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("服务方案和课程封面已保存"));
});

it("removes the database reference before storage cleanup and reports cleanup warnings", async () => {
  covers.remove.mockResolvedValue({ cleanupWarning: "旧封面文件未能自动清理，请稍后重试。" });
  render(<MentorManagement initialSettings={settings} initialStudents={[]} initialClaims={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "编辑 课程方案" }));
  fireEvent.click(screen.getByRole("button", { name: "移除课程封面" }));
  await waitFor(() => expect(covers.remove).toHaveBeenCalled());
  expect(screen.getByRole("status").textContent).toContain("旧封面文件未能自动清理");
});

it("retries a failed cover upload on the already-created offer with its configured sort order", async () => {
  const created = { ...settings.offers[0], name: "新课程", image_url: null, sort_order: 0 };
  repository.saveOffer.mockResolvedValue(created);
  covers.replace.mockRejectedValueOnce(new Error("图片上传失败")).mockResolvedValue({ imageUrl: `${coverPrefix}/new.webp`, cleanupWarning: "" });
  render(<MentorManagement initialSettings={{ ...settings, offers: [] }} initialStudents={[]} initialClaims={[]} />);
  fireEvent.change(screen.getByLabelText("服务名称"), { target: { value: "新课程" } });
  fireEvent.change(screen.getByLabelText("价格（USDT）"), { target: { value: "52" } });
  fireEvent.change(screen.getByLabelText("目录排序"), { target: { value: "0" } });
  fireEvent.change(screen.getByLabelText("课程封面"), { target: { files: [new File(["cover"], "cover.webp", { type: "image/webp" })] } });
  fireEvent.click(screen.getByRole("button", { name: "添加方案" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("方案已保存。 图片上传失败"));
  expect(screen.getByRole("button", { name: "编辑 新课程" })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "保存方案" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("服务方案和课程封面已保存"));
  expect(repository.saveOffer).toHaveBeenNthCalledWith(1, expect.anything(), expect.objectContaining({ id: undefined, sortOrder: 0 }));
  expect(repository.saveOffer).toHaveBeenNthCalledWith(2, expect.anything(), expect.objectContaining({ id: created.id, sortOrder: 0 }));
});

it("does not replace the cover when the metadata save finds a newer cover than the editor opened with", async () => {
  const opened = settings.offers[0];
  const latest = { ...opened, image_url: `${coverPrefix}/other-tab.webp` };
  repository.saveOffer.mockResolvedValue(latest);
  covers.replace.mockResolvedValue({ imageUrl: `${coverPrefix}/new.webp`, cleanupWarning: "" });
  render(<MentorManagement initialSettings={settings} initialStudents={[]} initialClaims={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "编辑 课程方案" }));
  const file = new File(["cover"], "cover.webp", { type: "image/webp" });
  fireEvent.change(screen.getByLabelText("课程封面"), { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: "保存方案" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).not.toContain("已选择"));
  expect(covers.replace).not.toHaveBeenCalled();
  expect(screen.getByRole("status").textContent).toContain("请重新选择图片");
  expect(screen.getByRole("img", { name: "课程封面预览" }).getAttribute("src")).toBe(`${storageOrigin}${latest.image_url}`);
  fireEvent.change(screen.getByLabelText("课程封面"), { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: "保存方案" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("服务方案和课程封面已保存"));
  expect(covers.replace).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ currentImageUrl: latest.image_url }));
});

it("uses the default preview for a stored cover from an unrelated origin", () => {
  render(<MentorManagement initialSettings={{ ...settings, offers: [{ ...settings.offers[0], image_url: "https://untrusted.example/cover.webp" }] }} initialStudents={[]} initialClaims={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "编辑 课程方案" }));
  expect(screen.getByRole("img", { name: "课程封面预览" }).getAttribute("src")).toBe("/images/academy/course-default.png");
});
