"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Lock, Search, Star, Wrench, X } from "lucide-react";
import "../home.css";
import "../hub.css";
import "./tools.css";
import { useReveal } from "@/lib/useReveal";
import { CatIcon } from "@/components/tools/CatIcon";
import { POPULAR, STANDOUT, TOOL_CATS, TOOLS, toolById } from "@/lib/tools";
import type { CatId } from "@/lib/tools/types";

export default function ToolsHub() {
  const [cat, setCat] = useState<CatId | "all">("all");
  const [query, setQuery] = useState("");
  useReveal([]);

  const q = query.trim().toLowerCase();
  const shown = useMemo(() => TOOL_CATS
    .filter((c) => cat === "all" || c.id === cat)
    .map((c) => ({ ...c, tools: TOOLS.filter((t) => t.cat === c.id && (!q || `${t.name} ${t.blurb} ${t.keywords ?? ""} ${c.label}`.toLowerCase().includes(q))) }))
    .filter((c) => c.tools.length), [cat, q]);
  const popular = POPULAR.map(toolById).filter((t) => t !== undefined);

  return (
    <>
      <section className="hub-hero">
        <div className="blobs" aria-hidden><span className="blob a" /><span className="blob c" /><span className="blob d" /></div>
        <div className="container">
          <span className="kicker" data-reveal><Wrench size={14} /> DevOps tools</span>
          <h1 data-reveal style={{ "--d": ".08s" } as React.CSSProperties}>
            The small jobs,<br /><span className="serif aurora-text">done in a click.</span>
          </h1>
          <p className="hub-lead" data-reveal style={{ "--d": ".16s" } as React.CSSProperties}>
            {TOOLS.length} free tools for the things you reach for every day: decode a Secret, check a cron schedule,
            split a subnet, read a JWT, turn YAML into JSON. <b>They run in your browser</b>, so nothing you paste is uploaded.
          </p>
        </div>
      </section>

      <section className="hub-sec hub-sec-tight">
        <div className="container">
          <div className="hub-tools">
            <label className="hub-search">
              <Search size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, e.g. base64, cron, subnet, jwt…" />
              {query && <button onClick={() => setQuery("")} aria-label="Clear search"><X size={14} /></button>}
            </label>
          </div>

          <div className="chips">
            <button className={`chip ${cat === "all" ? "on" : ""}`} onClick={() => setCat("all")}>All <i>{TOOLS.length}</i></button>
            {TOOL_CATS.map((c) => (
              <button key={c.id} className={`chip ${cat === c.id ? "on" : ""}`} onClick={() => setCat(c.id)}>
                <CatIcon icon={c.icon} size={15} /> {c.label} <i>{TOOLS.filter((t) => t.cat === c.id).length}</i>
              </button>
            ))}
          </div>

          {cat === "all" && !q && (
            <div className="res-group tl-popular">
              <div className="res-group-head">
                <span className="res-group-icon"><Star size={22} /></span>
                <div><h2>Start here</h2><p>Tools that check your work and teach you why, then the everyday favourites.</p></div>
              </div>
              <div className="tl-grid">
                {popular.map((t) => (
                  <Link key={t.id} href={`/tools/${t.id}`} className={`card card-hover tl-card pop ${STANDOUT.has(t.id) ? "doc" : ""}`}>
                    {STANDOUT.has(t.id) && <span className="tl-card-new">Only on EduDops</span>}
                    <span className="tl-card-cat"><CatIcon icon={TOOL_CATS.find((c) => c.id === t.cat)!.icon} size={14} /> {TOOL_CATS.find((c) => c.id === t.cat)!.label}</span>
                    <h3>{t.name} <ArrowRight size={15} /></h3>
                    <p>{t.blurb}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {shown.length === 0 && <p className="hub-empty">No tool matches “{query}”. Try another word or clear the search.</p>}

          {shown.map((c) => (
            <div key={c.id} id={c.id} className="res-group">
              <div className="res-group-head">
                <span className="res-group-icon"><CatIcon icon={c.icon} size={22} /></span>
                <div><h2>{c.label}</h2><p>{c.blurb}</p></div>
              </div>
              <div className="tl-grid">
                {c.tools.map((t) => (
                  <Link key={t.id} href={`/tools/${t.id}`} className={`card card-hover tl-card ${STANDOUT.has(t.id) ? "doc" : ""}`}>
                    <h3>{t.name} <ArrowRight size={15} /></h3>
                    <p>{t.blurb}</p>
                  </Link>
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
              <h2><Lock size={22} /> Private by design</h2>
              <p>Every tool except DNS Lookup works offline inside this page. Then use what you learned: the labs let you run the real commands.</p>
            </div>
            <div className="hub-cta-btns">
              <Link href="/labs" className="btn btn-primary">Open labs <ArrowRight size={16} /></Link>
              <Link href="/resources" className="btn btn-ghost">Resources</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
