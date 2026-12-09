"use client";

import { useEffect, useState } from "react";
import { CURRICULUM } from "@/data/curriculum";
import { commitHash } from "@/lib/journey";

const TERM_COLORS = ["#fbbf24", "#ff5c93", "#a78bfa", "#22d3ee"];
const CMD = "git log --graph --oneline you/career";

export default function HeroTerminal({ isDone, currentIdx }: { isDone: (slug: string) => boolean; currentIdx: number }) {
  const [typed, setTyped] = useState(0);

  useEffect(() => {
    if (typed >= CMD.length) return;
    const t = setTimeout(() => setTyped((n) => n + 1), typed === 0 ? 500 : 38);
    return () => clearTimeout(t);
  }, [typed]);

  const ready = typed >= CMD.length;
  const rows = CURRICULUM.map((s, i) => ({ s, i })).reverse();

  return (
    <div className="term term-3d">
      <div className="win-bar">
        <span className="win-dots"><i /><i /><i /></span>
        <span>~/edudops — zsh</span>
        <span style={{ marginLeft: "auto" }}>⎇ you/career</span>
      </div>
      <div className="term-body">
        <div className="prompt">
          <span className="u">you@edudops</span> <span className="p">~</span> $ {CMD.slice(0, typed)}
          {!ready && <span className="caret" />}
        </div>
        {ready && rows.map(({ s, i }, n) => {
          const done = s.articles.every((a) => isDone(a.slug));
          const isHead = i === currentIdx;
          const color = TERM_COLORS[i % TERM_COLORS.length];
          return (
            <div key={s.id} className="log-row" style={{ animationDelay: `${n * 0.09}s` }}>
              <span className="g" style={{ color }}>{isHead ? "◉" : "*"}</span>
              <span className="h">{commitHash(s.id)}</span>
              {isHead && <span className="ref head">(HEAD → you)</span>}
              {i === 0 && !isHead && <span className="ref">(tag: start)</span>}
              <span className={`msg ${done || isHead ? "" : "todo"}`}>feat: {s.title.toLowerCase()}</span>
              {done ? <span className="ok">✓</span> : <span className="pend">{s.articles.reduce((m, a) => m + a.readTime, 0)}m</span>}
            </div>
          );
        })}
        {ready && (
          <div className="prompt" style={{ marginTop: 6, opacity: 0, animation: `rowIn .4s ${rows.length * 0.09 + 0.1}s forwards` }}>
            <span className="u">you@edudops</span> <span className="p">~</span> $ <span className="caret" />
          </div>
        )}
      </div>
    </div>
  );
}
