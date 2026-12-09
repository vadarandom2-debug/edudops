"use client";

import { useRef } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Cpu, Crown, GitBranch, GitMerge, Library, MessagesSquare, Play, Rocket, Sparkles, Sprout, SquareTerminal, Wrench, Zap } from "lucide-react";
import "@/app/home.css";
import { CURRICULUM, getAllArticles } from "@/data/curriculum";
import { useUser } from "@/lib/useUser";
import { openAuth } from "@/lib/auth";
import { useReveal } from "@/lib/useReveal";
import { RANKS, rankFor, sectionColor } from "@/lib/journey";
import TechIcon, { TECH_ICONS } from "@/components/TechIcons";
import HeroTerminal from "@/components/home/HeroTerminal";
import GitGraph from "@/components/home/GitGraph";
import SeasonReel, { ReelNav } from "@/components/home/SeasonReel";
import HoloCert from "@/components/home/HoloCert";

const RANK_ICONS = [Sprout, Wrench, Cpu, Rocket, Crown, Sparkles];

export type HomeStats = { labs: number; missions: number; tools: number; questions: number; resources: number };

export default function HomePage({ stats }: { stats: HomeStats }) {
  const user = useUser();
  const reelRef = useRef<HTMLDivElement>(null);
  useReveal([user]);

  const all = getAllArticles();
  const isDone = (slug: string) => !!user?.progress[slug];
  const doneCount = all.filter((a) => isDone(a.slug)).length;
  const pct = Math.round((doneCount / all.length) * 100);
  const next = all.find((a) => !isDone(a.slug)) ?? all[0];
  const currentIdx = CURRICULUM.findIndex((s) => s.articles.some((a) => a.slug === next.slug));
  const totalXp = all.reduce((s, a) => s + a.xp, 0);
  const xp = user?.xp ?? 0;
  const { idx: rankIdx, rank, next: nextRank, toNext } = rankFor(xp);
  const modulesDone = CURRICULUM.filter((s) => s.articles.every((a) => isDone(a.slug))).length;
  const tech = Object.entries(TECH_ICONS);
  const inside = [
    { href: `/learn/${next.slug}`, icon: BookOpen, label: "Learn", count: `${all.length} lessons`, line: "Story-driven episodes, Linux to AI-powered ops" },
    { href: "/labs", icon: SquareTerminal, label: "Labs", count: `${stats.labs} labs · ${stats.missions} missions`, line: "Real terminals and live diagrams, in your browser" },
    { href: "/tools", icon: Wrench, label: "Tools", count: `${stats.tools} free tools`, line: "Manifest doctors, converters and daily helpers" },
    { href: "/interview", icon: MessagesSquare, label: "Interview prep", count: `${stats.questions} questions`, line: "Model answers, follow-ups and the traps" },
    { href: "/resources", icon: Library, label: "Resources", count: `${stats.resources} picks`, line: "The best free courses, books and labs" },
  ];

  return (
    <>
      {/* ── HERO ── */}
      <section className="hero">
        <div className="blobs" aria-hidden><span className="blob a" /><span className="blob b" /><span className="blob c" /><span className="blob d" /></div>
        <div className="container hero-grid">
          <div>
            <span className="kicker" data-reveal><span className="live-dot" /> Welcome to EduDops</span>
            <h1 className="welcome" data-reveal style={{ "--d": ".08s" } as React.CSSProperties}>
              All of <span className="stroke">DevOps</span>,<br />
              in <span className="serif aurora-text">one</span> place.
            </h1>
            <p className="hero-lead" data-reveal style={{ "--d": ".16s" } as React.CSSProperties}>
              The single place to learn DevOps, from your first <b>Linux</b> command to <b>Kubernetes</b>, <b>GitOps</b> and <b>AI-powered operations</b>.
              Read the lesson, practise it in a lab, then use the real tools. Free, and it all runs in your browser.
            </p>
            <div className="hero-cta" data-reveal style={{ "--d": ".24s" } as React.CSSProperties}>
              <Link href={`/learn/${next.slug}`} className="btn btn-primary">
                <Play size={16} fill="currentColor" /> {doneCount ? `Continue: ${CURRICULUM[currentIdx].title}` : "Start at commit #1"}
              </Link>
              {user
                ? <a href="#graph" className="btn btn-ghost"><GitBranch size={17} /> View the graph</a>
                : <button onClick={openAuth} className="btn btn-ghost"><Zap size={17} /> Track my progress</button>}
            </div>
            <div className="facts" data-reveal style={{ "--d": ".32s" } as React.CSSProperties}>
              <span><b>{CURRICULUM.length}</b> modules</span>
              <span><b>{totalXp.toLocaleString()}</b> XP to earn</span>
              <span><b>free</b> forever</span>
            </div>
          </div>

          <div className="scene" data-reveal style={{ "--d": ".2s" } as React.CSSProperties}>
            <span className="sticker s1"><Zap size={18} color="var(--amber)" fill="var(--amber)" /><span className="xp">+{next.xp} XP</span></span>
            <span className="sticker s3"><TechIcon name="kubernetes" size={30} /></span>
            <HeroTerminal isDone={isDone} currentIdx={currentIdx} />
            <span className="sticker s2"><GitMerge size={17} color="var(--ok)" /> {doneCount ? `${doneCount} merged to main` : "ready to merge"}</span>
          </div>
        </div>

        <div className="container">
          <div className="inside" data-reveal style={{ "--d": ".36s" } as React.CSSProperties}>
            <span className="inside-label">Everything you need, under one roof</span>
            <div className="inside-grid">
              {inside.map((it, i) => (
                <Link key={it.label} href={it.href} className="card card-hover inside-card" style={{ "--c": sectionColor(i) } as React.CSSProperties}>
                  <span className="inside-icon"><it.icon size={20} /></span>
                  <b>{it.label}</b>
                  <span className="inside-count">{it.count}</span>
                  <span className="inside-line">{it.line}</span>
                  <ArrowRight size={15} className="inside-go" />
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="ticker" aria-hidden>
          <div className="ticker-track">
            {[...tech, ...tech].map(([key, icon], i) => (
              <span key={i} style={{ display: "contents" }}>
                <span className={`ticker-item ${i % 2 ? "o" : ""}`}><TechIcon name={key} size={36} /> {icon.alt}</span>
                <span className="ticker-star">✦</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── ROADMAP ── */}
      <section className="sec" id="graph">
        <div className="container">
          <div className="sec-head">
            <div data-reveal>
              <span className="kicker"><GitBranch size={14} /> The roadmap</span>
              <h2>One repo. Eight commits. <span className="serif aurora-text">Zero</span> fluff.</h2>
            </div>
            <p data-reveal>Every module is a commit on your career branch. Merge them in order, or cherry-pick what your job needs today.</p>
          </div>
          <GitGraph isDone={isDone} />
        </div>
      </section>

      {/* ── RANKS ── */}
      <section className="sec" id="ranks">
        <div className="container">
          <div className="card ranks" data-reveal>
            <div>
              <span className="kicker"><Crown size={14} /> Level system</span>
              <div className="rank-now">You&apos;re {rank.name === "Intern" || rank.name === "Engineer" || rank.name === "Architect" ? "an" : "a"} <span className="serif aurora-text">{rank.name}</span>.</div>
              <p className="muted">
                {nextRank
                  ? <>Earn <b style={{ color: "var(--ink)" }}>{toNext} XP</b> to reach {nextRank.name}. Every episode you finish pays out XP.</>
                  : <>Top of the ladder. You merged the whole path.</>}
              </p>
              {!user && <button onClick={openAuth} className="btn btn-primary btn-sm" style={{ marginTop: 22 }}>Start earning XP <ArrowRight size={15} /></button>}
            </div>
            <div className="ladder">
              {RANKS.map((r, i) => {
                const Icon = RANK_ICONS[i];
                return (
                  <div key={r.name} className={`rung ${xp >= r.xp ? "reached" : ""} ${i === rankIdx ? "current" : ""}`} style={{ "--c": sectionColor(i) } as React.CSSProperties}>
                    <div className="rung-bar" style={{ "--h": `${28 + i * 13}%` } as React.CSSProperties}>
                      {i === rankIdx && <span className="you-are">you</span>}
                      <Icon size={18} className="rung-icon" />
                    </div>
                    <span className="rung-name">{r.name}</span>
                    <span className="rung-xp">{r.xp} XP</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── SEASON REEL ── */}
      <section className="sec" id="season">
        <div className="container">
          <div className="sec-head">
            <div data-reveal>
              <span className="kicker"><span className="live-dot" /> Season 01</span>
              <h2>A new <span className="serif aurora-text">episode</span> every week.</h2>
            </div>
            <ReelNav target={reelRef} />
          </div>
          <SeasonReel isDone={isDone} reelRef={reelRef} />
        </div>
      </section>

      {/* ── CERTIFICATE ── */}
      <section className="sec" id="badge">
        <div className="container cert-sec">
          <div data-reveal>
            <span className="kicker"><Sparkles size={14} /> The finale</span>
            <h2>Merge everything. Earn the <span className="serif aurora-text">holo</span> badge.</h2>
            <p className="muted">Finish all {CURRICULUM.length} modules and your EduDops card unlocks: proof you walked the full path, from first shell command to AI-driven ops. Move your cursor over it.</p>
            <div className="cert-stats">
              <div className="cert-stat"><b>{modulesDone}/{CURRICULUM.length}</b><span>modules</span></div>
              <div className="cert-stat"><b>{doneCount}/{all.length}</b><span>episodes</span></div>
              <div className="cert-stat"><b className="aurora-text">{pct}%</b><span>merged</span></div>
            </div>
            <Link href={`/learn/${next.slug}`} className="link-arrow">Keep merging <ArrowRight size={15} /></Link>
          </div>
          <div data-reveal style={{ "--d": ".12s" } as React.CSSProperties}>
            <HoloCert name={user?.name} pct={pct} modules={CURRICULUM.length} articles={all.length} />
          </div>
        </div>

        <div className="container">
          <div className="finale" data-reveal style={{ background: "#0b0a11" }}>
            <div className="blobs" aria-hidden><span className="blob b" /><span className="blob c" /><span className="blob d" /></div>
            <div className="finale-cmd"><span className="d">$</span> git merge <span className="a">you/future</span><span className="caret" /></div>
            <p>No paywall, no fluff. One clear path, a new episode every week, and progress that sticks.</p>
            <Link href={`/learn/${next.slug}`} className="btn btn-primary"><Rocket size={17} /> {doneCount ? "Resume my path" : "Make the first commit"}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
