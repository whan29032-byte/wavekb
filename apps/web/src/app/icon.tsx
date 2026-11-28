import { academyAppIcon } from "@/lib/academy-logo-image";

export const contentType = "image/png";

export function generateImageMetadata() {
  return [192, 512].map((pixels) => ({
    id: String(pixels),
    contentType,
    size: { width: pixels, height: pixels },
    alt: "学园都市 / ACADEMY CITY",
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  return academyAppIcon(Number(await id) === 192 ? 192 : 512);
}
