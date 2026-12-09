"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, GitBranch } from "lucide-react";
import { CURRICULUM } from "@/data/curriculum";
import { STAGES, commitHash, sectionColor } from "@/lib/journey";
import TechIcon, { SECTION_ICON_MAP } from "@/components/TechIcons";

export default function GitGraph({ isDone }: { isDone: (slug: string) => boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (window.innerHeight * 0.65 - r.top) / r.height));
      el.style.setProperty("--p", p.toFixed(3));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
  }, []);

  let n = 0;
  return (
    <div className="graph" ref={ref}>
      <div className="spine" />
      <div className="spine-fill" />
      {STAGES.map((st) => (
        <div key={st.id}>
          <div className="branch" data-reveal>
            <span className="branch-tag"><GitBranch size={15} /> {st.label} <b>· {st.title}</b></span>
          </div>
          {CURRICULUM.filter((s) => (st.sections as readonly string[]).includes(s.id)).map((s) => {
            const i = CURRICULUM.indexOf(s);
            const side = n++ % 2 === 1 ? "r" : "";
            const done = s.articles.filter((a) => isDone(a.slug)).length;
            const mins = s.articles.reduce((m, a) => m + a.readTime, 0);
            const xp = s.articles.reduce((m, a) => m + a.xp, 0);
            const first = s.articles.find((a) => !isDone(a.slug)) ?? s.articles[0];
            const c = sectionColor(i);
            return (
              <div key={s.id} className={`commit ${side}`} style={{ "--c": c } as React.CSSProperties}>
                <div className="node">
                  <span className={`node-dot ${done === s.articles.length ? "done" : ""}`} />
                  <span className="node-hash">{commitHash(s.id)}</span>
                </div>
                <Link href={`/learn/${first.slug}`} className="card card-hover mod" data-reveal>
                  <div className="mod-top">
                    <span className="icon-box"><TechIcon name={SECTION_ICON_MAP[s.id]} size={26} /></span>
                    <span className="eyebrow">Module</span>
                    <span className="mod-num">{String(i + 1).padStart(2, "0")}</span>
                  </div>
                  <h3>{s.title}</h3>
                  <p className="mod-desc">{s.articles[0].description}</p>
                  <ul className="mod-list">
                    {s.articles.map((a) => (
                      <li key={a.slug}>
                        <span className={`check ${isDone(a.slug) ? "on" : ""}`}><Check size={11} strokeWidth={3} /></span>
                        {a.title}
                      </li>
                    ))}
                  </ul>
                  <div className="mod-foot">
                    <span>{done}/{s.articles.length}</span>
                    <div className="bar"><div className="bar-fill" style={{ width: `${(done / s.articles.length) * 100}%` }} /></div>
                    <span>≈{mins}m · {xp} XP</span>
                  </div>
                  <span className="mod-go"><ArrowUpRight size={18} /></span>
                </Link>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
