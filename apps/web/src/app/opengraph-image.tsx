import { ImageResponse } from "next/og";

export const alt = "学园都市 / ACADEMY CITY";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{
      background: "#09515a",
      color: "#f4fcfa",
      display: "flex",
      flexDirection: "column",
      height: "100%",
      justifyContent: "space-between",
      padding: "64px 78px",
      width: "100%",
    }}>
      <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: 3 }}>ACADEMY CITY</span>
      <div style={{
        display: "flex",
        flexDirection: "column",
        fontSize: 80,
        fontWeight: 700,
        letterSpacing: -3,
        lineHeight: 1.05,
      }}>
        <span>ELLIOTT WAVE</span>
        <span>RESEARCH COMMUNITY</span>
      </div>
      <div style={{
        alignItems: "center",
        alignSelf: "flex-start",
        background: "#f4fcfa",
        borderRadius: 28,
        color: "#073c42",
        display: "flex",
        fontSize: 24,
        padding: "10px 22px",
      }}>
        wavekb.com
      </div>
    </div>,
    size,
  );
}
