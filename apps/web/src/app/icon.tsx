import { academyAppIcon } from "@/lib/academy-logo-image";

export const contentType = "image/png";

export function generateImageMetadata() {
  return [192, 512].map((pixels) => ({
    id: String(pixels),
    contentType,
    size: { width: pixels, height: pixels },
    alt: "学园都市晶塔图标",
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const pixels = Number(await id) === 192 ? 192 : 512;
  return academyAppIcon(pixels);
}
