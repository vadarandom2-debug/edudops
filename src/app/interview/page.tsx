"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Check, ChevronDown, Cloud, Dices, MessageCircleQuestion, Network, Search, Shield, Target, Users, X } from "lucide-react";
import "../home.css";
import "../hub.css";
import TechIcon, { TECH_ICONS } from "@/components/TechIcons";
import { useReveal } from "@/lib/useReveal";
import { ASK_THEM, MISTAKES, PLAN, QUESTIONS, STAGES, STAR, TOPICS, type Level, type TopicId } from "@/data/interview";

const KEY = "edudops-interview-v1";
const LUCIDE = { net: Network, cloud: Cloud, shield: Shield, users: Users } as const;

function TopicIcon({ icon, size = 18 }: { icon: string; size?: number }) {
  if (icon in TECH_ICONS) return <TechIcon name={icon as keyof typeof TECH_ICONS} size={size} />;
  const I = LUCIDE[icon as keyof typeof LUCIDE] ?? Target;
  return <I size={size} />;
}

export default function InterviewPage() {
  const [topic, setTopic] = useState<TopicId | "all">("all");
  const [level, setLevel] = useState<Level | "all">("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [ready, setReady] = useState(false);
  useReveal([]);

  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { /* ignore bad data */ }
    setReady(true);
  }, []);
  useEffect(() => { if (ready) localStorage.setItem(KEY, JSON.stringify(done)); }, [done, ready]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return QUESTIONS.filter((x) =>
      (topic === "all" || x.topic === topic) &&
      (level === "all" || x.level === level) &&
      (!q || `${x.q} ${x.answer.join(" ")}`.toLowerCase().includes(q)));
  }, [topic, level, query]);

  const practiced = QUESTIONS.filter((x) => done[x.id]).length;
  const pct = Math.round((practiced / QUESTIONS.length) * 100);

  const drill = () => {
    const pool = list.filter((x) => !done[x.id]);
    const pick = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length || list.length))];
    if (!pick) return;
    setOpen(pick.id);
    requestAnimationFrame(() => document.getElementById(`q-${pick.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  return (
    <>
      <section className="hub-hero">
        <div className="blobs" aria-hidden><span className="blob a" /><span className="blob b" /><span className="blob c" /></div>
        <div className="container">
          <span className="kicker" data-reveal><MessageCircleQuestion size={14} /> Interview prep</span>
          <h1 data-reveal style={{ "--d": ".08s" } as React.CSSProperties}>
            Walk in ready.<br /><span className="serif aurora-text">Talk like an engineer.</span>
          </h1>
          <p className="hub-lead" data-reveal style={{ "--d": ".16s" } as React.CSSProperties}>
            {QUESTIONS.length} real DevOps interview questions across {TOPICS.length} topics. Each shows what the interviewer is
            <b> actually testing</b>, a strong answer outline, and the trap most candidates fall into.
          </p>
          <div className="hub-meter" data-reveal style={{ "--d": ".24s" } as React.CSSProperties}>
            <div className="hub-meter-top"><span>Practiced</span><b>{practiced}/{QUESTIONS.length}</b></div>
            <div className="hub-bar"><span style={{ width: `${pct}%` }} /></div>
          </div>
        </div>
      </section>

      {/* Stages */}
      <section className="hub-sec">
        <div className="container">
          <div className="hub-head" data-reveal>
            <span className="eyebrow">The loop</span>
            <h2>Six rounds you&apos;ll <span className="serif">probably</span> meet</h2>
          </div>
          <div className="stage-row">
            {STAGES.map((s, i) => (
              <div key={s.n} className="card stage" data-reveal style={{ "--d": `${i * 0.05}s` } as React.CSSProperties}>
                <div className="stage-top"><span className="stage-n">{s.n}</span><span className="stage-time">{s.time}</span></div>
                <h3>{s.title}</h3>
                <p>{s.tip}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Question bank */}
      <section className="hub-sec" id="questions">
        <div className="container">
          <div className="hub-head" data-reveal>
            <span className="eyebrow">Question bank</span>
            <h2>Practice out loud, <span className="serif">then</span> open the answer</h2>
          </div>

          <div className="hub-tools">
            <label className="hub-search">
              <Search size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search questions, e.g. DNS, OOM, rebase…" />
              {query && <button onClick={() => setQuery("")} aria-label="Clear search"><X size={14} /></button>}
            </label>
            <div className="seg" role="group" aria-label="Level">
              {(["all", "junior", "mid", "senior"] as const).map((l) => (
                <button key={l} className={level === l ? "on" : ""} onClick={() => setLevel(l)}>{l === "all" ? "All levels" : l}</button>
              ))}
            </div>
            <button className="btn btn-primary btn-sm" onClick={drill}><Dices size={15} /> Random drill</button>
          </div>

          <div className="chips">
            <button className={`chip ${topic === "all" ? "on" : ""}`} onClick={() => setTopic("all")}>All <i>{QUESTIONS.length}</i></button>
            {TOPICS.map((t) => (
              <button key={t.id} className={`chip ${topic === t.id ? "on" : ""}`} onClick={() => setTopic(t.id)}>
                <TopicIcon icon={t.icon} size={15} /> {t.label} <i>{QUESTIONS.filter((x) => x.topic === t.id).length}</i>
              </button>
            ))}
          </div>

          <div className="qlist">
            {list.length === 0 && <p className="hub-empty">No questions match. Try another topic or clear the search.</p>}
            {list.map((x) => {
              const t = TOPICS.find((tt) => tt.id === x.topic)!;
              const isOpen = open === x.id;
              return (
                <article key={x.id} id={`q-${x.id}`} className={`card qcard ${isOpen ? "open" : ""} ${done[x.id] ? "done" : ""}`}>
                  <button className="q-head" onClick={() => setOpen(isOpen ? null : x.id)} aria-expanded={isOpen}>
                    <span className="q-icon"><TopicIcon icon={t.icon} size={18} /></span>
                    <span className="q-text">
                      <span className="q-meta">{t.label} · <span className={`lvl ${x.level}`}>{x.level}</span></span>
                      <span className="q-q" dangerouslySetInnerHTML={{ __html: md(x.q) }} />
                    </span>
                    {done[x.id] && <span className="q-done"><Check size={14} /></span>}
                    <ChevronDown className="q-chev" size={18} />
                  </button>
                  {isOpen && (
                    <div className="q-body">
                      <p className="q-probe"><Target size={15} /> <b>What they&apos;re testing:</b> {x.probe}</p>
                      <ul>{x.answer.map((a, i) => <li key={i} dangerouslySetInnerHTML={{ __html: md(a) }} />)}</ul>
                      {x.trap && <p className="q-trap"><AlertTriangle size={15} /> <b>Trap:</b> {x.trap}</p>}
                      <button className={`btn btn-sm ${done[x.id] ? "btn-ghost" : "btn-primary"}`} onClick={() => setDone((d) => ({ ...d, [x.id]: !d[x.id] }))}>
                        <Check size={15} /> {done[x.id] ? "Practiced, undo" : "Mark as practiced"}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* STAR + plan */}
      <section className="hub-sec">
        <div className="container">
          <div className="hub-head" data-reveal>
            <span className="eyebrow">Behavioral rounds</span>
            <h2>Tell stories with <span className="serif aurora-text">STAR</span></h2>
          </div>
          <div className="star-row">
            {STAR.map((s, i) => (
              <div key={s.k} className="card star" data-reveal style={{ "--d": `${i * 0.06}s` } as React.CSSProperties}>
                <span className="star-k">{s.k}</span><h3>{s.title}</h3><p>{s.text}</p>
              </div>
            ))}
          </div>
          <p className="hub-note">Prepare about six stories (an incident, an automation win, a conflict, a failure, a hard deadline, mentoring) and reuse them across questions.</p>
        </div>
      </section>

      <section className="hub-sec">
        <div className="container">
          <div className="hub-head" data-reveal>
            <span className="eyebrow">30-day plan</span>
            <h2>Four weeks from <span className="serif">rusty</span> to ready</h2>
          </div>
          <div className="plan-row">
            {PLAN.map((p, i) => (
              <div key={p.week} className="card plan" data-reveal style={{ "--d": `${i * 0.06}s` } as React.CSSProperties}>
                <span className="eyebrow">{p.week}</span>
                <h3>{p.focus}</h3>
                <ul>{p.items.map((it) => <li key={it}>{it}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="hub-sec">
        <div className="container two-col">
          <div className="card list-card" data-reveal>
            <span className="eyebrow">Ask them</span>
            <h3>Questions that show you&apos;ve done this job</h3>
            <ol>{ASK_THEM.map((a) => <li key={a}>{a}</li>)}</ol>
          </div>
          <div className="card list-card warn" data-reveal style={{ "--d": ".08s" } as React.CSSProperties}>
            <span className="eyebrow">Avoid</span>
            <h3>Mistakes that sink good candidates</h3>
            <ul>{MISTAKES.map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="hub-sec hub-end">
        <div className="container">
          <div className="card hub-cta" data-reveal>
            <div>
              <h2>Practice on real terminals</h2>
              <p>Troubleshooting rounds reward muscle memory. Break and fix things in the labs, then dig into the best free resources.</p>
            </div>
            <div className="hub-cta-btns">
              <Link href="/labs" className="btn btn-primary">Open labs <ArrowRight size={16} /></Link>
              <Link href="/resources" className="btn btn-ghost">DevOps resources</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

// Tiny, safe formatter: escape HTML, then turn `code` into <code>.
function md(s: string) {
  const esc = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc.replace(/`([^`]+)`/g, "<code>$1</code>");
}
