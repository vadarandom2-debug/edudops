import { num, on, str, type Result, type Tool } from "./types";

/** LCS diff of two token lists; falls back to a plain before/after when the inputs are huge */
export function diffTokens(a: string[], b: string[]): NonNullable<Result["diff"]> {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const A = a.slice(pre, a.length - suf), B = b.slice(pre, b.length - suf);
  const out: NonNullable<Result["diff"]> = a.slice(0, pre).map((s) => ({ t: "=" as const, s }));
  if (A.length * B.length > 4_000_000) {
    out.push(...A.map((s) => ({ t: "-" as const, s })), ...B.map((s) => ({ t: "+" as const, s })));
  } else {
    const W = B.length + 1;
    const dp = new Uint32Array((A.length + 1) * W);
    for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--)
      dp[i * W + j] = A[i] === B[j] ? dp[(i + 1) * W + j + 1] + 1 : Math.max(dp[(i + 1) * W + j], dp[i * W + j + 1]);
    let i = 0, j = 0;
    while (i < A.length && j < B.length) {
      if (A[i] === B[j]) { out.push({ t: "=", s: A[i] }); i++; j++; }
      else if (dp[(i + 1) * W + j] >= dp[i * W + j + 1]) out.push({ t: "-", s: A[i++] });
      else out.push({ t: "+", s: B[j++] });
    }
    while (i < A.length) out.push({ t: "-", s: A[i++] });
    while (j < B.length) out.push({ t: "+", s: B[j++] });
  }
  out.push(...a.slice(a.length - suf).map((s) => ({ t: "=" as const, s })));
  // merge neighbours of the same kind so the view reads in runs
  return out.reduce<NonNullable<Result["diff"]>>((acc, d) => { const last = acc[acc.length - 1]; if (last && last.t === d.t) last.s += d.s; else acc.push({ ...d }); return acc; }, []);
}

const words = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) ?? [];
const splitWords = (s: string) => words(s).flatMap((w) => w.replace(/([a-z\d])([A-Z])/g, "$1 $2").split(/[\s_-]+/)).filter(Boolean);
export const slugify = (s: string, sep = "-") => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, sep).replace(new RegExp(`^\\${sep}+|\\${sep}+$`, "g"), "");
const SMALL = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "nor", "of", "on", "or", "per", "the", "to", "vs", "via", "with"]);
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

const LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum".split(" ");
const lw = () => LOREM[Math.floor(Math.random() * LOREM.length)];
const sentence = () => { const n = 6 + Math.floor(Math.random() * 10); const s = Array.from({ length: n }, lw).join(" "); return cap(s) + "."; };
const para = () => Array.from({ length: 3 + Math.floor(Math.random() * 4) }, sentence).join(" ");

const SAMPLE = `Maya opened the orders dashboard at 21:07. The error rate had jumped to 14% right after the 2.8.0 deploy.
She filtered the Loki logs for level=error and saw the same message again and again: payment timeout after 3000 ms.
Leo rolled back to 2.7.4, and the error rate fell back under 0.2% within two minutes.`;

export const TEXT_TOOLS: Tool[] = [
  {
    id: "word-counter", name: "Word Counter", cat: "text", keywords: "characters count reading time sentences",
    blurb: "Paste a post, a README or an incident summary to count words, characters, sentences, lines and reading time.",
    fields: [{ id: "in", kind: "text", label: "Text", init: SAMPLE, rows: 9 }],
    run(v) {
      const s = str(v, "in");
      const w = words(s).length;
      const freq = new Map<string, number>();
      for (const x of words(s.toLowerCase())) if (x.length > 3) freq.set(x, (freq.get(x) ?? 0) + 1);
      const top = [...freq].sort((a, b) => b[1] - a[1]).slice(0, 6).filter(([, n]) => n > 1);
      return {
        stats: [["Words", w.toLocaleString("en")], ["Characters", s.length.toLocaleString("en")], ["Without spaces", s.replace(/\s/g, "").length.toLocaleString("en")], ["Sentences", String((s.match(/[^.!?\n]+[.!?]+/g) ?? []).length)], ["Lines", String(s ? s.split("\n").length : 0)], ["Paragraphs", String(s.split(/\n\s*\n/).filter((p) => p.trim()).length)], ["Reading time", `${Math.max(1, Math.round(w / 230))} min`]],
        table: top.length ? { head: ["Most used word", "Times"], rows: top.map(([k, n]) => [k, String(n)]) } : undefined,
      };
    },
  },
  {
    id: "case-converter", name: "Case Converter", cat: "text", keywords: "camelCase snake_case kebab-case uppercase title CONSTANT env var",
    blurb: "See your text in every case at once: camelCase, snake_case, kebab-case, CONSTANT_CASE, Title Case and more.",
    fields: [{ id: "in", kind: "text", label: "Text", init: "fast checkout feature flag", rows: 3 }],
    run(v) {
      const s = str(v, "in");
      const w = splitWords(s).map((x) => x.toLowerCase());
      const title = s.toLowerCase().replace(/[\p{L}\p{N}][^\s-]*/gu, (x, i: number) => (i > 0 && SMALL.has(x) ? x : cap(x)));
      return { stats: [
        ["UPPER", s.toUpperCase()], ["lower", s.toLowerCase()], ["Title Case", title], ["Sentence case", s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()],
        ["camelCase", w.map((x, i) => (i ? cap(x) : x)).join("")], ["PascalCase", w.map(cap).join("")], ["snake_case", w.join("_")],
        ["CONSTANT_CASE", w.join("_").toUpperCase()], ["kebab-case", w.join("-")], ["dot.case", w.join(".")], ["Train-Case", w.map(cap).join("-")],
      ] };
    },
  },
  {
    id: "compare-text", name: "Compare Text (Diff)", cat: "text", keywords: "diff changes difference config",
    blurb: "Paste the old version and the new one. Added parts show in green, removed parts in red, with a count of changes.",
    fields: [
      { id: "a", kind: "text", label: "Old", rows: 7, mono: true, init: "image: rocketpizza/orders:2.7.4\nreplicas: 3\nLOG_LEVEL: info\ntimeout: 3000ms" },
      { id: "b", kind: "text", label: "New", rows: 7, mono: true, init: "image: rocketpizza/orders:2.8.0\nreplicas: 3\nLOG_LEVEL: debug\ntimeout: 3000ms\nretries: 2" },
      { id: "by", kind: "select", label: "Compare by", init: "word", options: [["word", "Words"], ["line", "Lines"], ["char", "Characters"]] },
    ],
    run(v) {
      const by = str(v, "by");
      const tok = (s: string) => (by === "line" ? s.split(/(?<=\n)/) : by === "char" ? [...s] : s.split(/(\s+)/).filter((x) => x !== ""));
      const d = diffTokens(tok(str(v, "a")), tok(str(v, "b")));
      const add = d.filter((x) => x.t === "+").length, del = d.filter((x) => x.t === "-").length;
      return add + del ? { diff: d, stats: [["Added", String(add)], ["Removed", String(del)]] } : { note: "The two texts are identical." };
    },
  },
  {
    id: "remove-duplicates", name: "Remove Duplicate Lines", cat: "text", keywords: "dedupe unique uniq lines list",
    blurb: "Paste a list with one item per line. Repeats are removed, the order is kept, and each duplicate is listed.",
    fields: [
      { id: "in", kind: "text", label: "Lines", rows: 8, mono: true, init: "10.0.1.15\n10.0.1.22\n10.0.1.15\n10.0.2.8\n10.0.1.22\n10.0.1.15" },
      { id: "ci", kind: "check", label: "Ignore case", init: false },
      { id: "trim", kind: "check", label: "Ignore spaces at the ends", init: true },
      { id: "blank", kind: "check", label: "Drop empty lines", init: true },
    ],
    run(v) {
      const seen = new Map<string, number>();
      const out: string[] = [];
      for (const raw of str(v, "in").split(/\r?\n/)) {
        const line = on(v, "trim") ? raw.trim() : raw;
        if (on(v, "blank") && !line.trim()) continue;
        const k = on(v, "ci") ? line.toLowerCase() : line;
        seen.set(k, (seen.get(k) ?? 0) + 1);
        if (seen.get(k) === 1) out.push(line);
      }
      const dups = [...seen].filter(([, n]) => n > 1);
      return { text: out.join("\n"), stats: [["Kept", String(out.length)], ["Removed", String([...seen.values()].reduce((a, n) => a + n - 1, 0))]], table: dups.length ? { head: ["Duplicate", "Seen"], rows: dups.map(([k, n]) => [k, `${n}×`]) } : undefined };
    },
  },
  {
    id: "text-sorter", name: "Sort Lines", cat: "text", again: true, keywords: "sort alphabetical numeric shuffle reverse",
    blurb: "Put lines in A→Z, Z→A, numeric, natural (v2 before v10), by length or a random shuffle.",
    fields: [
      { id: "in", kind: "text", label: "Lines", rows: 8, mono: true, init: "v2.10.0\nv2.9.1\nv2.8.0\nv10.0.0\nv2.7.4\nv1.12.3" },
      { id: "how", kind: "select", label: "Order", init: "natural", options: [["az", "A → Z"], ["za", "Z → A"], ["natural", "Natural (v2 < v10)"], ["num", "Numeric"], ["len", "Shortest first"], ["shuffle", "Shuffle"]] },
    ],
    run(v) {
      const lines = str(v, "in").split(/\r?\n/).filter((l) => l.trim());
      const coll = new Intl.Collator("en", { numeric: str(v, "how") === "natural", sensitivity: "base" });
      const how = str(v, "how");
      if (how === "shuffle") { for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; } }
      else if (how === "num") lines.sort((a, b) => (parseFloat(a.replace(/[^\d.-]/g, "")) || 0) - (parseFloat(b.replace(/[^\d.-]/g, "")) || 0));
      else if (how === "len") lines.sort((a, b) => a.length - b.length || coll.compare(a, b));
      else { lines.sort(coll.compare); if (how === "za") lines.reverse(); }
      return { text: lines.join("\n") };
    },
  },
  {
    id: "slug-generator", name: "Slug Generator", cat: "text", keywords: "url slug kebab branch name dns label",
    blurb: "Turn a headline or ticket title into a lowercase slug that is safe in a URL, a git branch or a Kubernetes name.",
    fields: [
      { id: "in", kind: "text", label: "Title", init: "Fix: Checkout spins & times out after 2.8.0 deploy!", rows: 2 },
      { id: "sep", kind: "select", label: "Separator", init: "-", options: [["-", "Hyphen -"], ["_", "Underscore _"], [".", "Dot ."]] },
      { id: "max", kind: "number", label: "Max length (63 = Kubernetes / DNS label)", init: 63, min: 8, max: 200 },
    ],
    run(v) {
      const sep = str(v, "sep");
      let s = slugify(str(v, "in"), sep);
      const max = num(v, "max") || 63;
      if (s.length > max) s = s.slice(0, max).replace(new RegExp(`\\${sep}+[^\\${sep}]*$`), "") || s.slice(0, max);
      return { text: s, stats: [["Length", `${s.length} chars`], ["Branch", `fix/${s}`], ["URL", `https://edudops.dev/blog/${s}`]] };
    },
  },
  {
    id: "line-break-remover", name: "Fix Line Breaks", cat: "text", keywords: "remove newlines pdf copy paste join lines",
    blurb: "Text copied from a PDF or a terminal breaks at every line. Join it into sentences that flow, keeping paragraphs.",
    fields: [
      { id: "in", kind: "text", label: "Text", rows: 8, init: "Loki indexes only the labels of each log\nstream, not the full text of every line.\nThat keeps the index small and cheap.\n\nQueries filter the matching streams\nat read time." },
      { id: "keep", kind: "check", label: "Keep paragraphs (blank lines)", init: true },
      { id: "hyph", kind: "check", label: "Re-join words split with a hyphen", init: true },
    ],
    run(v) {
      let s = str(v, "in").replace(/\r\n?/g, "\n");
      if (on(v, "hyph")) s = s.replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2");
      const paras = on(v, "keep") ? s.split(/\n\s*\n/) : [s];
      return { text: paras.map((p) => p.replace(/\s*\n\s*/g, " ").replace(/ {2,}/g, " ").trim()).filter(Boolean).join("\n\n") };
    },
  },
  {
    id: "lorem-ipsum", name: "Lorem Ipsum Generator", cat: "text", again: true, keywords: "dummy placeholder text",
    blurb: "Choose paragraphs, sentences, words or list items and copy dummy text for a mockup or a test page.",
    fields: [
      { id: "kind", kind: "select", label: "Make", init: "p", options: [["p", "Paragraphs"], ["s", "Sentences"], ["w", "Words"], ["li", "List items"]] },
      { id: "n", kind: "number", label: "How many", init: 3, min: 1, max: 100 },
      { id: "classic", kind: "check", label: "Start with “Lorem ipsum dolor sit amet…”", init: true },
    ],
    run(v) {
      const n = Math.max(1, Math.min(100, num(v, "n") || 1));
      const k = str(v, "kind");
      let out = k === "p" ? Array.from({ length: n }, para).join("\n\n") : k === "s" ? Array.from({ length: n }, sentence).join(" ") : k === "w" ? Array.from({ length: n }, lw).join(" ") : Array.from({ length: n }, () => `- ${sentence()}`).join("\n");
      if (on(v, "classic") && k !== "w") out = out.replace(/^(- )?[^.]*\./, (m, d) => `${d ?? ""}Lorem ipsum dolor sit amet, consectetur adipiscing elit.`);
      return { text: out };
    },
  },
  {
    id: "text-reverser", name: "Text Reverser", cat: "text", keywords: "reverse backwards flip",
    blurb: "Read text backwards, flip the order of the words, or reverse the order of the lines.",
    fields: [
      { id: "in", kind: "text", label: "Text", init: "deploy fast, roll back faster", rows: 3 },
      { id: "how", kind: "select", label: "Reverse", init: "chars", options: [["chars", "Characters"], ["words", "Word order"], ["lines", "Line order"]] },
    ],
    run(v) {
      const s = str(v, "in"), h = str(v, "how");
      return { text: h === "chars" ? [...s].reverse().join("") : h === "words" ? s.split(/(\s+)/).reverse().join("") : s.split("\n").reverse().join("\n") };
    },
  },
  {
    id: "regex-tester", name: "Regex Tester", cat: "text", keywords: "regular expression match groups grep logql",
    blurb: "Type a pattern, toggle flags and paste test text. Matches light up, with each match's position and groups.",
    fields: [
      { id: "re", kind: "text", label: "Pattern", init: String.raw`order (\d+) failed after (\d+) ms`, rows: 1, mono: true },
      { id: "flags", kind: "text", label: "Flags", init: "gi", rows: 1, mono: true },
      { id: "in", kind: "text", label: "Test text", rows: 7, mono: true, init: "level=info msg=\"order 84501 paid in 212 ms\"\nlevel=error msg=\"order 84507 failed after 3000 ms on v2.8.0\"\nlevel=error msg=\"Order 84514 failed after 3000 ms on v2.8.0\"" },
    ],
    run(v) {
      let re: RegExp;
      const flags = [...new Set(str(v, "flags").replace(/[^dgimsuvy]/g, ""))].join("");
      try { re = new RegExp(str(v, "re"), flags.includes("g") ? flags : flags + "g"); } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
      const s = str(v, "in");
      if (!str(v, "re")) return { note: "Type a pattern." };
      const marks: { s: string; hit: boolean }[] = [];
      const rows: string[][] = [];
      let last = 0;
      for (const m of s.matchAll(re)) {
        if (m[0] === "") continue;
        if (m.index! > last) marks.push({ s: s.slice(last, m.index), hit: false });
        marks.push({ s: m[0], hit: true });
        last = m.index! + m[0].length;
        rows.push([String(rows.length + 1), m[0], `${m.index}–${last}`, m.slice(1).map((g, i) => `$${i + 1}=${g ?? "∅"}`).join("  ") + (m.groups ? "  " + Object.entries(m.groups).map(([k, g]) => `${k}=${g}`).join("  ") : "")]);
        if (rows.length >= 500) break;
        if (!flags.includes("g")) break;
      }
      if (last < s.length) marks.push({ s: s.slice(last), hit: false });
      return { marks, stats: [["Matches", String(rows.length)]], table: rows.length ? { head: ["#", "Match", "Position", "Groups"], rows } : undefined };
    },
  },
  {
    id: "extract-urls-emails", name: "URL & Email Extractor", cat: "text", keywords: "find links emails ip addresses grep",
    blurb: "Paste a log, an email or a page and get a clean list of the URLs, emails and IP addresses inside it.",
    fields: [
      { id: "in", kind: "text", label: "Text", rows: 8, init: "Alert from 10.0.1.15 → see https://grafana.rocketpizza.dev/d/checkout?var-app=orders\nPage maya@rocketpizza.dev and oncall@rocketpizza.dev. Runbook: https://wiki.rocketpizza.dev/runbooks/orders.\nUpstream 172.16.4.20:8080 timed out." },
      { id: "what", kind: "select", label: "Find", init: "all", options: [["all", "Everything"], ["url", "URLs"], ["email", "Emails"], ["ip", "IPv4 addresses"]] },
      { id: "uniq", kind: "check", label: "Remove duplicates", init: true },
    ],
    run(v) {
      const s = str(v, "in"), w = str(v, "what");
      const find = (re: RegExp) => (s.match(re) ?? []).map((x) => x.replace(/[.,;:)\]]+$/, ""));
      const groups: [string, string[]][] = [
        ["URL", w === "all" || w === "url" ? find(/https?:\/\/[^\s<>"'`]+/g) : []],
        ["Email", w === "all" || w === "email" ? find(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) : []],
        ["IP", w === "all" || w === "ip" ? find(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g) : []],
      ];
      const rows = groups.flatMap(([k, list]) => (on(v, "uniq") ? [...new Set(list)] : list).map((x) => [k, x]));
      return rows.length ? { text: rows.map((r) => r[1]).join("\n"), table: { head: ["Kind", "Found"], rows } } : { note: "Nothing found." };
    },
  },
];
