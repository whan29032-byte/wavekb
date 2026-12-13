import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemberProfileActions } from "./member-profile-actions";
vi.mock("@/lib/member/friends-api-client",()=>({runFriendAction:vi.fn()}));
vi.mock("@/lib/supabase/client",()=>({createClient:vi.fn()}));
const profile={display_name:"测试用户",public_uid:12345,avatar_url:null,display_title:"",nameplate_style:"classic"};
afterEach(cleanup);
it("keeps profile, friends and workbench actions without duplicating the membership shortcut",()=>{
  render(<MemberProfileActions actorId="owner" profileId="owner" initialFollowing={false} initialConnection={null} profile={profile} />);
  expect(screen.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["编辑资料", "/member/profile"],
    ["交易工作台", "/workbench"],
  ]);
  expect(screen.getByRole("button", { name: "我的好友" }).className).toContain("min-h-11");
  expect(screen.queryByRole("link", { name: "开通 / 管理 VIP" })).toBeNull();
});
it.each([null,"other-owner"])("does not offer another person's private membership center (%s)",(actorId)=>{
  const { container } = render(<MemberProfileActions actorId={actorId} profileId="owner" initialFollowing={false} initialConnection={null} profile={profile} />);
  expect(screen.queryByRole("link",{name:"开通 / 管理 VIP"})).toBeNull();
  expect(container.querySelector('a[href="/membership"]')).toBeNull();
});
