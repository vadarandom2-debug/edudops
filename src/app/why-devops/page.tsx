"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, Coins, Cpu, ExternalLink, Layers, Shield, Sparkles, TrendingUp, UserCheck, X, Check } from "lucide-react";
import "../home.css";
import "../hub.css";
import { useReveal } from "@/lib/useReveal";
import { FORCES, HUMAN, LOG, MYTHS, SHIFTS, SOURCES, STACK, STATS } from "@/data/why-devops";

const ICONS = { sparkles: Sparkles, layers: Layers, cpu: Cpu, shield: Shield, coins: Coins, activity: Activity } as const;
const LOG_COLORS = ["#ff5c93", "#fbbf24", "#a78bfa", "#22d3ee"];

// Counts up from 0 the first time the number scrolls into view.
function Counter({ to, suffix }: { to: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(to); return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / 1400);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref}>{n}{suffix}</span>;
}

export default function WhyDevOpsPage() {
  useReveal([]);

  return (
    <>
      <section className="hub-hero why-hero">
        <div className="blobs" aria-hidden><span className="blob a" /><span className="blob b" /><span className="blob c" /><span className="blob d" /></div>
        <div className="container why-hero-grid">
          <div>
            <span className="kicker" data-reveal><TrendingUp size={14} /> The case for DevOps · 2027</span>
            <h1 data-reveal style={{ "--d": ".08s" } as React.CSSProperties}>
              AI writes the code.<br /><span className="serif aurora-text">DevOps decides if it ships.</span>
            </h1>
            <p className="hub-lead" data-reveal style={{ "--d": ".16s" } as React.CSSProperties}>
              More software is being written than ever, much of it by AI. Getting it to production <b>safely, quickly and legally</b> is
              the bottleneck, and that is exactly what DevOps engineers do. Here&apos;s why the skill matters more in 2027, not less.
            </p>
            <div className="hub-cta-btns why-cta" data-reveal style={{ "--d": ".24s" } as React.CSSProperties}>
              <Link href="/#graph" className="btn btn-primary">Start the roadmap <ArrowRight size={16} /></Link>
              <a href="#forces" className="btn btn-ghost">The six forces</a>
            </div>
          </div>

          <div className="term why-term" data-reveal style={{ "--d": ".2s" } as React.CSSProperties}>
            <div className="win-bar">
              <span className="win-dots"><i /><i /><i /></span>
              <span>~/devops — zsh</span>
              <span style={{ marginLeft: "auto" }}>⎇ main</span>
            </div>
            <div className="term-body why-log">
              <div className="prompt"><span className="u">you@edudops</span> <span className="p">~</span> $ git log --oneline devops/history</div>
              {LOG.map((r, i) => (
                <div key={r.hash} className="log-row" style={{ animationDelay: `${0.4 + i * 0.08}s` }}>
                  <span className="g" style={{ color: LOG_COLORS[i % LOG_COLORS.length] }}>{r.head ? "◉" : "*"}</span>
                  <span className="h">{r.hash}</span>
                  {r.head && <span className="ref head">(HEAD → main)</span>}
                  <span className="ref">{r.year}</span>
                  <span className="msg">{r.msg}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="hub-sec">
        <div className="container">
          <div className="why-stats">
            {STATS.map((s, i) => (
              <div key={s.label} className="card why-stat" data-reveal style={{ "--d": `${i * 0.06}s` } as React.CSSProperties}>
                <span className="why-num"><Counter to={s.value} suffix={s.suffix} /></span>
                <p>{s.label}</p>
                <span className="why-src">{s.src}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Forces */}
      <section className="hub-sec" id="forces">
        <div className="container">
          <div className="hub-head" data-reveal>
            <span className="eyebrow">What&apos;s changing</span>
            <h2>Six forces that make DevOps <span className="serif aurora-text">non-negotiable</span></h2>
          </div>
          <div className="force-grid">
            {FORCES.map((f, i) => {
              const I = ICONS[f.icon as keyof typeof ICONS];
              return (
                <article key={f.tag} className="card card-hover force" data-reveal style={{ "--d": `${(i % 3) * 0.06}s` } as React.CSSProperties}>
                  <div className="force-top">
                    <span className="force-icon"><I size={20} /></span>
                    <span className="force-tag">{f.tag}</span>
                  </div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                  <div className="force-foot"><b>{f.stat}</b>{f.src && <span>{f.src}</span>}</div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Then vs now */}
      <section className="hub-sec">
        <div className="container">
          <div className="hub-head" data-reveal>
            <span className="eyebrow">git diff 2020..2027</span>
            <h2>The job didn&apos;t disappear. <span className="serif">It moved up.</span></h2>
          </div>
          <div className="card diff" data-reveal>
            {SHIFTS.map((s) => (
              <div key={s.then} className="diff-row">
                <span className="diff-del"><i>−</i>{s.then}</span>
                <span className="diff-add"><i>+</i>{s.now}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Human skills + myths */}
      <section className="hub-sec">
        <div className="container">
          <div className="hub-head" data-reveal>
            <span className="eyebrow">What AI won&apos;t replace</span>
            <h2>Skills that <span className="serif aurora-text">compound</span></h2>
          </div>
          <div className="human-grid">
            {HUMAN.map((h, i) => (
              <div key={h.title} className="card human" data-reveal style={{ "--d": `${i * 0.05}s` } as React.CSSProperties}>
                <UserCheck size={18} />
                <h3>{h.title}</h3>
                <p>{h.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="hub-sec">
        <div className="container">
          <div className="hub-head" data-reveal>
            <span className="eyebrow">Myth vs reality</span>
            <h2>&ldquo;Is DevOps dead?&rdquo; <span className="serif">No. Here&apos;s why.</span></h2>
          </div>
          <div className="myth-list">
            {MYTHS.map((m, i) => (
              <div key={m.myth} className="card myth" data-reveal style={{ "--d": `${i * 0.06}s` } as React.CSSProperties}>
                <p className="myth-q"><X size={16} /> {m.myth}</p>
                <p className="myth-a"><Check size={16} /> {m.truth}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Skill stack */}
      <section className="hub-sec">
        <div className="container">
          <div className="hub-head" data-reveal>
            <span className="eyebrow">Your 2027 stack</span>
            <h2>Build it bottom-up, <span className="serif">right here</span></h2>
          </div>
          <div className="stack">
            {[...STACK].reverse().map((t, i) => (
              <div key={t.tier} className={`card stack-tier ${t.color}`} data-reveal style={{ "--d": `${i * 0.06}s` } as React.CSSProperties}>
                <span className="stack-name">{t.tier}</span>
                <div className="stack-links">
                  {t.items.map((it) => <Link key={it.h} href={it.h}>{it.l} <ArrowRight size={14} /></Link>)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sources */}
      <section className="hub-sec">
        <div className="container">
          <div className="card sources" data-reveal>
            <span className="eyebrow">Sources · checked December 2026</span>
            <ul>
              {SOURCES.map((s) => (
                <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.label} <ExternalLink size={13} /></a></li>
              ))}
            </ul>
            <p>Gartner&apos;s 80% figure is a forecast for <i>large</i> organizations. The FinOps and reliability points are our own analysis.</p>
          </div>
        </div>
      </section>

      <section className="hub-sec hub-end">
        <div className="container">
          <div className="card hub-cta" data-reveal>
            <div>
              <h2>2027 rewards people who can ship</h2>
              <p>Start with the fundamentals, practise in real terminals, then prove it in the interview.</p>
            </div>
            <div className="hub-cta-btns">
              <Link href="/labs" className="btn btn-primary">Open labs <ArrowRight size={16} /></Link>
              <Link href="/interview" className="btn btn-ghost">Interview prep</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
