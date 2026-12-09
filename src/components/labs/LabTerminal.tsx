"use client";

import { useEffect, useRef, useState } from "react";
import { CornerDownLeft } from "lucide-react";
import type { Line } from "@/lib/labs/types";

type Props = {
  lines: Line[];
  prompt: string;
  chips: string[];
  words?: string[];
  onRun(cmd: string): void;
  title: string;
};

export default function LabTerminal({ lines, prompt, chips, words = [], onRun, title }: Props) {
  const [value, setValue] = useState("");
  const [hist, setHist] = useState<string[]>([]);
  const [hi, setHi] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const run = () => {
    const cmd = value.trim();
    setValue("");
    setHi(-1);
    if (!cmd) return;
    setHist((h) => [...h.filter((x) => x !== cmd), cmd]);
    onRun(cmd);
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); run(); }
    else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!hist.length) return;
      const n = hi < 0 ? hist.length - 1 : Math.max(0, hi - 1);
      setHi(n); setValue(hist[n]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (hi < 0) return;
      const n = hi + 1;
      if (n >= hist.length) { setHi(-1); setValue(""); } else { setHi(n); setValue(hist[n]); }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const parts = value.split(" ");
      const lastWord = parts[parts.length - 1];
      if (!lastWord) return;
      const pool = [...new Set([...words, ...chips.flatMap((c) => c.split(" "))])];
      const hit = pool.filter((w) => w.startsWith(lastWord) && w !== lastWord);
      if (hit.length === 1) { parts[parts.length - 1] = hit[0]; setValue(parts.join(" ") + " "); }
    } else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); onRun("clear"); }
  };

  const fill = (c: string) => {
    setValue(c);
    input.current?.focus({ preventScroll: true });
  };

  return (
    <div className="lab-term" onClick={() => window.getSelection()?.isCollapsed && input.current?.focus({ preventScroll: true })}>
      <div className="win-bar">
        <span className="win-dots"><i /><i /><i /></span>
        <span className="lab-term-title">{title}</span>
        <span className="lab-term-kbd">↑↓ history · Tab complete</span>
      </div>
      <div className="lab-term-body" ref={scroller} aria-live="polite">
        {lines.map((l, i) => (
          <div key={i} className={`tl tl-${l.t}`}>{l.s || " "}</div>
        ))}
        <div className="tl-input">
          <span className="tl-prompt">{prompt}</span>
          <input
            ref={input}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKey}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            enterKeyHint="go"
            aria-label="terminal input"
          />
        </div>
      </div>
      {chips.length > 0 && (
        <div className="lab-chips" onClick={(e) => e.stopPropagation()}>
          <span className="lab-chips-lbl">try</span>
          {chips.map((c, i) => (
            <button key={`${i}:${c}`} className="lab-chip" onClick={() => fill(c)}>{c}</button>
          ))}
          <button className="lab-run" onClick={run} aria-label="Run command"><CornerDownLeft size={15} /> run</button>
        </div>
      )}
    </div>
  );
}
