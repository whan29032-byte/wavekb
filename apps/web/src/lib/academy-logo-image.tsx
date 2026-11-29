/* eslint-disable @next/next/no-img-element -- ImageResponse renders local raster art with img. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { ACADEMY_LOGO } from "./academy-logo";

export async function academyLogoDataUrl() {
  const data = await readFile(join(process.cwd(), "public", ACADEMY_LOGO.src), "base64");
  return `data:image/png;base64,${data}`;
}

export async function academyAppIcon(pixels: number, borderRadius = 0) {
  // The square icon shows the supplied lockup's crystal emblem without shrinking its wordmark.
  const frame = Math.round(pixels * .84);
  const scale = frame / 428;
  const src = await academyLogoDataUrl();
  return new ImageResponse(
    <div style={{ alignItems: "center", background: "#071a2c", borderRadius, display: "flex", height: "100%", justifyContent: "center", overflow: "hidden", width: "100%" }}>
      <div style={{ display: "flex", height: frame, overflow: "hidden", position: "relative", width: frame }}>
        <img alt="" src={src} style={{ height: ACADEMY_LOGO.height * scale, left: -402 * scale, position: "absolute", top: -132 * scale, width: ACADEMY_LOGO.width * scale }} />
      </div>
    </div>,
    { width: pixels, height: pixels },
  );
}
