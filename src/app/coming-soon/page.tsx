"use client";

import { useEffect, useState } from "react";
import "./coming-soon.css";
import { ParrotMark } from "@/components/Logo";
import TechIcon from "@/components/TechIcons";
import { Pipeline, Roll, TypingTerminal } from "@/components/launch/LaunchParts";
import { LAUNCH_AT } from "@/data/launch";
import ViewCount from "@/components/ViewCount";

const LAUNCH = Date.parse(LAUNCH_AT);
const RUN = 48 * 3600 * 1000; // the "deploy" bar fills over the last 48 hours
const pad = (n: number) => String(n).padStart(2, "0");

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [
    { v: Math.floor(s / 86400), l: "days" },
    { v: Math.floor(s / 3600) % 24, l: "hours" },
    { v: Math.floor(s / 60) % 60, l: "minutes" },
    { v: s % 60, l: "seconds" },
  ];
}

const ORBIT = ["linux", "git", "docker", "kubernetes", "terraform", "azure", "argocd", "grafana"] as const;
const TOPICS = ["Linux", "Git", "GitHub Actions", "Docker", "Kubernetes", "Terraform", "Azure", "Azure Pipelines", "ArgoCD", "Observability", "AI Ops"];
const HEAD = ["All", "of", "DevOps,", "in", "one", "place."];
// Fixed, scattered positions so the stars look the same on server and client.
const STARS: React.CSSProperties[] = Array.from({ length: 28 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  top: `${(i * 53) % 60}%`,
  animationDuration: `${2.4 + (i % 5) * 0.7}s`,
  animationDelay: `${-i * 0.37}s`,
}));

export default function ComingSoon() {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= LAUNCH) window.location.replace("/"); // time's up: the site is open now
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const left = now === null ? null : parts(LAUNCH - now);
  const progress = now === null ? 0 : Math.min(1, Math.max(0, 1 - (LAUNCH - now) / RUN));

  return (
    <div className="ln">
      <div className="ln-sky" aria-hidden>
        <span className="ln-aurora a" /><span className="ln-aurora b" /><span className="ln-aurora c" /><span className="ln-aurora d" />
        {STARS.map((st, i) => <span key={i} className="ln-star" style={st} />)}
      </div>

      <div className="ln-inner">
        <header className="ln-top">
          <span className="ln-tag"><span className="ln-dot" /> Something new is shipping</span>
          <span className="ln-name">Edu<span className="ln-redact"><i /><i /><i /><i /></span></span>
        </header>

        <div className="ln-hero">
          <div>
            <h1 className="ln-title">
              {HEAD.map((w, i) => (
                <span key={i} className={`ln-word ${w === "DevOps," ? "hl" : ""} ${w === "one" ? "serif" : ""}`} style={{ "--i": i } as React.CSSProperties}>
                  {w}{i === 2 && <br />}
                </span>
              ))}
            </h1>
            <p className="ln-lead">
              Lessons, hands-on labs, free tools and interview prep, from your first Linux command to Kubernetes and AI-powered ops.
            </p>
          </div>

          <div className="ln-orbit" aria-hidden>
            <span className="ln-ring r1" /><span className="ln-ring r2" />
            <div className="ln-parrot"><ParrotMark size={120} /></div>
            {ORBIT.map((name, i) => (
              <span key={name} className="ln-sat" style={{ "--i": i, "--n": ORBIT.length } as React.CSSProperties}>
                <span className="ln-sat-in"><TechIcon name={name} size={30} /></span>
              </span>
            ))}
          </div>
        </div>

        <div className="ln-timer" role="timer" aria-label="Time until launch">
          {(left ?? parts(0)).map((p, i) => (
            <div className="ln-cell" key={p.l} style={{ "--i": i } as React.CSSProperties}>
              <b>{left ? <Roll value={pad(p.v)} /> : "--"}</b>
              <span className="sr">{left ? `${p.v} ${p.l}` : ""}</span>
              <small>{p.l}</small>
            </div>
          ))}
        </div>

        <div className="ln-row">
          <Pipeline progress={progress} />
          <TypingTerminal />
        </div>

        <p className="ln-date">Going live <b>12 · 12 · 2026</b> <b>6:30 PM IST</b> <span>· {Math.round(progress * 100)}% deployed</span></p>
      </div>

      <div className="ln-marquee" aria-hidden>
        <div className="ln-track">
          {[...TOPICS, ...TOPICS].map((t, i) => <span key={i}>{t}<i>✦</i></span>)}
        </div>
      </div>

      <p className="ln-foot"><ViewCount className="ln-views" /><a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a></p>
    </div>
  );
}
