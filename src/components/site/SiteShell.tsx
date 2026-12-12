"use client";

// The interactive parts around every page: top bar, footer, sign-in box, account sync.
import { useEffect, useState } from "react";
import Link from "next/link";
import TopNav from "@/components/TopNav";
import LogoIntro from "@/components/site/LogoIntro";
import AuthModal from "@/components/AuthModal";
import ViewCount from "@/components/ViewCount";
import { onAuthRequest } from "@/lib/auth";
import { startAccount } from "@/lib/account";

export default function SiteShell({ children }: { children: React.ReactNode }) {
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => onAuthRequest(() => setShowAuth(true)), []);
  // Signed in with Google before? Pull in progress made on other devices.
  useEffect(() => { startAccount().catch(() => {}); }, []);

  return (
    <>
      <LogoIntro />
      <TopNav />
      <main>{children}</main>
      <footer className="footer">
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
            {" · "}Developed by <a href="https://x.com/shiva4tdp" target="_blank" rel="noopener noreferrer">@shiva4tdp</a>
          </span>
        </div>
      </footer>
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </>
  );
}
