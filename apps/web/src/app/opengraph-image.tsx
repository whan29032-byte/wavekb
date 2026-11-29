/* eslint-disable @next/next/no-img-element -- ImageResponse/Satori renders local base64 assets through img elements. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { academyLogoDataUrl } from "@/lib/academy-logo-image";

export const alt = "学园都市 / ACADEMY CITY";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
const [logoSrc, landscapeData] = await Promise.all([
  academyLogoDataUrl(),
  readFile(join(process.cwd(), "public", "images", "academy", "academy-city-landscape.png"), "base64"),
]);
const landscapeSrc = `data:image/png;base64,${landscapeData}`;

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ background: "#03172a", display: "flex", height: "100%", overflow: "hidden", position: "relative", width: "100%" }}>
      <img alt="" src={landscapeSrc} style={{ height: "100%", inset: 0, objectFit: "cover", position: "absolute", width: "100%" }} />
      <div style={{ background: "linear-gradient(90deg, rgba(3,23,42,.9), rgba(3,23,42,.22))", display: "flex", inset: 0, position: "absolute" }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 34, padding: 68, position: "relative" }}>
        <div style={{ display: "flex", height: 104, overflow: "hidden", position: "relative", width: 334 }}>
          <img alt="" src={logoSrc} style={{ height: 213, left: -100, position: "absolute", top: -41, width: 532 }} />
        </div>
        <strong style={{ color: "#f4f9ff", fontSize: 62, letterSpacing: -2 }}>KNOWLEDGE · COURSES · MENTORS</strong>
        <span style={{ color: "#bed0df", fontSize: 29 }}>LEARN AND RESEARCH IN ACADEMY CITY</span>
      </div>
    </div>,
    size,
  );
}
