// A small YAML reader/writer: enough for Kubernetes manifests, Compose files, CI configs and Helm values.
// Supports block mappings and sequences, flow [..] / {..}, quoted and plain scalars, | and > block scalars,
// comments, --- documents, anchors (&a), aliases (*a) and merge keys (<<). Not supported: complex keys, tags.

type Line = { n: number; indent: number; text: string };
type J = unknown;

class YamlError extends Error {
  constructor(msg: string, line: number) { super(`line ${line}: ${msg}`); }
}

/** cut a trailing comment that is outside quotes */
function stripComment(s: string): string {
  let q: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q && !(q === '"' && s[i - 1] === "\\")) q = null; continue; }
    if (c === '"' || c === "'") { if (i === 0 || /[\s:[{,-]/.test(s[i - 1])) q = c; continue; }
    if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd();
  }
  return s.trimEnd();
}

export function scalar(raw: string, n = 0): J {
  const s = raw.trim();
  if (s === "" || s === "~" || s === "null" || s === "Null" || s === "NULL") return null;
  if (s.startsWith('"')) {
    if (!s.endsWith('"') || s.length < 2) throw new YamlError("unclosed double quote", n);
    try { return JSON.parse(s.replace(/\\'/g, "'").replace(/\t/g, "\\t")); } catch { throw new YamlError(`bad escape in ${s}`, n); }
  }
  if (s.startsWith("'")) {
    if (!s.endsWith("'") || s.length < 2) throw new YamlError("unclosed single quote", n);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (/^(true|True|TRUE)$/.test(s)) return true;
  if (/^(false|False|FALSE)$/.test(s)) return false;
  if (/^[-+]?(0|[1-9][0-9_]*)$/.test(s)) return Number(s.replace(/_/g, ""));
  if (/^0x[0-9a-fA-F]+$/.test(s)) return parseInt(s, 16);
  if (/^0o[0-7]+$/.test(s)) return parseInt(s.slice(2), 8);
  if (/^[-+]?(\.[0-9]+|[0-9][0-9_]*(\.[0-9]*)?)([eE][-+]?[0-9]+)?$/.test(s)) return Number(s.replace(/_/g, ""));
  if (/^[-+]?\.(inf|Inf|INF)$/.test(s)) return s.startsWith("-") ? -Infinity : Infinity;
  if (/^\.(nan|NaN|NAN)$/.test(s)) return NaN;
  return s;
}

/** parse a flow collection like [a, {b: 1}, "c, d"] */
function flow(src: string, n: number): J {
  let i = 0;
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  const value = (): J => {
    ws();
    if (src[i] === "[") {
      i++; const out: J[] = [];
      for (;;) { ws(); if (src[i] === "]") { i++; return out; } out.push(value()); ws(); if (src[i] === ",") i++; else if (src[i] !== "]") throw new YamlError("expected , or ] in flow sequence", n); }
    }
    if (src[i] === "{") {
      i++; const out: Record<string, J> = {};
      for (;;) {
        ws(); if (src[i] === "}") { i++; return out; }
        const k = String(atom(":"));
        ws(); if (src[i] !== ":") throw new YamlError("expected : in flow mapping", n);
        i++; out[k] = value(); ws();
        if (src[i] === ",") i++; else if (src[i] !== "}") throw new YamlError("expected , or } in flow mapping", n);
      }
    }
    return atom(",]}");
  };
  const atom = (stops: string): J => {
    ws();
    const q = src[i];
    if (q === '"' || q === "'") {
      let j = i + 1;
      while (j < src.length && !(src[j] === q && (q === "'" || src[j - 1] !== "\\"))) j++;
      const tok = src.slice(i, j + 1); i = j + 1; return scalar(tok, n);
    }
    let j = i;
    while (j < src.length && !stops.includes(src[j]) && !(stops === ":" && src[j] === ":")) j++;
    const tok = src.slice(i, j); i = j; return scalar(tok, n);
  };
  const v = value(); ws();
  if (i < src.length) throw new YamlError("unexpected text after flow collection", n);
  return v;
}

export function parseYaml(text: string): J {
  const docs: Line[][] = [[]];
  text.replace(/\r\n?/g, "\n").split("\n").forEach((rawLine, idx) => {
    if (/^(---|\.\.\.)(\s|$)/.test(rawLine)) { if (docs[docs.length - 1].length) docs.push([]); const rest = rawLine.slice(3).trim(); if (rest && !rest.startsWith("#")) docs[docs.length - 1].push({ n: idx + 1, indent: 0, text: rest }); return; }
    if (/^\t/.test(rawLine)) throw new YamlError("tabs are not allowed for indentation", idx + 1);
    const t = stripComment(rawLine);
    if (!t.trim()) { docs[docs.length - 1].push({ n: idx + 1, indent: -1, text: "" }); return; }
    docs[docs.length - 1].push({ n: idx + 1, indent: t.length - t.trimStart().length, text: t.trim() });
  });
  const out = docs.filter((d) => d.some((l) => l.indent >= 0)).map(parseDoc);
  return out.length <= 1 ? out[0] ?? null : out;
}

function parseDoc(all: Line[]): J {
  const lines = all;
  const anchors: Record<string, J> = {};
  let i = 0;
  const skipBlank = () => { while (i < lines.length && lines[i].indent < 0) i++; };

  const valueOf = (raw: string, n: number, parentIndent: number): J => {
    let s = raw.trim();
    let anchor: string | null = null;
    const am = /^&([^\s]+)\s*/.exec(s);
    if (am) { anchor = am[1]; s = s.slice(am[0].length); }
    let v: J;
    if (s.startsWith("*")) {
      const name = s.slice(1).trim();
      if (!(name in anchors)) throw new YamlError(`unknown alias *${name}`, n);
      v = structuredClone(anchors[name]);
    } else if (/^[|>][-+]?\d*$/.test(s)) v = blockScalar(s, parentIndent);
    else if (s === "") { skipBlank(); v = i < lines.length && (lines[i].indent > parentIndent || (lines[i].indent === parentIndent && /^-(\s|$)/.test(lines[i].text))) ? block(lines[i].indent) : null; }
    else if (s.startsWith("[") || s.startsWith("{")) v = flow(s, n);
    else v = scalar(s, n);
    if (anchor) anchors[anchor] = v;
    return v;
  };

  const blockScalar = (head: string, parentIndent: number): string => {
    const folded = head[0] === ">";
    const chomp = head.includes("-") ? "strip" : head.includes("+") ? "keep" : "clip";
    const body: Line[] = [];
    while (i < lines.length && (lines[i].indent < 0 || lines[i].indent > parentIndent)) body.push(lines[i++]);
    while (body.length && body[body.length - 1].indent < 0 && chomp !== "keep") body.pop();
    const base = Math.min(...body.filter((l) => l.indent >= 0).map((l) => l.indent));
    const rows = body.map((l) => (l.indent < 0 ? "" : " ".repeat(l.indent - base) + l.text));
    let s = folded ? rows.reduce((acc, r, k) => (k === 0 ? r : acc + (r === "" || rows[k - 1] === "" || r.startsWith(" ") ? "\n" : " ") + r), "") : rows.join("\n");
    if (chomp !== "strip") s += "\n";
    return s;
  };

  const block = (indent: number): J => {
    skipBlank();
    const first = lines[i];
    if (/^-(\s|$)/.test(first.text)) {
      const arr: J[] = [];
      while (i < lines.length) {
        skipBlank();
        const l = lines[i];
        if (!l || l.indent < indent) break;
        if (l.indent > indent) throw new YamlError("bad indentation in list", l.n);
        if (!/^-(\s|$)/.test(l.text)) break;
        const rest = l.text.slice(1).trimStart();
        const restIndent = indent + (l.text.length - rest.length);
        if (rest === "") { i++; arr.push(valueOf("", l.n, indent)); continue; }
        if (/^[^\s"'[{&*!|>][^:]*:(\s|$)/.test(rest) || /^["'][^"']*["']\s*:(\s|$)/.test(rest)) {
          lines[i] = { n: l.n, indent: restIndent, text: rest };
          arr.push(block(restIndent));
        } else { i++; arr.push(valueOf(rest, l.n, indent)); }
      }
      return arr;
    }
    const km = keyOf(first.text);
    if (!km) {
      i++;
      if (first.text.startsWith("[") || first.text.startsWith("{")) return flow(first.text, first.n);
      return scalar(first.text, first.n);
    }
    const obj: Record<string, J> = {};
    while (i < lines.length) {
      skipBlank();
      const l = lines[i];
      if (!l || l.indent < indent) break;
      if (l.indent > indent) throw new YamlError("bad indentation: this line is indented more than the key above it", l.n);
      const m = keyOf(l.text);
      if (!m) throw new YamlError(`expected "key: value", found "${l.text.slice(0, 30)}"`, l.n);
      i++;
      const v = valueOf(m.rest, l.n, indent);
      if (m.key === "<<") {
        for (const src of Array.isArray(v) ? v : [v]) if (src && typeof src === "object") for (const [k, x] of Object.entries(src)) if (!(k in obj)) obj[k] = x;
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(obj, m.key)) throw new YamlError(`duplicate key "${m.key}"`, l.n);
      obj[m.key] = v;
    }
    return obj;
  };

  skipBlank();
  if (i >= lines.length) return null;
  const v = block(lines[i].indent);
  skipBlank();
  if (i < lines.length) throw new YamlError(`unexpected "${lines[i].text.slice(0, 30)}" (check the indentation)`, lines[i].n);
  return v;
}

function keyOf(t: string): { key: string; rest: string } | null {
  const q = /^(["'])((?:\\.|(?!\1).)*)\1\s*:(\s+|$)(.*)$/.exec(t);
  if (q) return { key: q[1] === '"' ? JSON.parse(`"${q[2]}"`) : q[2], rest: q[4] };
  const m = /^([^\s"'[{#&*!|>%@`-][^:]*?|-[^\s][^:]*?)\s*:(\s+|$)(.*)$/.exec(t);
  return m ? { key: m[1], rest: m[3] } : null;
}

// ── writer ───────────────────────────────────────────────
const plainOk = (s: string) =>
  s !== "" && !/^[\s-?:,[\]{}#&*!|>'"%@`]/.test(s) && !/[\s]$/.test(s) && !/: |\s#/.test(s) && !s.includes("\n") &&
  !/^(true|false|null|yes|no|on|off|~)$/i.test(s) && Number.isNaN(Number(s)) &&
  !/^[\d.]+(:[\d.]+)+(\/\w+)?$/.test(s); // "8080:80" reads as a base-60 number in YAML 1.1 (old Compose)

function str(s: string, pad: string): string {
  if (plainOk(s)) return s;
  if (s.includes("\n") && !/^\s/.test(s)) {
    const body = s.endsWith("\n") ? s.slice(0, -1) : s;
    return `|${s.endsWith("\n") ? "" : "-"}\n` + body.split("\n").map((l) => (l ? (pad || "  ") + l : "")).join("\n");
  }
  return JSON.stringify(s);
}

export function toYaml(v: J, indent = 2, level = 0): string {
  const pad = " ".repeat(indent * level);
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean" || typeof v === "number") return Number.isFinite(v as number) || typeof v === "boolean" ? String(v) : String(v) === "NaN" ? ".nan" : (v as number) > 0 ? ".inf" : "-.inf";
  if (typeof v === "string") return str(v, pad);
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    return v.map((x) => {
      if (x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length) {
        const inner = toYaml(x, indent, level + 1);
        return `${pad}- ${inner.slice(pad.length + indent)}`;
      }
      const inner = toYaml(x, indent, level + 1);
      return `${pad}- ${x && typeof x === "object" && (x as J[]).length ? "\n" + inner : inner}`;
    }).join("\n");
  }
  const ents = Object.entries(v as Record<string, J>);
  if (!ents.length) return "{}";
  return ents.map(([k, x]) => {
    const key = plainOk(k) || /^\d+$/.test(k) || /^(on|off|yes|no)$/.test(k) ? k : JSON.stringify(k); // GitHub's on: key
    if (x && typeof x === "object" && (Array.isArray(x) ? x.length : Object.keys(x).length)) {
      return `${pad}${key}:\n${toYaml(x, indent, Array.isArray(x) ? level : level + 1)}`;
    }
    return `${pad}${key}: ${toYaml(x, indent, level + 1)}`;
  }).join("\n");
}
