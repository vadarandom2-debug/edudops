// SEO helpers: one real address (edudops.com), per-page titles/descriptions, share cards, structured data.
import type { Metadata } from "next";

export const SITE = "https://edudops.com";
export const SITE_NAME = "EduDops";
export const DEFAULT_TITLE = "EduDops: learn DevOps, GitOps and AI-powered DevOps, free";
export const DEFAULT_DESCRIPTION =
  "A free, step-by-step path from your first Linux command to Kubernetes, GitOps and AI-powered DevOps: story-driven lessons, hands-on labs, 58 DevOps tools and interview prep, all in your browser.";
export const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: "EduDops: learn DevOps, GitOps and AI-powered DevOps, free" };

/** The site builds with trailing slashes, so canonical URLs carry one too ("/" stays "/"). */
export const canonicalPath = (path: string) => (path === "/" ? "/" : `${path.replace(/\/+$/, "")}/`);

type PageSeo = { title: string; description: string; path: string; type?: "website" | "article"; absoluteTitle?: boolean; noindex?: boolean };

/** Metadata for one page: title, description, canonical URL and share card. */
export function pageMeta({ title, description, path, type = "website", absoluteTitle, noindex }: PageSeo): Metadata {
  const url = canonicalPath(path);
  // Always the full title: a section layout's own title would otherwise stop the " · EduDops" ending on its child pages.
  const fullTitle = absoluteTitle ? title : `${title} · ${SITE_NAME}`;
  return {
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: url },
    openGraph: { type, url, title: fullTitle, description, siteName: SITE_NAME, locale: "en_IN", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [OG_IMAGE.url] },
    ...(noindex && { robots: { index: false, follow: true } }),
  };
}

/** Shorten long text to a search-friendly description (about 155 characters). */
export function clip(text: string, max = 155): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.\-–]+$/, "")}…`;
}

export const ORGANIZATION = {
  "@type": "EducationalOrganization",
  "@id": `${SITE}/#org`,
  name: SITE_NAME,
  url: `${SITE}/`,
  logo: `${SITE}/logo-512.png`,
};
