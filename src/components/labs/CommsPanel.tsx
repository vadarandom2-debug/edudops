"use client";

import { useEffect, useRef } from "react";
import { Check, Lock, MessageSquare, ListChecks, Sparkles, Zap } from "lucide-react";
import type { AnyLab } from "@/lib/labs/labs";

export type Tab = "story" | "missions" | "concepts";

/** renders `code` spans inside mission copy */
export function Rich({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`)/g).map((p, i) => (p.startsWith("`") ? <code key={i}>{p.slice(1, -1)}</code> : <span key={i}>{p}</span>))}</>;
}

type Props = {
  lab: AnyLab;
  done: string[];
  doneCmd: Record<string, string>;
  typing: boolean;
  tab: Tab;
  setTab(t: Tab): void;
  objective: React.ReactNode;
};

export default function CommsPanel({ lab, done, doneCmd, typing, tab, setTab, objective }: Props) {
  const feed = useRef<HTMLDivElement>(null);
  const current = lab.missions.find((m) => !done.includes(m.id));
  const idx = current ? lab.missions.indexOf(current) : lab.missions.length;
  const shown = lab.missions.slice(0, idx + 1);
  const n = lab.narrator;

  useEffect(() => {
    const el = feed.current;
    if (el && tab === "story") el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [done.length, typing, tab]);

  return (
    <div className="comms">
      <div className="comms-head">
        <span className="comms-avatar">{n.initial}<i /></span>
        <div className="comms-who">
          <b>{n.name} <span>· {n.role}</span></b>
          <span className="mono">{n.channel}</span>
        </div>
      </div>

      <div className="comms-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "story"} className={tab === "story" ? "on" : ""} onClick={() => setTab("story")}><MessageSquare size={13} /> Story</button>
        <button role="tab" aria-selected={tab === "missions"} className={tab === "missions" ? "on" : ""} onClick={() => setTab("missions")}><ListChecks size={13} /> Missions <em>{done.length}/{lab.missions.length}</em></button>
        <button role="tab" aria-selected={tab === "concepts"} className={tab === "concepts" ? "on" : ""} onClick={() => setTab("concepts")}><Sparkles size={13} /> Concepts <em>{done.length}</em></button>
      </div>

      <div className="comms-body" ref={feed}>
        {tab === "story" && (
          <div className="feed">
            {shown.map((m, i) => {
              const newAct = i === 0 || lab.missions[i - 1].act !== m.act;
              const isDone = done.includes(m.id);
              const isTyping = !isDone && typing;
              return (
                <div key={m.id} className="feed-group">
                  {newAct && <div className="act-div"><span>Act {m.act + 1}</span>{lab.acts[m.act]}</div>}
                  {isTyping ? (
                    <div className="msg them typing" aria-label={`${n.name} is typing`}><i /><i /><i /></div>
                  ) : (
                    <div className={`msg them ${m.boss ? "boss" : ""}`}>
                      {m.boss && <span className="boss-chip">⚔ boss fight</span>}
                      <Rich text={m.say ?? m.brief} />
                    </div>
                  )}
                  {isDone && doneCmd[m.id] && <div className="msg me"><code>$ {doneCmd[m.id]}</code></div>}
                  {isDone && <div className="msg sys"><Check size={12} strokeWidth={3} /> {m.title} <b>+{m.xp} XP</b></div>}
                </div>
              );
            })}
            {!current && <div className="msg them finale">🏆 <Rich text={lab.finale} /></div>}
          </div>
        )}

        {tab === "missions" && (
          <div className="mlist">
            {lab.acts.map((a, ai) => (
              <div key={a} className="mlist-act">
                <div className="act-div"><span>Act {ai + 1}</span>{a}</div>
                {lab.missions.filter((m) => m.act === ai).map((m) => {
                  const isDone = done.includes(m.id);
                  const isNow = m === current;
                  return (
                    <div key={m.id} className={`mrow ${isDone ? "done" : isNow ? "now" : ""}`}>
                      <span className="mrow-dot">{isDone ? <Check size={11} strokeWidth={3} /> : isNow ? lab.missions.indexOf(m) + 1 : <Lock size={10} />}</span>
                      <span className="mrow-t">{m.title}{m.boss && <i> ⚔</i>}</span>
                      <span className="mrow-xp">{m.xp}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {tab === "concepts" && (
          <div className="concepts">
            {lab.missions.map((m) => {
              const got = done.includes(m.id);
              return (
                <div key={m.id} className={`concept ${got ? "got" : ""}`}>
                  {got ? (
                    <>
                      <span className="concept-t"><Zap size={11} fill="currentColor" /> {m.title}</span>
                      <p><Rich text={m.learn} /></p>
                    </>
                  ) : (
                    <span className="concept-locked"><Lock size={12} /> locked</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="comms-objective">{objective}</div>
    </div>
  );
}
