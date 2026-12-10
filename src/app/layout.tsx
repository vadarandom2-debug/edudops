"use client";

import { useEffect, useState } from "react";
import "@/app/globals.css";
import TopNav from "@/components/TopNav";
import AuthModal from "@/components/AuthModal";
import { onAuthRequest } from "@/lib/auth";
import { startAccount } from "@/lib/account";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { THEME_INIT_SCRIPT } from "@/components/ThemeToggle";
import ViewCount from "@/components/ViewCount";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const [showAuth, setShowAuth] = useState(false);
  const bare = usePathname()?.startsWith("/coming-soon"); // the launch countdown has no menu or footer

  useEffect(() => onAuthRequest(() => setShowAuth(true)), []);
  // Signed in with Google before? Pull in progress made on other devices.
  useEffect(() => { startAccount().catch(() => {}); }, []);

  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <title>EduDops — Learn DevOps, GitOps &amp; AI-Powered DevOps</title>
        <meta name="description" content="EduDops: one clear path from Linux to GitOps to AI-powered DevOps. New article every week, with progress tracking." />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Lexend:wght@400..800&family=Atkinson+Hyperlegible+Next:ital,wght@0,400..800;1,400..700&family=Atkinson+Hyperlegible+Mono:wght@400..700&family=Instrument+Serif:ital@0;1&family=Playfair+Display:ital,wght@1,700..900&family=Outfit:wght@500;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {!bare && <TopNav />}
        <main>{children}</main>
        {!bare && <footer className="footer">
          <div className="container footer-inner">
            <span>
              EduDops · Season 01 · DevOps → GitOps → AI
              {" · "}<a className="footer-coffee" href="https://buymeacoffee.com/shivudu" target="_blank" rel="noopener noreferrer">☕ Buy me a coffee</a>
            </span>
            <span>
              Tech icons from <a href="https://techicons.dev" target="_blank" rel="noopener noreferrer">TechIcons.dev</a>
              {" · "}UI icons by <a href="https://lucide.dev" target="_blank" rel="noopener noreferrer">Lucide</a>
              {" · "}<Link href="/privacy">Privacy</Link>
              {" · "}<Link href="/terms">Terms</Link>
              <ViewCount prefix=" · " />
            </span>
          </div>
        </footer>}
        {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
      </body>
    </html>
  );
}
