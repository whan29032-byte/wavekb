/* eslint-disable @next/next/no-img-element -- ImageResponse/Satori renders local base64 assets through img elements. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "学园都市 / ACADEMY CITY";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";
const logoData = await readFile(join(process.cwd(), "public", "images", "brand", "academy-city-logo-source.png"), "base64");
const logoSrc = `data:image/png;base64,${logoData}`;

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ alignItems: "center", background: "#03172a", borderRadius: 36, display: "flex", height: "100%", justifyContent: "center", width: "100%" }}>
      <img alt="" src={logoSrc} style={{ height: "auto", width: "88%" }} />
    </div>,
    size,
  );
}
