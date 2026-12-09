"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Award, BookOpen, Cloud, Map, Network, Search, Shield, Star, Video, X } from "lucide-react";
import "../home.css";
import "../hub.css";
import TechIcon, { TECH_ICONS } from "@/components/TechIcons";
import { useReveal } from "@/lib/useReveal";
import { CATEGORIES, type Cost } from "@/data/resources";

const LUCIDE = { map: Map, net: Network, cloud: Cloud, shield: Shield, video: Video, award: Award } as const;

function CatIcon({ icon, size = 18 }: { icon: string; size?: number }) {
  if (icon in TECH_ICONS) return <TechIcon name={icon as keyof typeof TECH_ICONS} size={size} />;
  const I = LUCIDE[icon as keyof typeof LUCIDE] ?? BookOpen;
  return <I size={size} />;
}

const COSTS: { id: Cost | "all"; label: string }[] = [
  { id: "all", label: "Any price" }, { id: "free", label: "Free" }, { id: "freemium", label: "Free tier" }, { id: "paid", label: "Paid" },
];

export default function ResourcesPage() {
  const [cat, setCat] = useState("all");
  const [cost, setCost] = useState<Cost | "all">("all");
  const [query, setQuery] = useState("");
  useReveal([]);

  const total = CATEGORIES.reduce((n, c) => n + c.items.length, 0);
  const free = CATEGORIES.reduce((n, c) => n + c.items.filter((i) => i.cost === "free").length, 0);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORIES
      .filter((c) => cat === "all" || c.id === cat)
      .map((c) => ({ ...c, items: c.items.filter((i) =>
        (cost === "all" || i.cost === cost) &&
        (!q || `${i.title} ${i.why} ${i.kind} ${c.label}`.toLowerCase().includes(q))) }))
      .filter((c) => c.items.length);
  }, [cat, cost, query]);

  return (
    <>
      <section className="hub-hero">
        <div className="blobs" aria-hidden><span className="blob a" /><span className="blob c" /><span className="blob d" /></div>
        <div className="container">
          <span className="kicker" data-reveal><BookOpen size={14} /> DevOps resources</span>
          <h1 data-reveal style={{ "--d": ".08s" } as React.CSSProperties}>
            The internet&apos;s best,<br /><span className="serif aurora-text">minus the noise.</span>
          </h1>
          <p className="hub-lead" data-reveal style={{ "--d": ".16s" } as React.CSSProperties}>
            {total} hand-picked books, labs, docs, videos and certs, and <b>{free} of them are completely free</b>.
            Every link was checked in December 2026. Stars mark where we&apos;d start.
          </p>
        </div>
      </section>

      <section className="hub-sec hub-sec-tight">
        <div className="container">
          <div className="hub-tools">
            <label className="hub-search">
              <Search size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, e.g. DNS, Terraform, free book…" />
              {query && <button onClick={() => setQuery("")} aria-label="Clear search"><X size={14} /></button>}
            </label>
            <div className="seg" role="group" aria-label="Price">
              {COSTS.map((c) => <button key={c.id} className={cost === c.id ? "on" : ""} onClick={() => setCost(c.id)}>{c.label}</button>)}
            </div>
          </div>

          <div className="chips">
            <button className={`chip ${cat === "all" ? "on" : ""}`} onClick={() => setCat("all")}>All <i>{total}</i></button>
            {CATEGORIES.map((c) => (
              <button key={c.id} className={`chip ${cat === c.id ? "on" : ""}`} onClick={() => setCat(c.id)}>
                <CatIcon icon={c.icon} size={15} /> {c.label} <i>{c.items.length}</i>
              </button>
            ))}
          </div>

          {shown.length === 0 && <p className="hub-empty">Nothing matches. Try another category or clear the filters.</p>}

          {shown.map((c) => (
            <div key={c.id} className="res-group">
              <div className="res-group-head">
                <span className="res-group-icon"><CatIcon icon={c.icon} size={22} /></span>
                <div><h2>{c.label}</h2><p>{c.blurb}</p></div>
              </div>
              <div className="res-grid">
                {c.items.map((r) => (
                  <a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer" className={`card card-hover res ${r.pick ? "pick" : ""}`}>
                    <div className="res-top">
                      <span className="res-kind">{r.kind}</span>
                      <span className={`res-cost ${r.cost}`}>{r.cost === "freemium" ? "free tier" : r.cost}</span>
                      {r.pick && <span className="res-pick"><Star size={12} /> Start here</span>}
                    </div>
                    <h3>{r.title} <ArrowUpRight size={16} /></h3>
                    <p>{r.why}</p>
                    <span className="res-host">{new URL(r.url).hostname.replace(/^www\./, "")}</span>
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="hub-sec hub-end">
        <div className="container">
          <div className="card hub-cta" data-reveal>
            <div>
              <h2>Reading is step one</h2>
              <p>Turn it into skill: practise in the EduDops labs, then test yourself with the interview question bank.</p>
            </div>
            <div className="hub-cta-btns">
              <Link href="/interview" className="btn btn-primary">Interview prep <ArrowRight size={16} /></Link>
              <Link href="/labs" className="btn btn-ghost">Open labs</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
