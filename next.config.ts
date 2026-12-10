import type { NextConfig } from "next";

// Static builds (Cloudflare Pages, GitHub Pages) export plain HTML. GitHub Pages also serves
// it from /<repo>/, so that build sets a base path. Local dev is unchanged.
const pages = process.env.STATIC_EXPORT === "true";
const base = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  // Static export can't use Cache Components yet, so the Pages build turns them off.
  cacheComponents: !pages,
  partialPrefetching: !pages,
  ...(pages && { output: "export", basePath: base, trailingSlash: true, images: { unoptimized: true }, env: { NEXT_PUBLIC_BASE_PATH: base } }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
