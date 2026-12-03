import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "学园都市 / ACADEMY CITY",
    short_name: "学园都市",
    description: "知识、课程、导师与会员服务汇集于同一座学园都市。",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#faf8ff",
    theme_color: "#faf8ff",
    lang: "zh-CN",
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png" },
      { src: "/icon/512", sizes: "512x512", type: "image/png" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
