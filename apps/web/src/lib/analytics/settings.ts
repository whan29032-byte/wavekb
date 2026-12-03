export function analyticsEnabled() {
  return process.env.NEXT_PUBLIC_WAVEKB_ANALYTICS === "1";
}
