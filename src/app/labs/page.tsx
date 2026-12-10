"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Box, Eye, Keyboard, Play, Trophy, Zap } from "lucide-react";
import "../home.css";
import "./labs.css";
import Scene2D from "@/components/labs/Scene2D";
import TechIcon from "@/components/TechIcons";
import { LABS, labXp } from "@/lib/labs/labs";
import { CONTAINER_LABS } from "@/lib/labs/track-containers";
import { CLOUD_LABS } from "@/lib/labs/track-cloud";
import { DELIVERY_LABS } from "@/lib/labs/track-delivery";
import { OBS_LABS } from "@/lib/labs/track-obs";
import { AI_LABS } from "@/lib/labs/track-ai";
import { gitEngine } from "@/lib/labs/git";
import { useReveal } from "@/lib/useReveal";
import { useUser } from "@/lib/useUser";

const DEMO = [
  "git init", 'echo "# app" > README.md', "git add .", 'git commit -m "Initial commit"',
  "git switch -c feature/login", 'echo "<form>" > login.html', "git add .", 'git commit -m "Login form"',
  'echo "<button>" >> login.html', 'git commit -am "Login button"', "git switch main",
  'echo "fix" > CHANGELOG', "git add .", 'git commit -m "Hotfix"', "git merge feature/login",
  "git switch -c feature/ai", 'echo "model" > ai.py', "git add .", 'git commit -m "AI helper"',
];

const TRACKS = [
  { name: "Linux track", icon: "linux", note: "shell → sysadmin → networking", labs: LABS.filter((l) => l.id.startsWith("linux")) },
  { name: "Git & GitHub track", icon: "github", note: "commits → teamwork → open source → CI/CD", labs: LABS.filter((l) => ["git", "github", "github-oss", "github-actions"].includes(l.id)) },
  { name: "Containers track", icon: "docker", note: "images → containers → clusters", labs: CONTAINER_LABS },
  { name: "Cloud & IaC track", icon: "azure", note: "Terraform → Azure", labs: CLOUD_LABS },
  { name: "Delivery track", icon: "azure-devops", note: "Azure Pipelines → ArgoCD GitOps", labs: DELIVERY_LABS },
  { name: "Observability track", icon: "grafana", note: "Loki logs → LogQL → Grafana alerts", labs: OBS_LABS },
  { name: "AI DevOps track", icon: "python", note: "AIOps, ChatOps and AI in the pipeline", labs: AI_LABS },
].filter((t) => t.labs.length > 0);

export default function LabsHub() {
  const user = useUser();
  const [progress, setProgress] = useState<Record<string, number>>({});
  useReveal([]);

  const demo = useMemo(() => {
    let s = gitEngine.init();
    for (const c of DEMO) s = gitEngine.run(s, c).state;
    return gitEngine.scene(s);
  }, []);

  useEffect(() => {
    const p: Record<string, number> = {};
    for (const l of LABS) {
      let here = 0;
      try { here = JSON.parse(localStorage.getItem(`edudops-lab-v2-${l.id}`) ?? "{}").done?.length ?? 0; } catch { /* bad data */ }
      const banked = Object.keys(user?.labs ?? {}).filter((k) => k.startsWith(`${l.id}:`)).length;
      p[l.id] = Math.max(here, banked);
    }
    setProgress(p);
  }, [user]);

  const missions = LABS.reduce((s, l) => s + l.missions.length, 0);
  const xp = LABS.reduce((s, l) => s + labXp(l), 0);

  return (
    <div className="labs-hub">
      <section className="hub-hero">
        <div className="blobs" aria-hidden><span className="blob a" /><span className="blob b" /><span className="blob c" /></div>
        <div className="container hub-hero-grid">
          <div>
            <span className="kicker" data-reveal><span className="live-dot" /> Hands-on labs · new</span>
            <h1 data-reveal>Learn by <span className="serif aurora-text">typing</span>.<br />Watch it happen <span className="stroke">live</span>.</h1>
            <p className="hub-lead" data-reveal>Real commands in a safe, simulated terminal. Every <code>cd</code>, <code>git commit</code> and <code>git push</code> instantly redraws a live diagram, so you see what the command did instead of guessing.</p>
            <div className="hero-cta" data-reveal>
              <Link href="/labs/linux" className="btn btn-primary"><Play size={16} fill="currentColor" /> Start with Linux</Link>
              <a href="#labs" className="btn btn-ghost"><Box size={16} /> Pick a lab</a>
            </div>
            <div className="facts" data-reveal>
              <span><b>{LABS.length}</b> labs</span><span><b>{missions}</b> missions</span><span><b>{xp}</b> XP</span><span><b>works</b> on mobile</span>
            </div>
          </div>
          <Scene2D spec={demo} showcase className="hub-stage" pad={{ top: 64, right: 24, bottom: 24, left: 24 }}>
            <div className="stage-ui"><span className="stage-live"><span className="live-dot" /> a real repo, rendered live · drag me</span></div>
          </Scene2D>
        </div>
      </section>

      <section className="sec" id="labs">
        <div className="container">
          <div className="sec-head">
            <div data-reveal>
              <span className="kicker"><Keyboard size={14} /> Season 01 labs</span>
              <h2>{LABS.length} labs. <span className="serif aurora-text">Zero</span> setup.</h2>
            </div>
            <p data-reveal>Linux from first <code>cd</code> to sysadmin and network debugging, Git from first commit to open-source PRs and CI/CD. No VM, no install, nothing to break.</p>
          </div>
          {TRACKS.map((track) => (
            <div key={track.name} className="hub-track">
              <div className="hub-track-head" data-reveal><TechIcon name={track.icon} size={20} /><b>{track.name}</b><span>{track.note}</span></div>
              <div className={`hub-cards${track.labs.length === 4 ? " t4" : ""}`}>
              {track.labs.map((l) => {
                const i = LABS.indexOf(l);
                const d = progress[l.id] ?? 0;
                const pct = Math.round((d / l.missions.length) * 100);
                return (
                  <Link key={l.id} href={`/labs/${l.id}`} className="hub-card" data-reveal style={{ "--lc": l.color, "--d": `${i * 0.08}s` } as React.CSSProperties}>
                    <div className="hub-card-top">
                      <span className="lab-icon"><TechIcon name={l.icon} size={34} /></span>
                      <span className="hub-num serif">{String(i + 1).padStart(2, "0")}</span>
                    </div>
                    <span className="eyebrow">{l.kicker}</span>
                    <h3>{l.title}</h3>
                    <p>{l.blurb}</p>
                    <ul className="hub-missions">
                      {l.missions.slice(0, 4).map((m) => <li key={m.id}>{m.title}</li>)}
                      <li className="more">+{l.missions.length - 4} more</li>
                    </ul>
                    <div className="hub-card-foot">
                      <div className="lab-meter"><span style={{ width: `${pct}%` }} /></div>
                      <span className="mono">{d}/{l.missions.length} · <Zap size={11} fill="currentColor" /> {labXp(l)} XP</span>
                    </div>
                    <span className="hub-go">{d ? (d === l.missions.length ? "Replay" : "Continue") : "Enter lab"} <ArrowRight size={15} /></span>
                  </Link>
                );
              })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="sec">
        <div className="container">
          <div className="how" data-reveal>
            <div><span className="how-n serif">01</span><Keyboard size={22} /><h3>Type real commands</h3><p>Same syntax you&apos;ll use at work. On a phone, tap a suggestion chip to fill it in.</p></div>
            <div><span className="how-n serif">02</span><Eye size={22} /><h3>See it drawn live</h3><p>Folders, files, commits and branches redraw instantly. Drag to pan, scroll to zoom.</p></div>
            <div><span className="how-n serif">03</span><Trophy size={22} /><h3>Earn XP &amp; rank up</h3><p>Every mission pays XP toward your EduDops rank and the holo badge.</p></div>
          </div>
        </div>
      </section>

    </div>
  );
}
