import type { MetadataRoute } from "next";
import { SITE } from "@/lib/seo";

export const dynamic = "force-static";

// Served as /robots.txt: crawl everything public, skip the API and personal pages.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/account/", "/admin/"] },
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
