import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Quản lý Trung đội Dân quân thường trực",
    short_name: "QL Dân quân",
    description: "Hệ thống quản lý quân số, lịch công tác, địa bàn và nhiệm vụ của Ban CHQS Phường Bắc Cam Ranh.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f4f7fb",
    theme_color: "#0f477a",
    lang: "vi",
    orientation: "any",
    categories: ["productivity", "utilities"],
    icons: [
      {
        src: "/pwa-icon/192?v=logo-v2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-icon/512?v=logo-v2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-icon/512?purpose=maskable&v=logo-v2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
