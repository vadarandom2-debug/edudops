"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronRight, Crosshair, RotateCcw, Sparkles, Trophy, Zap } from "lucide-react";
import "@/app/labs/labs.css";
import Scene2D, { type SceneHandle } from "@/components/labs/Scene2D";
import LabTerminal from "@/components/labs/LabTerminal";
import CommsPanel, { Rich, type Tab } from "@/components/labs/CommsPanel";
import TechIcon from "@/components/TechIcons";
import { LABS, getLab, labXp } from "@/lib/labs/labs";
import type { Fx } from "@/lib/labs/scene";
import type { Line } from "@/lib/labs/types";
import { markLabMission, openAuth } from "@/lib/auth";
import { useUser } from "@/lib/useUser";
import { LAB_PREFIX, loadLab, queueLabSave } from "@/lib/account";

const storeKey = (id: string) => `${LAB_PREFIX}${id}`;
const TERM_TITLE: Record<string, string> = {
  linux: "ssh dev@pizza-prod-01", "linux-admin": "ssh dev@nimbus-01", "linux-net": "ssh dev@bastion · 10.0.1.5",
  git: "bash · ~/my-app", github: "bash · git + gh", "github-oss": "bash · ~/orbit · git + gh", "github-actions": "bash · ~/pizza-tracker · gh",
  docker: "bash · leo@laptop ~/menu-api", kubernetes: "Azure Cloud Shell · rocket-aks",
  terraform: "bash · ~/infra · terraform", "azure-cli": "Azure Cloud Shell · bash",
  "azure-pipelines": "bash · ~/menu-api · az", argocd: "bash · ~/rocket-pizza-gitops · kubectl + argocd",
  observability: "bash · ~/rocket-obs · docker + logcli",
  "ai-ops": "ops console · #ops-ai",
};

function useDesktop() {
  const [d, setD] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(min-width: 1000px)");
    const f = () => setD(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return d;
}

export default function LabView({ id }: { id: string }) {
  const lab = getLab(id)!;
  const user = useUser();
  const desktop = useDesktop();
  const [state, setState] = useState<unknown>(() => lab.engine.init());
  const [lines, setLines] = useState<Line[]>(lab.welcome);
  const [done, setDone] = useState<string[]>([]);
  const [doneCmd, setDoneCmd] = useState<Record<string, string>>({});
  const [fx, setFx] = useState<{ list: Fx[]; n: number }>({ list: [], n: 0 });
  const [toast, setToast] = useState<{ title: string; xp: number; learn: string; boss?: boolean; n: number } | null>(null);
  const [tab, setTab] = useState<Tab>("story");
  const [typing, setTyping] = useState(false);
  const scene = useRef<SceneHandle>(null);
  const [ready, setReady] = useState(false);
  const savedAt = useRef(0); // when the lab shown was last changed (from either device)
  const touched = useRef(false); // has the learner done anything here since the page opened?

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const restore = (saved: any) => {
    setState(saved.state); setDone(saved.done ?? []); setLines(saved.lines ?? lab.welcome); setDoneCmd(saved.doneCmd ?? {});
    savedAt.current = Number(saved.savedAt) || 0;
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storeKey(id));
      if (raw) restore(JSON.parse(raw));
    } catch { /* corrupted save: start fresh */ }
    setReady(true);
  }, [id, lab]); // eslint-disable-line react-hooks/exhaustive-deps

  // Signed in: if the account has a newer save of this lab (another device), continue from it.
  const uid = user?.uid;
  useEffect(() => {
    if (!ready || !uid) return;
    let live = true;
    loadLab(id, savedAt.current).then((remote) => { if (live && remote && !touched.current) restore(remote); });
    return () => { live = false; };
  }, [ready, uid, id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!ready) return;
    // Only the learner's own commands count as a new save; loading or restoring keeps the old time.
    if (touched.current) savedAt.current = Date.now();
    const raw = JSON.stringify({ state, done, doneCmd, lines: lines.slice(-160), savedAt: savedAt.current });
    localStorage.setItem(storeKey(id), raw);
    if (touched.current) queueLabSave(id, raw);
  }, [ready, id, state, done, doneCmd, lines]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.boss ? 6500 : 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const spec = useMemo(() => lab.engine.scene(state), [lab, state]);
  const current = lab.missions.find((m) => !done.includes(m.id));
  const idx = current ? lab.missions.indexOf(current) : lab.missions.length;
  const earned = lab.missions.filter((m) => done.includes(m.id)).reduce((s, m) => s + m.xp, 0);
  const total = labXp(lab);
  const nextLab = LABS[(LABS.indexOf(lab) + 1) % LABS.length];

  useEffect(() => {
    if (!current) return;
    setTyping(true);
    const t = setTimeout(() => setTyping(false), 1100);
    return () => clearTimeout(t);
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = (raw: string) => {
    touched.current = true;
    const res = lab.engine.run(state, raw);
    const out: Line[] = [...res.out];
    let next = res.state;
    const toks = raw.trim().split(/\s+/);
    const last = { raw: raw.trim(), cmd: toks[0], args: toks.slice(1), ok: !res.out.some((l) => l.t === "err"), out: res.out };
    if (current && current.check(next, last)) {
      const nd = [...done, current.id];
      out.push({ t: "ok", s: `✦ mission complete: ${current.title}  (+${current.xp} XP)` });
      if (user) markLabMission(`${lab.id}:${current.id}`, current.xp);
      setToast({ title: current.title, xp: current.xp, learn: current.learn, boss: current.boss, n: Date.now() });
      setTimeout(() => scene.current?.celebrate(), 250);
      const following = lab.missions.find((m) => !nd.includes(m.id));
      if (following?.setup) {
        const s2 = following.setup(next);
        next = s2.state;
        if (s2.out) out.push(...s2.out);
      }
      setDone(nd);
      setDoneCmd((d) => ({ ...d, [current.id]: raw.trim() }));
    }
    setState(next);
    setLines((prev) => (res.clear ? [] : [...prev, { t: "in", s: `${lab.engine.prompt(state)} ${raw}` }, ...out]));
    if (res.fx?.length) setFx((f) => ({ list: res.fx!, n: f.n + 1 }));
  };

  const reset = () => {
    touched.current = true;
    localStorage.removeItem(storeKey(id));
    setState(lab.engine.init()); setLines(lab.welcome); setDone([]); setDoneCmd({}); setToast(null); setTab("story");
  };

  const objective = current ? (
    <div className="objective" key={current.id}>
      <div className="obj-top">
        <span>Objective · {idx + 1}/{lab.missions.length}</span>
        <span className="obj-xp"><Zap size={11} fill="currentColor" /> +{current.xp}</span>
      </div>
      <h3>{current.boss && <span className="boss-chip">⚔ boss</span>}{current.title}</h3>
      <p><Rich text={current.brief} /></p>
      <details className="obj-hint">
        <summary>Stuck? Show the commands</summary>
        <ol>{current.hints.map((h) => <li key={h}><code>{h}</code></li>)}</ol>
      </details>
      {!user && <button className="obj-guest" onClick={openAuth}><Sparkles size={12} /> Sign in to bank your XP</button>}
    </div>
  ) : (
    <div className="objective done">
      <Trophy size={28} color="var(--lc)" />
      <h3>Lab complete · {total} XP</h3>
      <div className="obj-row">
        <Link href={`/labs/${nextLab.id}`} className="btn btn-primary btn-sm">Next: {nextLab.title} <ArrowRight size={14} /></Link>
        <button className="btn btn-ghost btn-sm obj-ghost" onClick={reset}><RotateCcw size={13} /> Replay</button>
      </div>
    </div>
  );

  const narratorLine = current ? current.say ?? current.brief : lab.finale;

  return (
    <div className="lab" style={{ "--lc": lab.color } as React.CSSProperties}>
      <header className="container lab-hero">
        <div className="crumbs"><Link href="/labs">Labs</Link><ChevronRight size={13} /><span className="here">{lab.title}</span></div>
        <div className="lab-hero-row">
          <div className="lab-title">
            <span className="lab-icon"><TechIcon name={lab.icon} size={30} /></span>
            <div>
              <span className="eyebrow">{lab.kicker} · {lab.title}</span>
              <h1>{lab.story.title}</h1>
              <p className="lab-tagline">{lab.story.tagline}</p>
            </div>
          </div>
          <div className="lab-score">
            <div className="score-big"><Zap size={18} fill="currentColor" /> <b>{earned}</b><span>/ {total} XP</span></div>
            <div className="lab-meter"><span style={{ width: `${(done.length / lab.missions.length) * 100}%` }} /></div>
            <div className="score-links">
              <Link href={`/learn/${lab.article}`}><BookOpen size={13} /> Lesson</Link>
              <button onClick={reset}><RotateCcw size={12} /> Restart</button>
            </div>
          </div>
        </div>
        <div className="acts">
          {lab.acts.map((a, i) => {
            const ms = lab.missions.filter((m) => m.act === i);
            const d = ms.filter((m) => done.includes(m.id)).length;
            const st = d === ms.length ? "done" : current?.act === i ? "now" : "";
            return (
              <div key={a} className={`act ${st}`}>
                <span className="act-n">Act {i + 1}{st === "done" ? " ✓" : ""}</span>
                <b>{a}</b>
                <span className="act-bar"><i style={{ width: `${(d / ms.length) * 100}%` }} /></span>
              </div>
            );
          })}
        </div>
      </header>

      <div className="container">
        {/* phones: brief sits above the diagram */}
        <div className="m-brief">
          <div className="m-say"><span className="comms-avatar sm">{lab.narrator.initial}</span><p><Rich text={narratorLine} /></p></div>
          {objective}
        </div>

        <div className="cockpit">
          <Scene2D ref={scene} spec={spec} fx={fx} pad={desktop ? { top: 100, right: 420, bottom: 16, left: 20, bottomFrac: 0.42 } : { top: 58, right: 12, bottom: 44, left: 12 }}>
            <div className="stage-ui">
              <span className="stage-live"><span className="live-dot" /> live map<span className="hide-sm"> · drag to pan · scroll to zoom</span></span>
              <button className="stage-btn" onClick={() => scene.current?.recenter()} aria-label="Recenter view"><Crosshair size={15} /></button>
            </div>
            <div className="stage-legend">
              {lab.legend.map(([c, t]) => <span key={t}><i style={{ background: c }} />{t}</span>)}
            </div>
            {toast && (
              <div className={`stage-toast ${toast.boss ? "boss" : ""}`} key={toast.n}>
                {toast.boss && <span className="toast-boss">⚔ boss cleared</span>}
                <span className="stage-toast-xp">+{toast.xp} XP</span>
                <b>{toast.title}</b>
                <span><Rich text={toast.learn} /></span>
              </div>
            )}
          </Scene2D>
          <div className="cockpit-term">
            <LabTerminal title={TERM_TITLE[lab.id] ?? "bash"} lines={lines} prompt={lab.engine.prompt(state)} chips={current?.hints ?? []} words={lab.engine.words} onRun={run} />
          </div>
          <aside className="cockpit-comms">
            <CommsPanel lab={lab} done={done} doneCmd={doneCmd} typing={typing} tab={tab} setTab={setTab} objective={objective} />
          </aside>
        </div>
      </div>
    </div>
  );
}
