// Every tool is a small spec: the fields it asks for and a run() that turns their values into a result.
// One shared component (components/tools/ToolRunner) draws the fields and the result for all of them.

export type Field =
  | { id: string; kind: "text"; label: string; init?: string; placeholder?: string; rows?: number; mono?: boolean }
  | { id: string; kind: "select"; label: string; options: [string, string][]; init: string }
  | { id: string; kind: "check"; label: string; init: boolean }
  | { id: string; kind: "number"; label: string; init: number; min?: number; max?: number; step?: number };

export type Values = Record<string, string | number | boolean>;

export type Result = {
  /** main output, monospace, with Copy and Download */
  text?: string;
  /** file extension for Download */
  ext?: string;
  /** label/value pairs; values copy on click */
  stats?: [string, string][];
  /** a sortable table */
  table?: { head: string[]; rows: string[][] };
  /** word or line diff */
  diff?: { t: "+" | "-" | "="; s: string }[];
  /** text split into matched / unmatched runs (regex tester) */
  marks?: { s: string; hit: boolean }[];
  note?: string;
  error?: string;
  /** a 0–100 health score shown as a ring (doctor tools) */
  score?: { value: number; label: string };
  /** review findings: what is wrong, why it matters, how to fix it */
  findings?: Finding[];
};

export type Finding = {
  sev: "error" | "warn" | "info" | "ok";
  title: string;
  why: string;
  /** a short fixed snippet */
  fix?: string;
  /** an EduDops lesson slug that explains it */
  lesson?: string;
  /** where in the input, e.g. "line 12" or "container orders" */
  at?: string;
};

export type CatId = "review" | "data" | "encode" | "security" | "text" | "devops" | "time";

export type Tool = {
  id: string;
  name: string;
  cat: CatId;
  blurb: string;
  keywords?: string;
  fields: Field[];
  run(v: Values): Result | Promise<Result>;
  /** run on a button press instead of on every change (network calls, slow crypto) */
  button?: string;
  /** show a "regenerate" button (random output) */
  again?: boolean;
};

export const str = (v: Values, k: string) => String(v[k] ?? "");
export const num = (v: Values, k: string) => Number(v[k] ?? 0);
export const on = (v: Values, k: string) => v[k] === true;
export const fail = (e: unknown): Result => ({ error: e instanceof Error ? e.message : String(e) });

/** score from findings: errors cost 15, warnings 6, tips 2 */
export function scoreOf(f: Finding[]): Result["score"] {
  const v = Math.max(0, 100 - f.reduce((a, x) => a + (x.sev === "error" ? 15 : x.sev === "warn" ? 6 : x.sev === "info" ? 2 : 0), 0));
  return { value: v, label: v >= 90 ? "Production-ready" : v >= 70 ? "Nearly there" : v >= 45 ? "Needs work" : "Risky" };
}
