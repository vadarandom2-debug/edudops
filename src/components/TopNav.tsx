"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, BookOpen, ChevronDown, Coffee, Crown, Film, FlaskConical, GitBranch, LogOut, Medal, Menu, MessageCircleQuestion, TrendingUp, Wrench, X, Zap, User as UserIcon } from "lucide-react";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";
import { useUser } from "@/lib/useUser";
import { logout, openAuth } from "@/lib/auth";
import { getAllArticles } from "@/data/curriculum";

const LINKS = [
  { href: "/#graph", label: "Roadmap", sub: "The path, module by module", icon: GitBranch },
  { href: "/interview", label: "Interview", sub: "Real questions and the traps", icon: MessageCircleQuestion },
  { href: "/resources", label: "Resources", sub: "Hand-picked docs, tools, courses", icon: BookOpen },
  { href: "/tools", label: "Tools", sub: "Cron, YAML, JWT, subnets and more", icon: Wrench },
];
const MORE = [
  { href: "/why-devops", label: "Why DevOps in 2027", short: "Why DevOps", sub: "AI, platforms, the law: the case", icon: TrendingUp },
  { href: "/#ranks", label: "Levels", sub: "Intern → Architect by XP", icon: Crown },
  { href: "/#season", label: "Episodes", sub: "This season's weekly drops", icon: Film },
  { href: "/#badge", label: "Badge", sub: "Your shareable holo badge", icon: Medal },
];
const LABS = { href: "/labs", label: "Labs" };
const COFFEE = "https://buymeacoffee.com/shivudu";

export default function TopNav() {
  const user = useUser();
  const path = usePathname();
  const total = getAllArticles().length;
  const done = user ? Object.values(user.progress).filter(Boolean).length : 0;
  const [more, setMore] = useState(false);
  const [sheet, setSheet] = useState(false);
  const ref = useRef<HTMLElement>(null);

  // Close menus on navigation, Escape, or a click outside the nav.
  useEffect(() => { setMore(false); setSheet(false); }, [path]);
  useEffect(() => {
    if (!more && !sheet) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setMore(false); setSheet(false); } };
    const click = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) { setMore(false); setSheet(false); } };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", click);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", click); };
  }, [more, sheet]);
  // The phone menu is a full sheet: keep the page behind it from scrolling.
  useEffect(() => {
    if (!sheet) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { html.style.overflow = prev; };
  }, [sheet]);

  const active = (href: string) => !href.includes("#") && (path === href || path.startsWith(`${href}/`));
  const close = () => { setMore(false); setSheet(false); };
  const signIn = () => { close(); openAuth(); };

  return (
    <header className={`nav ${sheet ? "sheet-open" : ""}`} ref={ref}>
      <Logo />
      <nav className="nav-links" aria-label="Main">
        {LINKS.map((l) => <Link key={l.href} href={l.href} className={active(l.href) ? "on" : ""}>{l.label}</Link>)}
        <div className="nav-more">
          <button className={more || MORE.some((m) => active(m.href)) ? "open" : ""} onClick={() => setMore((m) => !m)} aria-expanded={more} aria-haspopup="menu">
            More <ChevronDown size={14} />
          </button>
          {more && (
            <div className="nav-drop" role="menu">
              {MORE.map((m) => (
                <Link key={m.href} href={m.href} role="menuitem" onClick={close}>
                  <span className="nd-icon"><m.icon size={16} /></span>
                  <span><b>{m.label}</b><small>{m.sub}</small></span>
                </Link>
              ))}
            </div>
          )}
        </div>
        <Link href={LABS.href} className={`nav-labs ${active(LABS.href) ? "on" : ""}`}>
          <FlaskConical size={15} /> {LABS.label}
        </Link>
      </nav>
      <div className="nav-right">
        <a className="nav-coffee" href={COFFEE} target="_blank" rel="noopener noreferrer" aria-label="Buy me a coffee (opens in a new tab)" title="Buy me a coffee">
          <Coffee size={16} /> <span>Buy me a coffee</span>
        </a>
        <ThemeToggle />
        {user ? (
          <>
            <span className="xp-chip">
              <Zap size={13} color="var(--amber)" fill="var(--amber)" /> <b>{user.xp.toLocaleString()}</b> XP
              <span className="xp-done"><span className="dim">·</span> <b>{done}</b>/{total}</span>
            </span>
            <Link href="/account" className="nav-acct" aria-label="Your account" title={`${user.name}: your account`}>
              {user.photo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img className="avatar" src={user.photo} alt="" referrerPolicy="no-referrer" />
                : <span className="avatar">{user.name[0]?.toUpperCase()}</span>}
            </Link>
            <button className="icon-btn nav-acct" onClick={logout} aria-label="Sign out"><LogOut size={16} /></button>
          </>
        ) : (
          <button className="btn btn-primary btn-sm nav-acct" onClick={openAuth}>Sign in</button>
        )}
        <button className="icon-btn nav-burger" onClick={() => setSheet((s) => !s)} aria-expanded={sheet} aria-controls="nav-sheet" aria-label={sheet ? "Close menu" : "Open menu"}>
          {sheet ? <X size={19} /> : <Menu size={19} />}
        </button>
      </div>

      {sheet && (
        <div className="nav-sheet" id="nav-sheet" role="dialog" aria-label="Menu">
          <div className="ns-group">
            <span className="ns-head">Learn</span>
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} onClick={close} className={`ns-row ${active(l.href) ? "on" : ""}`}>
                <span className="nd-icon"><l.icon size={17} /></span>
                <span><b>{l.label}</b><small>{l.sub}</small></span>
              </Link>
            ))}
          </div>
          <div className="ns-group">
            <span className="ns-head">More</span>
            <div className="ns-grid">
              {MORE.map((m) => (
                <Link key={m.href} href={m.href} onClick={close} className={`ns-tile ${active(m.href) ? "on" : ""}`}>
                  <m.icon size={17} /> <span>{"short" in m ? m.short : m.label}</span>
                </Link>
              ))}
            </div>
          </div>
          <Link href={LABS.href} onClick={close} className={`ns-labs ${active(LABS.href) ? "on" : ""}`}>
            <span className="ns-labs-icon"><FlaskConical size={20} /></span>
            <span><b>Hands-on labs</b><small>Real commands, a live map, no setup</small></span>
            <ArrowRight size={18} />
          </Link>
          <a className="ns-coffee" href={COFFEE} target="_blank" rel="noopener noreferrer" onClick={close}>
            <Coffee size={18} /> <span><b>Buy me a coffee</b><small>Keeps EduDops free for everyone</small></span>
          </a>
          <div className="ns-foot">
            {user ? (
              <>
                <span className="ns-xp"><Zap size={14} color="var(--amber)" fill="var(--amber)" /> <b>{user.xp.toLocaleString()}</b> XP · <b>{done}</b>/{total} episodes</span>
                <Link className="btn btn-ghost btn-sm" href="/account" onClick={close}><UserIcon size={15} /> Account</Link>
                <button className="btn btn-ghost btn-sm" onClick={() => { close(); logout(); }}><LogOut size={15} /> Sign out</button>
              </>
            ) : (
              <button className="btn btn-primary ns-signin" onClick={signIn}>Sign in to track progress</button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
