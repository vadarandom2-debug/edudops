// Parsers and writers shared by the data tools: JSON errors with line/column, CSV, and a small XML reader.

export function parseJson(s: string): unknown {
  try { return JSON.parse(s); } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const m = /position (\d+)/.exec(msg);
    if (m && !/line \d+/.test(msg)) {
      const pos = Number(m[1]);
      const before = s.slice(0, pos).split("\n");
      throw new Error(`${msg.replace(/\s*\(.*\)$/, "")} (line ${before.length}, column ${before[before.length - 1].length + 1})`);
    }
    throw new Error(msg);
  }
}

export function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]));
  return v;
}

// ── CSV ──────────────────────────────────────────────────
export function detectDelim(text: string): string {
  const first = text.split("\n", 1)[0] ?? "";
  const counts = [",", ";", "\t", "|"].map((d) => [d, first.split(d).length - 1] as const);
  return counts.sort((a, b) => b[1] - a[1])[0][1] > 0 ? counts[0][0] : ",";
}

export function parseCsv(text: string, delim = detectDelim(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  const s = text.replace(/\r\n?/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (q) throw new Error("a quoted cell is never closed");
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export const csvCell = (v: unknown, delim = ",") => {
  const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.includes(delim) || /["\n\r]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function flatten(o: unknown, prefix = "", out: Record<string, unknown> = {}): Record<string, unknown> {
  if (o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length) {
    for (const [k, v] of Object.entries(o)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  } else out[prefix || "value"] = o;
  return out;
}

export function typed(s: string): unknown {
  if (s === "") return "";
  if (/^(true|false)$/i.test(s)) return s.toLowerCase() === "true";
  if (/^null$/i.test(s)) return null;
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/.test(s) && s.length < 16) return Number(s);
  return s;
}

// ── XML ──────────────────────────────────────────────────
export type XNode = { name: string; attrs: [string, string][]; kids: (XNode | string)[]; line: number };
export type XDoc = { decl: string | null; root: XNode; comments: string[] };

const ENT: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
export const unent = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
  e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e] ?? m);
export const ent = (s: string, attr = false) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(attr ? /"/g : /$^/, "&quot;");

export function parseXml(src: string): XDoc {
  let i = 0, line = 1;
  const adv = (n: number) => { for (let k = 0; k < n; k++) if (src[i + k] === "\n") line++; i += n; };
  const err = (m: string) => { throw new Error(`line ${line}: ${m}`); };
  let decl: string | null = null;
  const comments: string[] = [];
  const stack: XNode[] = [];
  let root: XNode | null = null;
  while (i < src.length) {
    if (src.startsWith("<?", i)) {
      const end = src.indexOf("?>", i); if (end < 0) err("unclosed <?");
      if (!root && !stack.length) decl = src.slice(i, end + 2);
      adv(end + 2 - i); continue;
    }
    if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i); if (end < 0) err("unclosed comment");
      if (stack.length) stack[stack.length - 1].kids.push(`<!--${src.slice(i + 4, end)}-->`); else comments.push(src.slice(i, end + 3));
      adv(end + 3 - i); continue;
    }
    if (src.startsWith("<![CDATA[", i)) {
      const end = src.indexOf("]]>", i); if (end < 0) err("unclosed CDATA");
      if (!stack.length) err("text outside the root element");
      stack[stack.length - 1].kids.push(src.slice(i + 9, end)); adv(end + 3 - i); continue;
    }
    if (src.startsWith("<!", i)) { const end = src.indexOf(">", i); adv(end + 1 - i); continue; }
    if (src.startsWith("</", i)) {
      const m = /^<\/([\w:.-]+)\s*>/.exec(src.slice(i)); if (!m) err("bad closing tag");
      const open = stack.pop();
      if (!open) err(`</${m![1]}> has no opening tag`);
      if (open!.name !== m![1]) err(`expected </${open!.name}> (opened on line ${open!.line}) but found </${m![1]}>`);
      adv(m![0].length); continue;
    }
    if (src[i] === "<") {
      const m = /^<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/.exec(src.slice(i));
      if (!m) err(`bad tag near "${src.slice(i, i + 25)}"`);
      const attrs: [string, string][] = [];
      for (const a of m![2].matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) attrs.push([a[1], unent(a[3] ?? a[4] ?? "")]);
      const node: XNode = { name: m![1], attrs, kids: [], line };
      if (stack.length) stack[stack.length - 1].kids.push(node);
      else if (root) err("a document can only have one root element"); else root = node;
      if (!m![3]) stack.push(node);
      adv(m![0].length); continue;
    }
    const next = src.indexOf("<", i);
    const text = src.slice(i, next < 0 ? src.length : next);
    if (text.trim()) { if (!stack.length) err("text outside the root element"); stack[stack.length - 1].kids.push(unent(text)); }
    adv(text.length);
  }
  if (stack.length) err(`<${stack[stack.length - 1].name}> (line ${stack[stack.length - 1].line}) is never closed`);
  if (!root) throw new Error("no root element found");
  return { decl, root, comments };
}

export function writeXml(doc: XDoc, indent: string): string {
  const out: string[] = [];
  if (doc.decl) out.push(doc.decl);
  out.push(...doc.comments);
  const walk = (n: XNode, pad: string) => {
    const open = `<${n.name}${n.attrs.map(([k, v]) => ` ${k}="${ent(v, true)}"`).join("")}`;
    if (!n.kids.length) { out.push(`${pad}${open}/>`); return; }
    if (n.kids.length === 1 && typeof n.kids[0] === "string" && !n.kids[0].startsWith("<!--")) { out.push(`${pad}${open}>${ent(n.kids[0].trim())}</${n.name}>`); return; }
    out.push(`${pad}${open}>`);
    for (const k of n.kids) { if (typeof k === "string") out.push(pad + indent + (k.startsWith("<!--") ? k : ent(k.trim()))); else walk(k, pad + indent); }
    out.push(`${pad}</${n.name}>`);
  };
  walk(doc.root, "");
  return out.join("\n");
}

export function xmlToJson(n: XNode): unknown {
  const o: Record<string, unknown> = {};
  for (const [k, v] of n.attrs) o[`@${k}`] = typed(v);
  const text = n.kids.filter((k): k is string => typeof k === "string" && !k.startsWith("<!--")).join("").trim();
  for (const k of n.kids) {
    if (typeof k === "string") continue;
    const v = xmlToJson(k);
    if (k.name in o) { const cur = o[k.name]; o[k.name] = Array.isArray(cur) ? [...cur, v] : [cur, v]; } else o[k.name] = v;
  }
  if (!Object.keys(o).length) return typed(text);
  if (text) o["#text"] = typed(text);
  return o;
}

// ── JSON diff ────────────────────────────────────────────
export function jsonDiff(a: unknown, b: unknown, path = "$", out: string[][] = []): string[][] {
  const show = (v: unknown) => (v === undefined ? "" : JSON.stringify(v));
  const kind = (v: unknown) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
  if (kind(a) !== kind(b) || (typeof a !== "object" || a === null)) {
    if (a === undefined) out.push([path, "added", "", show(b)]);
    else if (b === undefined) out.push([path, "removed", show(a), ""]);
    else if (!Object.is(a, b)) out.push([path, kind(a) !== kind(b) ? "type changed" : "changed", show(a), show(b)]);
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) jsonDiff(a[i], b[i], `${path}[${i}]`, out);
    return out;
  }
  const ao = a as Record<string, unknown>, bo = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(ao), ...Object.keys(bo)])) {
    const p = /^[A-Za-z_$][\w$]*$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`;
    jsonDiff(k in ao ? ao[k] : undefined, k in bo ? bo[k] : undefined, p, out);
  }
  return out;
}
