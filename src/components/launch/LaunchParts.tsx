"use client";

// Animated pieces of the launch countdown page.

import { useEffect, useState } from "react";
import { Check, Loader2, Rocket } from "lucide-react";

// ── Rolling digits: each new digit drops in when it changes ──

export function Roll({ value }: { value: string }) {
  return (
    <span className="ln-roll" aria-hidden>
      {value.split("").map((ch, i) => (
        <span className="ln-digit" key={`${i}-${ch}`}>{ch}</span>
      ))}
    </span>
  );
}

// ── A small deploy pipeline whose last stage fills as launch gets closer ──

const STAGES = ["Build", "Test", "Scan", "Deploy", "Live"];

export function Pipeline({ progress }: { progress: number }) {
  // Build/Test/Scan are done; Deploy runs (fills with the countdown); Live waits for launch.
  const live = progress >= 1;
  return (
    <div className="ln-pipe" aria-label={`Launch pipeline, ${Math.round(progress * 100)}% deployed`}>
      {STAGES.map((s, i) => {
        const state = i < 3 || live ? "done" : i === 3 ? "run" : "wait";
        return (
          <div className={`ln-stage ${state}`} key={s} style={{ "--i": i } as React.CSSProperties}>
            <span className="ln-node">
              {state === "done" ? <Check size={16} strokeWidth={3} /> : state === "run" ? <Loader2 size={16} className="ln-spin" /> : <Rocket size={15} />}
            </span>
            <span className="ln-stage-name">{s}</span>
            {i < STAGES.length - 1 && (
              <span className="ln-link">
                <span className="ln-link-fill" style={{ "--p": i < 3 ? 1 : i === 3 ? progress : 0 } as React.CSSProperties} />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── A terminal that types a few launch commands, over and over ──

const LINES = [
  "git push origin launch",
  "kubectl rollout status deploy/edudops",
  "terraform apply -auto-approve",
  "argocd app sync edudops",
  "curl -I https://edu····.com",
];

export function TypingTerminal() {
  const [line, setLine] = useState(0);
  const [chars, setChars] = useState(0);

  useEffect(() => {
    const full = LINES[line];
    const done = chars >= full.length;
    const t = setTimeout(() => {
      if (!done) setChars((c) => c + 1);
      else { setLine((l) => (l + 1) % LINES.length); setChars(0); }
    }, done ? 1700 : 45 + Math.random() * 55);
    return () => clearTimeout(t);
  }, [line, chars]);

  return (
    <div className="ln-term" aria-hidden>
      <div className="ln-term-bar"><i /><i /><i /><span>~/launch — zsh</span></div>
      <div className="ln-term-body">
        <span className="ln-p">you@future</span> <span className="ln-m">~</span> $ {LINES[line].slice(0, chars)}
        <span className="ln-caret" />
      </div>
    </div>
  );
}
