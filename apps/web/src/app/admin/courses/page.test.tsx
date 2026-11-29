import { expect, it, vi } from "vitest";
import Page from "./page";
const mocks = vi.hoisted(()=>({actor:vi.fn(),read:vi.fn()}));
vi.mock("@/lib/admin/auth",()=>({requireAdminActor:mocks.actor}));
vi.mock("@/lib/supabase/server",()=>({createClient:vi.fn()}));
vi.mock("@/lib/mentor/admin-course-repository",()=>({loadCourseAdminStore:mocks.read}));
it("does not request course or mentor data without an active admin", async()=>{
  mocks.actor.mockResolvedValue(null);
  expect(await Page()).toBeNull();
  expect(mocks.actor).toHaveBeenCalledWith("/admin/courses");
  expect(mocks.read).not.toHaveBeenCalled();
});
