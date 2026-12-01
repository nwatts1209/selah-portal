import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Headless Chromium for PDFs (documents emailed or signed). Kept out of the bundle and shipped only with the routes that print.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  outputFileTracingIncludes: {
    "/api/docs/**": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/api/sign/**": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
};

export default nextConfig;
