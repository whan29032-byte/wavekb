import { ImageResponse } from "next/og";
import { ACADEMY_LOGO } from "@/lib/academy-logo";
import { academyLogoDataUrl } from "@/lib/academy-logo-image";

export const alt = "学园都市 / ACADEMY CITY";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const logo = await academyLogoDataUrl();
  const width = 1120;
  return new ImageResponse(
    <div style={{
      background: "linear-gradient(145deg, #071a2c, #07101f)",
      color: "#e2f4ff",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      height: "100%",
      justifyContent: "center",
      width: "100%",
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse embeds the local PNG. */}
      <img alt="" src={logo} width={width} height={Math.round(width * ACADEMY_LOGO.height / ACADEMY_LOGO.width)} />
      <span style={{ marginTop: -58, fontSize: 28, letterSpacing: 4 }}>ELLIOTT WAVE RESEARCH COMMUNITY</span>
      <span style={{ marginTop: 32, color: "#8ccfff", fontSize: 24, letterSpacing: 2 }}>
        wavekb.com
      </span>
    </div>,
    size,
  );
}
