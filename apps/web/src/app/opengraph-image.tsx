/* eslint-disable @next/next/no-img-element -- ImageResponse/Satori renders local base64 assets through img elements. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "学园都市 / ACADEMY CITY";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
const [logoData, landscapeData] = await Promise.all([
  readFile(join(process.cwd(), "public", "images", "brand", "academy-city-logo.png"), "base64"),
  readFile(join(process.cwd(), "public", "images", "academy", "academy-city-landscape.png"), "base64"),
]);
const logoSrc = `data:image/png;base64,${logoData}`;
const landscapeSrc = `data:image/png;base64,${landscapeData}`;

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ background: "#03172a", display: "flex", height: "100%", overflow: "hidden", position: "relative", width: "100%" }}>
      <img alt="" src={landscapeSrc} style={{ height: "100%", inset: 0, objectFit: "cover", position: "absolute", width: "100%" }} />
      <div style={{ background: "linear-gradient(90deg, rgba(3,23,42,.9), rgba(3,23,42,.22))", display: "flex", inset: 0, position: "absolute" }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 34, padding: 68, position: "relative" }}>
        <img alt="" src={logoSrc} style={{ height: 104, objectFit: "contain", objectPosition: "left", width: 300 }} />
        <strong style={{ color: "#f4f9ff", fontSize: 62, letterSpacing: -2 }}>KNOWLEDGE · COURSES · MENTORS</strong>
        <span style={{ color: "#bed0df", fontSize: 29 }}>LEARN AND RESEARCH IN ACADEMY CITY</span>
      </div>
    </div>,
    size,
  );
}
