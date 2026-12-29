import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Site Manager — Construction Site Monitoring",
    short_name: "Site Manager",
    description:
      "Worker QR attendance, construction progress, equipment status, daily site logs and safety reporting.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#eaf0f1",
    theme_color: "#1a5c6c",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
    ],
  };
}
