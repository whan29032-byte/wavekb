import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { membershipCheckoutPath } from "@/components/membership-plans-catalog";
import { AuthCard } from "@/components/auth-card";
import { LoginForm } from "@/components/login-form";
import { SocialLoginForm } from "@/components/social-login-form";
import { authContinuationPath } from "@/lib/auth/return-path";
import { socialErrorMessage } from "@/lib/auth/social";

export const metadata: Metadata = { title: "登录" };

export default async function LoginPage({ searchParams }: { searchParams?: Promise<{ next?: string | string[]; social?: string | string[] }> } = {}) {
  const query = await searchParams;
  const returnPath = typeof query?.next === "string" ? query.next : undefined;
  const tier = (["vip", "svip"] as const).find(key => returnPath === membershipCheckoutPath(key));
  const socialError = socialErrorMessage(typeof query?.social === "string" ? query.social : undefined);
  return (
    <AuthCard
      title="登录学园都市"
      description={tier ? `使用邮箱或公开 UID 登录，继续确认 ${tier.toUpperCase()} 年度方案。` : "使用邮箱或公开 UID 登录。"}
      footer={<>
        <Link className="font-semibold text-primary hover:underline" href={authContinuationPath("/register", returnPath)}>创建账号</Link>
        <Link className="font-semibold text-primary hover:underline" href="/recover">忘记密码</Link>
      </>}
    >
      <noscript>请启用 JavaScript 后再使用邮箱或 UID 登录。</noscript>
      <Suspense><LoginForm /></Suspense>
      <SocialLoginForm returnPath={returnPath} error={socialError} />
    </AuthCard>
  );
}
