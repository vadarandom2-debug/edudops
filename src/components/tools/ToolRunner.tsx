"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpDown, Check, Copy, Download, Eraser, Play, RefreshCw, RotateCcw } from "lucide-react";
import type { Field, Result, Tool, Values } from "@/lib/tools/types";
import Findings, { ScoreRing } from "./Findings";

const initial = (fields: Field[]): Values => Object.fromEntries(fields.map((f) => [f.id, f.init ?? ""]));
const empty = (fields: Field[]): Values => Object.fromEntries(fields.map((f) => [f.id, f.kind === "text" ? "" : f.init]));

function useCopy() {
  const [done, setDone] = useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); } catch { /* clipboard blocked: nothing to do */ }
    setDone(key);
    setTimeout(() => setDone((d) => (d === key ? null : d)), 1400);
  };
  return { done, copy };
}

function FieldInput({ f, value, set }: { f: Field; value: Values[string]; set: (v: Values[string]) => void }) {
  if (f.kind === "check") {
    return (
      <label className="tl-check">
        <input type="checkbox" checked={value === true} onChange={(e) => set(e.target.checked)} />
        <span className="tl-switch" aria-hidden /> {f.label}
      </label>
    );
  }
  return (
    <label className="tl-field">
      <span className="tl-label">{f.label}</span>
      {f.kind === "select" ? (
        <select value={String(value)} onChange={(e) => set(e.target.value)}>
          {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      ) : f.kind === "number" ? (
        <input type="number" value={Number.isNaN(value as number) ? "" : String(value)} min={f.min} max={f.max} step={f.step ?? 1}
          onChange={(e) => set(e.target.value === "" ? NaN : Number(e.target.value))} />
      ) : (f.rows ?? 1) > 1 ? (
        <textarea className={f.mono ? "mono" : ""} rows={f.rows} value={String(value)} placeholder={f.placeholder} spellCheck={false} onChange={(e) => set(e.target.value)} />
      ) : (
        <input className={f.mono ? "mono" : ""} value={String(value)} placeholder={f.placeholder} spellCheck={false} autoComplete="off" onChange={(e) => set(e.target.value)} />
      )}
    </label>
  );
}

function SortTable({ head, rows }: { head: string[]; rows: string[][] }) {
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);
  const shown = useMemo(() => {
    if (!sort) return rows;
    const coll = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
    return [...rows].sort((a, b) => coll.compare(a[sort.col] ?? "", b[sort.col] ?? "") * sort.dir);
  }, [rows, sort]);
  return (
    <div className="tl-table-wrap">
      <table className="tl-table">
        <thead>
          <tr>{head.map((h, i) => (
            <th key={i}><button onClick={() => setSort((s) => (s?.col === i ? { col: i, dir: s.dir === 1 ? -1 : 1 } : { col: i, dir: 1 }))}>
              {h} <ArrowUpDown size={12} className={sort?.col === i ? "on" : ""} />
            </button></th>
          ))}</tr>
        </thead>
        <tbody>{shown.map((r, i) => <tr key={i}>{head.map((_, j) => <td key={j}>{r[j]}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Output({ r, tool }: { r: Result; tool: Tool }) {
  const { done, copy } = useCopy();
  const download = () => {
    const blob = new Blob([r.text ?? ""], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${tool.id}.${r.ext ?? "txt"}`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="tl-out" aria-live="polite">
      {r.error && <div className="tl-error">{r.error}</div>}
      {r.score && <ScoreRing score={r.score} />}
      {r.score && r.findings && <Findings key={r.findings.map((f) => f.title).join("|")} list={r.findings} />}
      {r.stats && (
        <dl className="tl-stats">
          {r.stats.map(([k, v]) => (
            <button key={k} className="tl-stat" onClick={() => copy(k, v)} title="Click to copy">
              <dt>{k}</dt>
              <dd>{v}</dd>
              <span className="tl-stat-copy">{done === k ? <Check size={13} /> : <Copy size={13} />}</span>
            </button>
          ))}
        </dl>
      )}
      {r.text !== undefined && (
        <div className="tl-text">
          <div className="tl-text-bar">
            <span>Result</span>
            <button className="tl-mini" onClick={() => copy("text", r.text ?? "")}>{done === "text" ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}</button>
            <button className="tl-mini" onClick={download}><Download size={14} /> .{r.ext ?? "txt"}</button>
          </div>
          <pre>{r.text || " "}</pre>
        </div>
      )}
      {r.diff && (
        <pre className="tl-diff">{r.diff.map((d, i) => <span key={i} className={d.t === "+" ? "add" : d.t === "-" ? "del" : ""}>{d.s}</span>)}</pre>
      )}
      {r.marks && <pre className="tl-diff">{r.marks.map((m, i) => (m.hit ? <mark key={i}>{m.s}</mark> : <span key={i}>{m.s}</span>))}</pre>}
      {r.table && <SortTable head={r.table.head} rows={r.table.rows} />}
      {!r.score && r.findings && <Findings key={r.findings.map((f) => f.title).join("|")} list={r.findings} />}
      {r.note && <p className="tl-note">{r.note}</p>}
    </div>
  );
}

export default function ToolRunner({ tool }: { tool: Tool }) {
  const [vals, setVals] = useState<Values>(() => initial(tool.fields));
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const seq = useRef(0);

  const exec = async (v: Values) => {
    const my = ++seq.current;
    setBusy(true);
    try {
      const r = await tool.run(v);
      if (my === seq.current) setRes(r);
    } catch (e) {
      if (my === seq.current) setRes({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      if (my === seq.current) setBusy(false);
    }
  };

  // Live tools re-run shortly after each change; button tools run once on open, then on demand.
  useEffect(() => {
    if (tool.button && nonce === 0 && res) return;
    const t = setTimeout(() => exec(vals), tool.button ? 0 : 160);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.button ? null : vals, nonce]);

  const set = (id: string) => (v: Values[string]) => setVals((s) => ({ ...s, [id]: v }));
  const checks = tool.fields.filter((f) => f.kind === "check");
  const rest = tool.fields.filter((f) => f.kind !== "check");

  return (
    <div className="tl-runner">
      <div className="card tl-in">
        <div className="tl-fields">
          {rest.map((f) => <FieldInput key={f.id} f={f} value={vals[f.id]} set={set(f.id)} />)}
          {checks.length > 0 && <div className="tl-checks">{checks.map((f) => <FieldInput key={f.id} f={f} value={vals[f.id]} set={set(f.id)} />)}</div>}
        </div>
        <div className="tl-actions">
          {tool.button && <button className="btn btn-primary btn-sm" onClick={() => setNonce((n) => n + 1)} disabled={busy}><Play size={15} /> {busy ? "Working…" : tool.button}</button>}
          {tool.again && <button className="btn btn-ghost btn-sm" onClick={() => setNonce((n) => n + 1)}><RefreshCw size={15} /> Regenerate</button>}
          <span className="tl-grow" />
          <button className="tl-mini" onClick={() => setVals(initial(tool.fields))}><RotateCcw size={14} /> Example</button>
          <button className="tl-mini" onClick={() => setVals(empty(tool.fields))}><Eraser size={14} /> Clear</button>
        </div>
      </div>
      <div className={`card tl-res ${busy && !tool.button ? "busy" : ""}`}>
        {res ? <Output r={res} tool={tool} /> : <p className="tl-note">Working…</p>}
      </div>
    </div>
  );
}
