import { academyAppIcon } from "@/lib/academy-logo-image";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return academyAppIcon(size.width, 36);
}
