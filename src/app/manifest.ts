import type { MetadataRoute } from "next";
import { company } from "@/lib/company";
import { APP_COLORS } from "@/theme/app";

/** Lets people install the portal on a phone or computer so it opens like an app (own icon, own window, no browser bar). */
export default function manifest(): MetadataRoute.Manifest {
  const short = company().name.split(/\s+/)[0] || company().name;
  return {
    id: "/",
    name: `${short} Portal`,
    short_name: short,
    description: `${company().name} portal`,
    start_url: "/", // sends admins to Home and clients to their portal
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: APP_COLORS.navy,
    theme_color: APP_COLORS.navy,
    icons: [
      { src: "/app/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/app/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
