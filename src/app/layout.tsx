import type { Metadata } from "next";
import "@/app/globals.css";
import { THEME_INIT_SCRIPT } from "@/components/ThemeToggle";
import SiteShell from "@/components/site/SiteShell";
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
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Lexend:wght@400..800&family=Atkinson+Hyperlegible+Next:ital,wght@0,400..800;1,400..700&family=Atkinson+Hyperlegible+Mono:wght@400..700&family=Instrument+Serif:ital@0;1&family=Playfair+Display:ital,wght@1,700..900&family=Outfit:wght@500;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
