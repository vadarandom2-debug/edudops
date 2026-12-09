import type { NextConfig } from "next";

// GitHub Pages serves the site from /<repo>/ as plain files, so the Pages
// build exports static HTML under that subpath. Local dev is unchanged.
const pages = process.env.GITHUB_PAGES === "true";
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
