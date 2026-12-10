"use client";

// The interactive parts around every page: top bar, footer, sign-in box, account sync.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import TopNav from "@/components/TopNav";
import AuthModal from "@/components/AuthModal";
import ViewCount from "@/components/ViewCount";
import { onAuthRequest } from "@/lib/auth";
import { startAccount } from "@/lib/account";

export default function SiteShell({ children }: { children: React.ReactNode }) {
  const [showAuth, setShowAuth] = useState(false);
  const bare = usePathname()?.startsWith("/coming-soon"); // the launch countdown has no menu or footer

  useEffect(() => onAuthRequest(() => setShowAuth(true)), []);
  // Signed in with Google before? Pull in progress made on other devices.
  useEffect(() => { startAccount().catch(() => {}); }, []);

  return (
    <>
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
    </>
  );
}
