import type { SceneSpec, Fx } from "./scene";

export type LineKind = "in" | "out" | "err" | "ok" | "dim" | "info" | "warn" | "red";
export type Line = { t: LineKind; s: string };

export type RunResult<S> = { state: S; out: Line[]; clear?: boolean; fx?: Fx[] };

export type LastCmd = { raw: string; cmd: string; args: string[]; ok: boolean; out: Line[] };

export type LabEngine<S> = {
  init(): S;
  run(state: S, line: string): RunResult<S>;
  prompt(state: S): string;
  scene(state: S): SceneSpec;
  /** commands offered for tab-completion */
  words?: string[];
};

export type Mission<S> = {
  id: string;
  /** index into Lab.acts */
  act: number;
  title: string;
  /** the narrator's chat message that sets up the mission */
  say?: string;
  /** the objective, short and imperative */
  brief: string;
  hints: string[];
  xp: number;
  /** concept card shown when completed */
  learn: string;
  boss?: boolean;
  check(state: S, last: LastCmd): boolean;
  /** runs once when the mission becomes active */
  setup?(state: S): { state: S; out?: Line[] };
};

export type Narrator = { name: string; role: string; channel: string; initial: string };

export type Lab<S> = {
  id: string;
  title: string;
  kicker: string;
  story: { title: string; tagline: string };
  blurb: string;
  color: string;
  icon: string;
  article: string;
  acts: string[];
  narrator: Narrator;
  welcome: Line[];
  legend: [string, string][];
  finale: string;
  engine: LabEngine<S>;
  missions: Mission<S>[];
};

export const L = {
  out: (s: string): Line => ({ t: "out", s }),
  err: (s: string): Line => ({ t: "err", s }),
  ok: (s: string): Line => ({ t: "ok", s }),
  dim: (s: string): Line => ({ t: "dim", s }),
  info: (s: string): Line => ({ t: "info", s }),
  warn: (s: string): Line => ({ t: "warn", s }),
  red: (s: string): Line => ({ t: "red", s }),
};

/** Shell-ish tokenizer: respects single/double quotes, splits `|`, `>`, `>>` into their own tokens. */
export function tokenize(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let had = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; had = true; continue; }
    if (c === " " || c === "\t") {
      if (cur || had) out.push(cur);
      cur = ""; had = false;
      continue;
    }
    if (c === "|" || c === ">") {
      if (cur || had) out.push(cur);
      cur = ""; had = false;
      if (c === ">" && line[i + 1] === ">") { out.push(">>"); i++; }
      else out.push(c);
      continue;
    }
    cur += c;
  }
  if (cur || had) out.push(cur);
  return out;
}

export function humanSize(n: number): string {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + "G";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return String(n);
}
