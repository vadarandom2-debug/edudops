import { fail, on, str, type Tool } from "./types";

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });

export function b64encode(bytes: Uint8Array, url = false, pad = true): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  let s = btoa(bin);
  if (url) s = s.replace(/\+/g, "-").replace(/\//g, "_");
  return pad ? s : s.replace(/=+$/, "");
}
export function b64decode(s: string): Uint8Array {
  const clean = s.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (/[^A-Za-z0-9+/=]/.test(clean)) throw new Error("this is not Base64: it has characters outside A-Z a-z 0-9 + / - _ =");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(padded);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const hexOf = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join(" ");

const RADIX: Record<string, number> = { dec: 10, hex: 16, bin: 2, oct: 8 };
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const ENCODE_TOOLS: Tool[] = [
  {
    id: "base64", name: "Base64 Encode / Decode", cat: "encode", keywords: "decode encode kubernetes secret base64url",
    blurb: "Read a Base64 string as text (like a Kubernetes Secret value) or encode text. Base64URL and padding options included.",
    fields: [
      { id: "in", kind: "text", label: "Input", init: "cG9zdGdyZXM6Ly9vcmRlcnM6aHVudGVyMkBkYi5pbnRlcm5hbDo1NDMyL29yZGVycw==", rows: 6, mono: true },
      { id: "mode", kind: "select", label: "Direction", init: "decode", options: [["decode", "Decode Base64 → text"], ["encode", "Encode text → Base64"]] },
      { id: "url", kind: "check", label: "URL-safe (Base64URL: - and _)", init: false },
      { id: "pad", kind: "check", label: "Keep = padding", init: true },
    ],
    run(v) {
      try {
        if (str(v, "mode") === "encode") {
          const out = b64encode(enc.encode(str(v, "in")), on(v, "url"), on(v, "pad"));
          return { text: out, stats: [["Length", `${out.length} chars`]] };
        }
        const bytes = b64decode(str(v, "in"));
        try { return { text: dec.decode(bytes), stats: [["Bytes", String(bytes.length)]] }; } catch {
          return { text: hexOf(bytes), note: "The decoded bytes are not UTF-8 text (it may be an image, a key or compressed data), so they are shown as hex.", stats: [["Bytes", String(bytes.length)]] };
        }
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "url-encoder", name: "URL Encoder / Decoder", cat: "encode", keywords: "percent encode %20 query escape",
    blurb: "Read a link full of %20 and %3D, or make text with spaces and symbols safe to put in a URL.",
    fields: [
      { id: "in", kind: "text", label: "Input", init: "https://grafana.example.com/explore?left=%7B%22queries%22%3A%5B%7B%22expr%22%3A%22%7Bapp%3D%5C%22orders%5C%22%7D%22%7D%5D%7D", rows: 5, mono: true },
      { id: "mode", kind: "select", label: "Direction", init: "decode", options: [["decode", "Decode"], ["encode", "Encode a value (encodeURIComponent)"], ["uri", "Encode a whole URL (encodeURI)"]] },
    ],
    run(v) {
      try {
        const s = str(v, "in"), m = str(v, "mode");
        return { text: m === "decode" ? decodeURIComponent(s.replace(/\+/g, " ")) : m === "uri" ? encodeURI(s) : encodeURIComponent(s) };
      } catch { return { error: "That text has a % that is not followed by two hex digits, so it can't be decoded." }; }
    },
  },
  {
    id: "url-parser", name: "URL Parser", cat: "encode", keywords: "query string parameters split",
    blurb: "Paste a long link and see every part on its own line, with each query parameter decoded in a table.",
    fields: [{ id: "in", kind: "text", label: "URL", rows: 3, mono: true, init: "https://user@api.rocketpizza.dev:8443/v2/orders/84512?status=failed&since=2026-12-01T00%3A00%3A00Z&tag=checkout&tag=eu#retry" }],
    run(v) {
      try {
        const u = new URL(str(v, "in").trim());
        const stats: [string, string][] = [["Protocol", u.protocol], ["Host", u.hostname], ["Port", u.port || `(default ${u.protocol === "https:" ? 443 : u.protocol === "http:" ? 80 : "—"})`], ["Path", decodeURIComponent(u.pathname)], ["Fragment", u.hash || "—"]];
        if (u.username) stats.splice(1, 0, ["User", u.username]);
        const rows = [...u.searchParams.entries()].map(([k, x]) => [k, x]);
        return { stats, table: rows.length ? { head: ["Parameter", "Value (decoded)"], rows } : undefined, note: rows.length ? undefined : "No query parameters." };
      } catch { return { error: "That is not a full URL. Include the scheme, e.g. https://" }; }
    },
  },
  {
    id: "html-entities", name: "HTML Entities", cat: "encode", keywords: "escape unescape xss",
    blurb: "Escape <, >, & and quotes so text shows as text in HTML, or turn &lt;entities&gt; back into characters.",
    fields: [
      { id: "in", kind: "text", label: "Input", init: `<a href="/orders?id=84512&retry=1">Leo's link</a>`, rows: 4, mono: true },
      { id: "mode", kind: "select", label: "Direction", init: "encode", options: [["encode", "Escape"], ["decode", "Unescape"]] },
    ],
    run(v) {
      const s = str(v, "in");
      if (str(v, "mode") === "encode") return { text: s.replace(/[&<>"']/g, (c) => ENTITIES[c]) };
      const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", euro: "€", hellip: "…", mdash: "—", ndash: "–" };
      return { text: s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : named[e.toLowerCase()] ?? m)) };
    },
  },
  {
    id: "text-to-ascii", name: "Text to ASCII Codes", cat: "encode", keywords: "char code hex binary octal unicode",
    blurb: "Type text and see the code of every character, in decimal, hex, binary or octal.",
    fields: [
      { id: "in", kind: "text", label: "Text", init: "Hi Ops!", rows: 3 },
      { id: "base", kind: "select", label: "Show as", init: "dec", options: [["dec", "Decimal"], ["hex", "Hexadecimal"], ["bin", "Binary"], ["oct", "Octal"]] },
    ],
    run(v) {
      const r = RADIX[str(v, "base")];
      const chars = [...str(v, "in")];
      const pad = r === 2 ? 8 : r === 16 ? 2 : 0;
      const codes = chars.map((c) => c.codePointAt(0)!.toString(r).toUpperCase().padStart(pad, "0"));
      return { text: codes.join(" "), table: { head: ["Char", "Dec", "Hex", "Binary"], rows: chars.slice(0, 200).map((c) => { const n = c.codePointAt(0)!; return [c === " " ? "space" : c, String(n), n.toString(16).toUpperCase(), n.toString(2).padStart(8, "0")]; }) } };
    },
  },
  {
    id: "ascii-to-text", name: "ASCII Codes to Text", cat: "encode", keywords: "decode char code hex binary",
    blurb: "Paste numbers, hex pairs or binary groups and read the message they spell. Bad codes are listed with their position.",
    fields: [
      { id: "in", kind: "text", label: "Codes", init: "68 101 118 79 112 115", rows: 3, mono: true },
      { id: "base", kind: "select", label: "Codes are", init: "auto", options: [["auto", "Detect"], ["dec", "Decimal"], ["hex", "Hexadecimal"], ["bin", "Binary"], ["oct", "Octal"]] },
    ],
    run(v) {
      const parts = str(v, "in").trim().split(/[\s,;]+/).filter(Boolean);
      if (!parts.length) return { note: "Paste some codes." };
      let base = str(v, "base");
      if (base === "auto") base = parts.every((p) => /^[01]{7,8}$/.test(p)) ? "bin" : parts.some((p) => /^(0x)?[0-9a-f]*[a-f][0-9a-f]*$/i.test(p) || /^0x/i.test(p)) ? "hex" : "dec";
      const bad: string[] = [];
      const text = parts.map((p, i) => { const n = parseInt(p.replace(/^0x/i, ""), RADIX[base]); if (Number.isNaN(n) || n > 0x10ffff) { bad.push(`#${i + 1} "${p}"`); return "�"; } return String.fromCodePoint(n); }).join("");
      return { text, stats: [["Read as", base]], note: bad.length ? `Could not read: ${bad.join(", ")}` : undefined };
    },
  },
  {
    id: "number-base", name: "Number Base Converter", cat: "encode", keywords: "hex binary octal decimal radix",
    blurb: "Type a number in any base and see it in decimal, hex, binary and octal at once.",
    fields: [
      { id: "in", kind: "text", label: "Number", init: "0x1F90", rows: 1, mono: true },
      { id: "base", kind: "select", label: "Input base", init: "auto", options: [["auto", "Detect (0x, 0b, 0o)"], ["dec", "Decimal"], ["hex", "Hex"], ["bin", "Binary"], ["oct", "Octal"]] },
    ],
    run(v) {
      let s = str(v, "in").trim().replace(/[_\s]/g, "").toLowerCase();
      let b = str(v, "base");
      if (b === "auto") { b = s.startsWith("0x") ? "hex" : s.startsWith("0b") ? "bin" : s.startsWith("0o") ? "oct" : "dec"; }
      s = s.replace(/^0[xbo]/, "");
      const digits = { dec: /^-?\d+$/, hex: /^-?[0-9a-f]+$/, bin: /^-?[01]+$/, oct: /^-?[0-7]+$/ }[b as "dec"];
      if (!digits.test(s)) return { error: `"${s}" is not a valid ${b} number.` };
      const neg = s.startsWith("-");
      const n = [...s.replace("-", "")].reduce((acc, d) => acc * BigInt(RADIX[b]) + BigInt(parseInt(d, 16)), BigInt(0)) * BigInt(neg ? -1 : 1);
      return { stats: [["Decimal", n.toString(10)], ["Hex", "0x" + n.toString(16).toUpperCase()], ["Binary", "0b" + n.toString(2)], ["Octal", "0o" + n.toString(8)]] };
    },
  },
  {
    id: "utm-builder", name: "UTM Link Builder", cat: "encode", keywords: "campaign analytics tracking url",
    blurb: "Fill in where the traffic comes from and which campaign it is, and get a tagged link analytics tools can sort.",
    fields: [
      { id: "url", kind: "text", label: "Page URL", init: "https://edudops.dev/labs", rows: 1, mono: true },
      { id: "src", kind: "text", label: "Source (utm_source)", init: "linkedin", rows: 1 },
      { id: "med", kind: "text", label: "Medium (utm_medium)", init: "social", rows: 1 },
      { id: "cmp", kind: "text", label: "Campaign (utm_campaign)", init: "observability-launch", rows: 1 },
      { id: "con", kind: "text", label: "Content (optional)", init: "", rows: 1 },
    ],
    run(v) {
      try {
        const u = new URL(str(v, "url").trim());
        for (const [k, id] of [["utm_source", "src"], ["utm_medium", "med"], ["utm_campaign", "cmp"], ["utm_content", "con"]]) {
          const x = str(v, id).trim().toLowerCase().replace(/\s+/g, "-");
          if (x) u.searchParams.set(k, x); else u.searchParams.delete(k);
        }
        return { text: u.toString() };
      } catch { return { error: "Enter a full page URL including https://" }; }
    },
  },
];
