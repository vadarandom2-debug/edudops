"use client";

import { useRef } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Clock } from "lucide-react";
import { CURRICULUM, getAllArticles } from "@/data/curriculum";
import { sectionColor } from "@/lib/journey";
import TechIcon, { SECTION_ICON_MAP } from "@/components/TechIcons";

export function ReelNav({ target }: { target: React.RefObject<HTMLDivElement | null> }) {
  const go = (dir: number) => target.current?.scrollBy({ left: dir * 640, behavior: "smooth" });
  return (
    <div className="reel-nav">
      <button onClick={() => go(-1)} aria-label="Previous episodes"><ArrowLeft size={18} /></button>
      <button onClick={() => go(1)} aria-label="Next episodes"><ArrowRight size={18} /></button>
    </div>
  );
}

export default function SeasonReel({ isDone, reelRef }: { isDone: (slug: string) => boolean; reelRef: React.RefObject<HTMLDivElement | null> }) {
  const episodes = [...getAllArticles()].sort((a, b) => a.week - b.week);
  return (
    <div className="reel-wrap">
      <div className="reel" ref={reelRef}>
        {episodes.map((a, n) => {
          const si = CURRICULUM.findIndex((s) => s.articles.some((x) => x.slug === a.slug));
          const s = CURRICULUM[si];
          return (
            <Link key={a.slug} href={`/learn/${a.slug}`} className="ep" style={{ "--c": sectionColor(si) } as React.CSSProperties}>
              <div className="ep-top">
                <span className="eyebrow">Ep {String(n + 1).padStart(2, "0")} · Week {a.week}</span>
                {isDone(a.slug)
                  ? <span className="check on"><Check size={12} strokeWidth={3} /></span>
                  : <TechIcon name={SECTION_ICON_MAP[s.id]} size={26} />}
              </div>
              <div className="ep-week">{String(a.week).padStart(2, "0")}</div>
              <h3>{a.title}</h3>
              <div className="ep-meta">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Clock size={12} /> {a.readTime} min</span>
                <span>{s.title}</span>
                <span className="xp" style={{ marginLeft: "auto" }}>+{a.xp}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
