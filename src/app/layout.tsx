import type { Metadata } from "next";
import "@/app/fonts.css"; // served from edudops.com, no Google Fonts requests
import "@/app/globals.css";
import { THEME_INIT_SCRIPT } from "@/components/ThemeToggle";
import SiteShell from "@/components/site/SiteShell";
import { INTRO_INIT_SCRIPT } from "@/lib/intro";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, OG_IMAGE, SITE, SITE_NAME } from "@/lib/seo";

// Defaults for every page; each page sets its own title, description and canonical URL (see src/lib/seo.ts).
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: DEFAULT_TITLE, template: `%s · ${SITE_NAME}` },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_IN", title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, images: [OG_IMAGE.url] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INTRO_INIT_SCRIPT }} />
      </head>
      <body>
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
