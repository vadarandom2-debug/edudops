import { parseYaml, toYaml } from "./yaml";
import { csvCell, detectDelim, flatten, jsonDiff, parseCsv, parseJson, parseXml, sortKeys, typed, writeXml, xmlToJson } from "./formats";
import { fail, num, on, str, type Tool } from "./types";

const SAMPLE_JSON = `{"service":"orders","version":"2.7.4","replicas":3,"ports":[8080,9090],"env":{"LOG_LEVEL":"info","FAST_CHECKOUT":true},"owner":null}`;
const SAMPLE_YAML = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders
  labels: { app: orders, team: checkout }
spec:
  replicas: 3
  template:
    spec:
      containers:
        - name: orders
          image: rocketpizza/orders:2.7.4
          ports:
            - containerPort: 8080
          env:
            - name: LOG_LEVEL
              value: "info"   # quoted, so it stays a string
`;
const SAMPLE_CSV = `service,team,replicas,on_call
orders,checkout,3,maya
payments,checkout,2,leo
web,frontend,6,maya
search,discovery,4,priya`;
const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?><project><modelVersion>4.0.0</modelVersion><groupId>com.rocketpizza</groupId><artifactId>orders</artifactId><version>2.7.4</version><dependencies><dependency scope="test"><groupId>junit</groupId><artifactId>junit</artifactId></dependency><dependency><groupId>org.slf4j</groupId><artifactId>slf4j-api</artifactId></dependency></dependencies></project>`;

const INDENT: [string, string][] = [["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tab"]];
const ind = (v: string) => (v === "tab" ? "\t" : " ".repeat(Number(v)));

const count = (v: unknown): [string, string][] => {
  let keys = 0, depth = 0;
  const walk = (x: unknown, d: number) => {
    depth = Math.max(depth, d);
    if (Array.isArray(x)) x.forEach((y) => walk(y, d + 1));
    else if (x && typeof x === "object") Object.values(x).forEach((y) => { keys++; walk(y, d + 1); });
  };
  walk(v, 0);
  return [["Type", Array.isArray(v) ? `array of ${v.length}` : v === null ? "null" : typeof v], ["Keys", String(keys)], ["Depth", String(depth)]];
};

const FIRST = ["Maya", "Leo", "Priya", "Arjun", "Sofia", "Noah", "Aisha", "Lukas", "Mei", "Omar", "Elena", "Kofi", "Hana", "Ravi", "Lena", "Diego"];
const LAST = ["Patel", "Schmidt", "Okafor", "Rossi", "Nguyen", "Kumar", "Garcia", "Müller", "Tanaka", "Silva", "Reddy", "Novak"];
const CITY = ["Berlin", "Hyderabad", "Lisbon", "Austin", "Nairobi", "Toronto", "Munich", "Singapore", "Dublin", "Pune"];
const STREET = ["Main St", "Lake Rd", "Park Ave", "Hill St", "River Rd", "Garden Way", "Station Rd"];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const rint = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));

export const DATA_TOOLS: Tool[] = [
  {
    id: "json-formatter", name: "JSON Formatter", cat: "data", keywords: "beautify validate minify pretty lint",
    blurb: "Paste JSON to check it, indent it, sort its keys or squeeze it onto one line. Errors point at the line and column.",
    fields: [
      { id: "in", kind: "text", label: "JSON", init: SAMPLE_JSON, rows: 10, mono: true },
      { id: "mode", kind: "select", label: "Output", init: "2", options: [...INDENT, ["min", "Minify"]] },
      { id: "sort", kind: "check", label: "Sort keys A→Z", init: false },
    ],
    run(v) {
      try {
        let j = parseJson(str(v, "in"));
        if (on(v, "sort")) j = sortKeys(j);
        const m = str(v, "mode");
        return { text: m === "min" ? JSON.stringify(j) : JSON.stringify(j, null, ind(m)), ext: "json", stats: [["Valid", "yes ✓"], ...count(j)] };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "json-to-yaml", name: "JSON to YAML", cat: "data", keywords: "convert kubernetes manifest",
    blurb: "Turn a JSON object into readable YAML, the format Kubernetes, Compose and most CI files use.",
    fields: [
      { id: "in", kind: "text", label: "JSON", init: SAMPLE_JSON, rows: 10, mono: true },
      { id: "ind", kind: "select", label: "Indent", init: "2", options: [["2", "2 spaces"], ["4", "4 spaces"]] },
    ],
    run(v) { try { return { text: toYaml(parseJson(str(v, "in")), num(v, "ind") || 2), ext: "yaml" }; } catch (e) { return fail(e); } },
  },
  {
    id: "yaml-to-json", name: "YAML to JSON", cat: "data", keywords: "convert validate lint kubernetes helm compose",
    blurb: "Paste YAML and get JSON as you type. A bad indent, a tab or a duplicate key is reported with its line.",
    fields: [
      { id: "in", kind: "text", label: "YAML", init: SAMPLE_YAML, rows: 12, mono: true },
      { id: "mode", kind: "select", label: "Output", init: "2", options: [["2", "2 spaces"], ["4", "4 spaces"], ["min", "Minify"]] },
    ],
    run(v) {
      try {
        const j = parseYaml(str(v, "in"));
        const m = str(v, "mode");
        return { text: m === "min" ? JSON.stringify(j) : JSON.stringify(j, null, Number(m)), ext: "json", stats: [["Valid YAML", "yes ✓"], ...count(j)] };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "json-to-csv", name: "JSON to CSV", cat: "data", keywords: "convert spreadsheet excel export",
    blurb: "Paste an array of objects. Each object becomes a row, each key a column; nested keys become dotted columns.",
    fields: [
      { id: "in", kind: "text", label: "JSON array", rows: 10, mono: true, init: `[{"service":"orders","replicas":3,"limits":{"cpu":"500m","memory":"256Mi"}},{"service":"payments","replicas":2,"limits":{"cpu":"250m"}}]` },
      { id: "delim", kind: "select", label: "Delimiter", init: ",", options: [[",", "Comma"], [";", "Semicolon"], ["\t", "Tab"]] },
      { id: "flat", kind: "check", label: "Flatten nested objects", init: true },
    ],
    run(v) {
      try {
        let j = parseJson(str(v, "in"));
        if (!Array.isArray(j)) j = [j];
        const d = str(v, "delim");
        const rows = (j as unknown[]).map((r) => (on(v, "flat") ? flatten(r) : r && typeof r === "object" ? (r as Record<string, unknown>) : { value: r }));
        const head = [...new Set(rows.flatMap((r) => Object.keys(r)))];
        const text = [head.map((h) => csvCell(h, d)).join(d), ...rows.map((r) => head.map((h) => csvCell(r[h], d)).join(d))].join("\n");
        return { text, ext: "csv", stats: [["Rows", String(rows.length)], ["Columns", String(head.length)]] };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "csv-to-json", name: "CSV to JSON", cat: "data", keywords: "convert spreadsheet import tsv",
    blurb: "Paste a table or CSV. Choose the delimiter and whether the first row holds the headers, then copy the JSON.",
    fields: [
      { id: "in", kind: "text", label: "CSV", init: SAMPLE_CSV, rows: 8, mono: true },
      { id: "delim", kind: "select", label: "Delimiter", init: "auto", options: [["auto", "Detect"], [",", "Comma"], [";", "Semicolon"], ["\t", "Tab"], ["|", "Pipe"]] },
      { id: "head", kind: "check", label: "First row is headers", init: true },
      { id: "types", kind: "check", label: "Numbers and true/false as values", init: true },
    ],
    run(v) {
      try {
        const s = str(v, "in");
        const rows = parseCsv(s, str(v, "delim") === "auto" ? detectDelim(s) : str(v, "delim"));
        if (!rows.length) return { note: "Paste some CSV to start." };
        const cast = (c: string) => (on(v, "types") ? typed(c) : c);
        const out = on(v, "head")
          ? rows.slice(1).map((r) => Object.fromEntries(rows[0].map((h, i) => [h || `column${i + 1}`, cast(r[i] ?? "")])))
          : rows.map((r) => r.map(cast));
        return { text: JSON.stringify(out, null, 2), ext: "json", stats: [["Records", String(out.length)], ["Columns", String(rows[0].length)]] };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "csv-viewer", name: "CSV Viewer", cat: "data", keywords: "table spreadsheet sort search tsv",
    blurb: "Read a CSV as a table you can search and sort by clicking a header, without opening Excel.",
    fields: [
      { id: "in", kind: "text", label: "CSV", init: SAMPLE_CSV, rows: 8, mono: true },
      { id: "q", kind: "text", label: "Filter rows", init: "", rows: 1, placeholder: "e.g. checkout" },
    ],
    run(v) {
      try {
        const rows = parseCsv(str(v, "in"));
        if (!rows.length) return { note: "Paste some CSV to start." };
        const q = str(v, "q").trim().toLowerCase();
        const body = rows.slice(1).filter((r) => !q || r.join(" ").toLowerCase().includes(q));
        return { table: { head: rows[0], rows: body }, stats: [["Showing", `${body.length} of ${rows.length - 1} rows`]] };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "xml-formatter", name: "XML Formatter", cat: "data", keywords: "pretty validate pom maven beautify minify",
    blurb: "Paste XML such as a Maven pom or a JUnit report. It is checked for well-formedness and re-indented.",
    fields: [
      { id: "in", kind: "text", label: "XML", init: SAMPLE_XML, rows: 8, mono: true },
      { id: "mode", kind: "select", label: "Output", init: "2", options: [...INDENT, ["min", "Minify"]] },
    ],
    run(v) {
      try {
        const doc = parseXml(str(v, "in"));
        const m = str(v, "mode");
        const text = m === "min" ? writeXml(doc, "").split("\n").map((l) => l.trim()).join("") : writeXml(doc, ind(m));
        return { text, ext: "xml", stats: [["Well formed", "yes ✓"], ["Root", `<${doc.root.name}>`]] };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "xml-to-json", name: "XML to JSON", cat: "data", keywords: "convert pom soap",
    blurb: "Get JSON from XML. Attributes become @keys, repeated elements become arrays, text becomes the value.",
    fields: [{ id: "in", kind: "text", label: "XML", init: SAMPLE_XML, rows: 8, mono: true }],
    run(v) {
      try { const doc = parseXml(str(v, "in")); return { text: JSON.stringify({ [doc.root.name]: xmlToJson(doc.root) }, null, 2), ext: "json" }; } catch (e) { return fail(e); }
    },
  },
  {
    id: "json-diff", name: "JSON Diff", cat: "data", keywords: "compare config drift",
    blurb: "Paste two JSON documents and read every difference with the path where it happened. Good for config drift.",
    fields: [
      { id: "a", kind: "text", label: "Original", rows: 8, mono: true, init: `{"replicas":3,"image":"orders:2.7.4","env":{"LOG_LEVEL":"info"},"ports":[8080]}` },
      { id: "b", kind: "text", label: "Changed", rows: 8, mono: true, init: `{"replicas":5,"image":"orders:2.8.0","env":{"LOG_LEVEL":"debug","TRACE":true},"ports":[8080]}` },
    ],
    run(v) {
      try {
        const rows = jsonDiff(parseJson(str(v, "a")), parseJson(str(v, "b")));
        if (!rows.length) return { note: "No differences: the two documents are the same." };
        return { table: { head: ["Path", "Change", "Before", "After"], rows }, stats: [["Differences", String(rows.length)]] };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "fake-data", name: "Fake Data Generator", cat: "data", again: true, keywords: "mock seed test users placeholder",
    blurb: "Make believable placeholder people, emails, phones and addresses for seeds and tests, as a table, JSON or CSV.",
    fields: [
      { id: "n", kind: "number", label: "How many", init: 8, min: 1, max: 200 },
      { id: "fmt", kind: "select", label: "Format", init: "table", options: [["table", "Table"], ["json", "JSON"], ["csv", "CSV"]] },
    ],
    run(v) {
      const n = Math.max(1, Math.min(200, num(v, "n") || 1));
      const rows = Array.from({ length: n }, (_, i) => {
        const f = pick(FIRST), l = pick(LAST);
        return { id: i + 1, name: `${f} ${l}`, email: `${f}.${l}`.toLowerCase().normalize("NFD").replace(/[^\w.]/g, "") + `${rint(1, 99)}@example.com`,
          phone: `+1-555-${String(rint(100, 999))}-${String(rint(1000, 9999))}`, address: `${rint(1, 250)} ${pick(STREET)}, ${pick(CITY)}`, signed_up: new Date(Date.now() - rint(0, 900) * 864e5).toISOString().slice(0, 10) };
      });
      const head = Object.keys(rows[0]);
      if (str(v, "fmt") === "json") return { text: JSON.stringify(rows, null, 2), ext: "json" };
      if (str(v, "fmt") === "csv") return { text: [head.join(","), ...rows.map((r) => head.map((h) => csvCell(r[h as keyof typeof r])).join(","))].join("\n"), ext: "csv" };
      return { table: { head, rows: rows.map((r) => head.map((h) => String(r[h as keyof typeof r]))) }, note: "Emails use example.com, phones use the 555 test range: none of them reach a real person." };
    },
  },
];
