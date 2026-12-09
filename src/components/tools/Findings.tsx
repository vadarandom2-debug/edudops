"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, BookOpen, Check, CheckCircle2, ChevronDown, Copy, Info, XOctagon } from "lucide-react";
import type { Finding, Result } from "@/lib/tools/types";

const SEV = {
  error: { icon: XOctagon, label: "Problem" },
  warn: { icon: AlertTriangle, label: "Warning" },
  info: { icon: Info, label: "Tip" },
  ok: { icon: CheckCircle2, label: "Good" },
} as const;

export function ScoreRing({ score }: { score: NonNullable<Result["score"]> }) {
  const size = 92, stroke = 8, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const tone = score.value >= 90 ? "var(--ok)" : score.value >= 70 ? "var(--cyan)" : score.value >= 45 ? "var(--amber)" : "var(--danger)";
  return (
    <div className="tl-score">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (c * score.value) / 100} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset .6s ease, stroke .3s" }} />
        <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle">{score.value}</text>
      </svg>
      <div>
        <b style={{ color: tone }}>{score.label}</b>
        <span>Health score out of 100</span>
      </div>
    </div>
  );
}

function Item({ f, open, toggle }: { f: Finding; open: boolean; toggle: () => void }) {
  const [copied, setCopied] = useState(false);
  const S = SEV[f.sev];
  const copy = async () => {
    try { await navigator.clipboard.writeText(f.fix ?? ""); } catch { /* blocked */ }
    setCopied(true); setTimeout(() => setCopied(false), 1300);
  };
  return (
    <li className={`tl-find ${f.sev} ${open ? "open" : ""}`}>
      <button className="tl-find-head" onClick={toggle} aria-expanded={open}>
        <S.icon size={17} className="tl-find-icon" />
        <span className="tl-find-title">{f.title}{f.at && <small>{f.at}</small>}</span>
        <ChevronDown size={15} className="tl-find-chev" />
      </button>
      {open && (
        <div className="tl-find-body">
          <p>{f.why}</p>
          {f.fix && (
            <div className="tl-find-fix">
              <div><span>Fix</span><button className="tl-mini" onClick={copy}>{copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}</button></div>
              <pre>{f.fix}</pre>
            </div>
          )}
          {f.lesson && <Link className="tl-find-lesson" href={`/learn/${f.lesson}`}><BookOpen size={14} /> Learn why in the lesson</Link>}
        </div>
      )}
    </li>
  );
}

export default function Findings({ list }: { list: Finding[] }) {
  const order = { error: 0, warn: 1, info: 2, ok: 3 };
  const sorted = [...list].sort((a, b) => order[a.sev] - order[b.sev]);
  const [open, setOpen] = useState<number | null>(sorted[0]?.sev === "ok" ? null : 0);
  const counts = (["error", "warn", "info", "ok"] as const).map((s) => [s, list.filter((f) => f.sev === s).length] as const).filter(([, n]) => n);
  return (
    <div className="tl-finds">
      <div className="tl-find-counts">
        {counts.map(([s, n]) => <span key={s} className={s}>{n} {SEV[s].label.toLowerCase()}{n > 1 && s !== "ok" ? "s" : ""}</span>)}
      </div>
      <ul>{sorted.map((f, i) => <Item key={`${f.title}-${i}`} f={f} open={open === i} toggle={() => setOpen((o) => (o === i ? null : i))} />)}</ul>
    </div>
  );
}
