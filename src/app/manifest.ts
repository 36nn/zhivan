import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Живан",
    short_name: "Живан",
    description: "Социальная сеть и мессенджер для друзей",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f4f6",
    theme_color: "#2563eb",
    lang: "ru",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
