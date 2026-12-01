import type { MetadataRoute } from "next";

/** The portal is private: keep it out of search engines (the public site is selahimpact.com). */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
