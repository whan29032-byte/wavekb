export const SOCIAL_PROVIDERS = [
  { id: "google", label: "Google" },
  { id: "discord", label: "Discord" },
  { id: "custom:telegram", label: "Telegram" },
  { id: "x", label: "X" },
] as const;

export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number]["id"];

export const SOCIAL_CALLBACK_PATH = "/api/auth/oauth/callback";
export const SOCIAL_START_PATH = "/api/auth/oauth/start";
export const SOCIAL_EMAIL_PATH = "/api/auth/oauth/verify-email";

export const SOCIAL_ERRORS = {
  cancelled: "你已取消授权，可以重新选择登录方式。",
  expired: "这次登录已过期，请重新选择登录方式。",
  unavailable: "社交登录暂时不可用，请稍后重试或使用邮箱或 UID 登录。",
} as const;

export function socialErrorMessage(value: string | undefined) {
  return Object.hasOwn(SOCIAL_ERRORS, value ?? "") ? SOCIAL_ERRORS[value as keyof typeof SOCIAL_ERRORS] : undefined;
}
