import type { MetadataRoute } from "next";
import { getAllArticles } from "@/data/curriculum";
import { LABS } from "@/lib/labs/labs";
import { TOOLS } from "@/lib/tools";
import { SITE, canonicalPath } from "@/lib/seo";

export const dynamic = "force-static";

// Every public page, so search engines find all lessons, labs and tools (served as /sitemap.xml).
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (path: string) => `${SITE}${canonicalPath(path)}`;
  return [
    { url: url("/"), priority: 1 },
    ...["/labs", "/tools", "/interview", "/resources", "/why-devops"].map((p) => ({ url: url(p), priority: 0.8 })),
    ...getAllArticles().map((a) => ({ url: url(`/learn/${a.slug}`), priority: 0.7 })),
    ...LABS.map((l) => ({ url: url(`/labs/${l.id}`), priority: 0.6 })),
    ...TOOLS.map((t) => ({ url: url(`/tools/${t.id}`), priority: 0.5 })),
    ...["/privacy", "/terms"].map((p) => ({ url: url(p), priority: 0.2 })),
  ];
}
