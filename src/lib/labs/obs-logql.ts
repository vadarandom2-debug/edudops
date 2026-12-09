// A tiny LogQL engine over Rocket Pizza's simulated logs, so lab queries return real answers.
// Supports: {selectors}, |= != |~ !~, | json, | logfmt, | field op value (and ...), | line_format,
// rate / count_over_time / quantile_over_time (with | unwrap), sum|avg|max|min|count [by (...)], and a / b.

/** seconds after 19:30:00 */
export type Clock = { now: number; rollbackAt: number | null; orderIdLabel: boolean };
export type Entry = { ts: number; labels: Record<string, string>; line: string; fields: Record<string, string | number> };

export const DEPLOY_AT = 60; // orders v2.8.0 went out at 19:31:00
export const BAD = "2.8.0", GOOD = "2.7.4";
const APPS: [string, number][] = [["web", 6], ["orders", 5], ["payments", 3]];

export const hhmmss = (sec: number) => {
  const t = 19 * 3600 + 30 * 60 + Math.floor(sec);
  return [Math.floor(t / 3600) % 24, Math.floor(t / 60) % 60, t % 60].map((n) => String(n).padStart(2, "0")).join(":");
};

function entry(c: Clock, app: string, rate: number, n: number): Entry {
  const ts = n / rate;
  let f: Record<string, string | number>;
  if (app === "orders") {
    const ver = ts >= DEPLOY_AT && (c.rollbackAt === null || ts < c.rollbackAt) ? BAD : GOOD;
    const bad = ver === BAD ? n % 7 === 0 : n % 500 === 0;
    const order = 84500 + n;
    f = bad
      ? { level: "error", order, status: 500, duration_ms: 3000, version: ver, msg: "payments timeout after 3000ms" }
      : { level: "info", order, status: 200, duration_ms: 40 + ((n * 37) % 260), version: ver, msg: "order paid" };
  } else if (app === "web") {
    f = n % 250 === 0
      ? { level: "error", status: 502, duration_ms: 3010, path: "/checkout", msg: "upstream orders timed out" }
      : { level: "info", status: 200, duration_ms: 20 + ((n * 13) % 90), path: n % 3 ? "/menu" : "/checkout", msg: "ok" };
  } else {
    f = { level: "info", status: 200, duration_ms: 60 + ((n * 7) % 40), msg: "charge ok" };
  }
  const labels: Record<string, string> = { app, env: "prod", level: String(f.level) };
  if (c.orderIdLabel && app === "orders") labels.order_id = String(f.order);
  return { ts, labels, line: JSON.stringify(f), fields: f };
}

/** every log line between two times, oldest first */
export function logs(c: Clock, from: number, to: number): Entry[] {
  const out: Entry[] = [];
  for (const [app, rate] of APPS) {
    for (let n = Math.max(0, Math.ceil(from * rate)); n / rate <= to; n++) out.push(entry(c, app, rate, n));
  }
  return out.sort((a, b) => a.ts - b.ts);
}

// ── parsing ───────────────────────────────────────────────
type Matcher = { k: string; op: string; v: string };
type Stage =
  | { kind: "line"; op: string; v: string }
  | { kind: "parse" }
  | { kind: "field"; k: string; op: string; v: string }
  | { kind: "format"; tpl: string }
  | { kind: "unwrap"; k: string };
export type LogQuery = { matchers: Matcher[]; stages: Stage[]; range: number | null; parsed: boolean };

const OPS = "(>=|<=|==|!=|=~|!~|=|>|<)";
export function parseLog(q: string): LogQuery | string {
  const m = /^\s*\{([^}]*)\}/.exec(q);
  if (!m) return "parse error: a LogQL query starts with a stream selector, like {app=\"orders\"}";
  const matchers: Matcher[] = [];
  for (const part of m[1].split(",").map((p) => p.trim()).filter(Boolean)) {
    const mm = /^(\w+)\s*(=~|!~|!=|=)\s*"([^"]*)"$/.exec(part);
    if (!mm) return `parse error: bad matcher '${part}' (use label="value")`;
    matchers.push({ k: mm[1], op: mm[2], v: mm[3] });
  }
  if (!matchers.length) return "parse error: queries must contain at least one label matcher";
  if (matchers.every((x) => x.op !== "=" && x.op !== "=~")) return "parse error: queries require at least one equality matcher, like app=\"orders\"";
  let rest = q.slice(m[0].length);
  const stages: Stage[] = [];
  let range: number | null = null, parsed = false;
  const rules: [RegExp, (r: RegExpExecArray) => void][] = [
    [/^\s*(\|=|!=|\|~|!~)\s*"([^"]*)"/, (r) => stages.push({ kind: "line", op: r[1], v: r[2] })],
    [/^\s*\|\s*(json|logfmt)\b/, () => { stages.push({ kind: "parse" }); parsed = true; }],
    [/^\s*\|\s*line_format\s*"((?:[^"\\]|\\.)*)"/, (r) => stages.push({ kind: "format", tpl: r[1] })],
    [/^\s*\|\s*unwrap\s+(\w+)/, (r) => stages.push({ kind: "unwrap", k: r[1] })],
    [new RegExp(`^\\s*(?:\\||and|,)\\s*(\\w+)\\s*${OPS}\\s*(?:"([^"]*)"|([\\w.]+))`), (r) => stages.push({ kind: "field", k: r[1], op: r[2], v: r[3] ?? r[4] })],
    [/^\s*\[(\d+)([smh])\]/, (r) => { range = Number(r[1]) * ({ s: 1, m: 60, h: 3600 } as Record<string, number>)[r[2]]; }],
  ];
  while (rest.trim()) {
    const hit = rules.find(([re]) => re.test(rest));
    if (!hit) return `parse error near '${rest.trim().slice(0, 24)}'`;
    const r = hit[0].exec(rest)!;
    hit[1](r);
    rest = rest.slice(r[0].length);
  }
  return { matchers, stages, range, parsed };
}

const cmp = (a: string | number | undefined, op: string, v: string) => {
  if (a === undefined) return op === "!=" || op === "!~";
  const an = Number(a), vn = Number(v);
  const num = !Number.isNaN(an) && !Number.isNaN(vn) && v !== "";
  switch (op) {
    case "=": case "==": return num ? an === vn : String(a) === v;
    case "!=": return num ? an !== vn : String(a) !== v;
    case "=~": return new RegExp(`^(?:${v})$`).test(String(a));
    case "!~": return !new RegExp(`^(?:${v})$`).test(String(a));
    case ">": return an > vn;
    case "<": return an < vn;
    case ">=": return an >= vn;
    default: return an <= vn;
  }
};

export type Row = { e: Entry; line: string; labels: Record<string, string>; value?: number };
/** run a log query's selector + pipeline over entries */
export function apply(q: LogQuery, es: Entry[]): Row[] {
  const out: Row[] = [];
  for (const e of es) {
    if (!q.matchers.every((m) => cmp(e.labels[m.k], m.op, m.v))) continue;
    let line = e.line, ok = true, value: number | undefined;
    let vals: Record<string, string | number> = { ...e.labels };
    for (const st of q.stages) {
      if (st.kind === "line") {
        const has = st.op === "|=" || st.op === "!=" ? line.includes(st.v) : new RegExp(st.v).test(line);
        if ((st.op === "|=" || st.op === "|~") !== has) { ok = false; break; }
      } else if (st.kind === "parse") vals = { ...e.fields, ...e.labels };
      else if (st.kind === "field") { if (!cmp(vals[st.k], st.op, st.v)) { ok = false; break; } }
      else if (st.kind === "format") line = st.tpl.replace(/\\"/g, '"').replace(/\{\{\s*\.(\w+)\s*\}\}/g, (_, k) => String(vals[k] ?? ""));
      else { value = Number(vals[st.k]); if (Number.isNaN(value)) { ok = false; break; } }
    }
    if (ok) out.push({ e, line, labels: e.labels, value });
  }
  return out;
}

export const labelStr = (l: Record<string, string>) => `{${Object.entries(l).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}="${v}"`).join(", ")}}`;

// ── metric queries ────────────────────────────────────────
export type Vector = { labels: Record<string, string>; value: number }[];

function splitTop(q: string, sep: string): [string, string] | null {
  let depth = 0, quote = false;
  for (let i = 0; i < q.length; i++) {
    const ch = q[i];
    if (ch === '"') quote = !quote;
    if (quote) continue;
    if ("({[".includes(ch)) depth++;
    if (")}]".includes(ch)) depth--;
    if (depth === 0 && ch === sep) return [q.slice(0, i), q.slice(i + 1)];
  }
  return null;
}

const group = (v: Vector, by: string[] | null, fn: string): Vector => {
  const g = new Map<string, { labels: Record<string, string>; vals: number[] }>();
  for (const s of v) {
    const labels = by ? Object.fromEntries(by.filter((k) => s.labels[k] !== undefined).map((k) => [k, s.labels[k]])) : {};
    const key = labelStr(labels);
    if (!g.has(key)) g.set(key, { labels, vals: [] });
    g.get(key)!.vals.push(s.value);
  }
  const agg = (xs: number[]) => fn === "sum" ? xs.reduce((a, b) => a + b, 0) : fn === "avg" ? xs.reduce((a, b) => a + b, 0) / xs.length : fn === "max" ? Math.max(...xs) : fn === "min" ? Math.min(...xs) : xs.length;
  return [...g.values()].map((x) => ({ labels: x.labels, value: agg(x.vals) }));
};

export function evalMetric(c: Clock, raw: string): Vector | string {
  const q = raw.trim();
  const div = splitTop(q, "/");
  if (div) {
    const a = evalMetric(c, div[0]), b = evalMetric(c, div[1]);
    if (typeof a === "string") return a;
    if (typeof b === "string") return b;
    return a.flatMap((x) => {
      const y = b.find((z) => labelStr(z.labels) === labelStr(x.labels));
      return y && y.value ? [{ labels: x.labels, value: x.value / y.value }] : [];
    });
  }
  let by: string[] | null = null;
  let body = q;
  const suffix = /\)\s*by\s*\(([^)]*)\)\s*$/.exec(body);
  const agg = /^(sum|avg|max|min|count)\s*(?:by\s*\(([^)]*)\)\s*)?\(/.exec(body);
  if (agg) {
    if (agg[2] !== undefined) by = agg[2].split(",").map((s) => s.trim()).filter(Boolean);
    else if (suffix) { by = suffix[1].split(",").map((s) => s.trim()).filter(Boolean); body = body.slice(0, suffix.index + 1); }
    const inner = body.slice(agg[0].length, body.lastIndexOf(")"));
    const v = evalMetric(c, inner);
    return typeof v === "string" ? v : group(v, by, agg[1]);
  }
  const qm = /^quantile_over_time\s*\(\s*([\d.]+)\s*,([\s\S]*)\)\s*(?:by\s*\(([^)]*)\))?$/.exec(body);
  const rm = /^(rate|count_over_time)\s*\(([\s\S]*)\)$/.exec(body);
  if (!qm && !rm) return "parse error: try rate({...}[5m]), count_over_time({...}[1m]) or sum by (app) (...)";
  const lq = parseLog(qm ? qm[2] : rm![2]);
  if (typeof lq === "string") return lq;
  if (!lq.range) return "parse error: range functions need a range, like [5m]";
  const rows = apply(lq, logs(c, c.now - lq.range, c.now));
  if (qm) {
    const unwrap = lq.stages.some((s) => s.kind === "unwrap");
    if (!unwrap) return "parse error: quantile_over_time needs | unwrap <field>";
    const keys = qm[3] ? qm[3].split(",").map((s) => s.trim()) : null;
    const g = new Map<string, { labels: Record<string, string>; vals: number[] }>();
    for (const r of rows) {
      const labels = keys ? Object.fromEntries(keys.map((k) => [k, r.labels[k] ?? ""])) : r.labels;
      const k = labelStr(labels);
      if (!g.has(k)) g.set(k, { labels, vals: [] });
      g.get(k)!.vals.push(r.value!);
    }
    const p = Number(qm[1]);
    return [...g.values()].map((x) => { const s = x.vals.sort((a, b) => a - b); return { labels: x.labels, value: s[Math.min(s.length - 1, Math.floor(p * s.length))] }; });
  }
  const per = new Map<string, { labels: Record<string, string>; n: number }>();
  for (const r of rows) {
    const k = labelStr(r.labels);
    if (!per.has(k)) per.set(k, { labels: r.labels, n: 0 });
    per.get(k)!.n++;
  }
  return [...per.values()].map((x) => ({ labels: x.labels, value: rm![1] === "rate" ? x.n / lq.range! : x.n }));
}

/** a metric query, or a plain log query? */
export const isMetric = (q: string) => /^\s*(sum|avg|max|min|count|rate|count_over_time|quantile_over_time)\b/.test(q);
