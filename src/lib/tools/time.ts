import { num, str, type Tool } from "./types";

const ZONES = ["UTC", "Europe/Berlin", "Europe/London", "Asia/Kolkata", "America/New_York", "America/Los_Angeles", "Asia/Singapore", "Australia/Sydney", "Asia/Tokyo", "Asia/Dubai", "America/Sao_Paulo", "Africa/Nairobi"];
const UNITS: [string, number][] = [["B", 1], ["KB", 1e3], ["MB", 1e6], ["GB", 1e9], ["TB", 1e12], ["PB", 1e15], ["KiB", 2 ** 10], ["MiB", 2 ** 20], ["GiB", 2 ** 30], ["TiB", 2 ** 40], ["PiB", 2 ** 50], ["bit", 1 / 8], ["Mbit", 1e6 / 8], ["Gbit", 1e9 / 8]];
const g = (n: number) => Number(n.toPrecision(6)).toLocaleString("en", { maximumFractionDigits: 6 });

const zoned = (d: Date, tz: string) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "shortOffset" }).format(d);

/** the UTC instant for a wall-clock time in a zone */
function fromZone(local: string, tz: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(local);
  if (!m) throw new Error("Use the form 2026-12-09 21:07");
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const off = (t: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - t;
  };
  return new Date(guess - off(guess - off(guess)));
}

function span(ms: number): string {
  const s = Math.floor(Math.abs(ms) / 1000);
  const units: [number, string][] = [[Math.floor(s / 86400), "d"], [Math.floor((s % 86400) / 3600), "h"], [Math.floor((s % 3600) / 60), "m"], [s % 60, "s"]];
  const parts = units.filter(([k]) => k).map(([k, u]) => `${k.toLocaleString("en")}${u}`);
  return parts.join(" ") || "0s";
}

export const TIME_TOOLS: Tool[] = [
  {
    id: "unix-timestamp", name: "Unix Timestamp Converter", cat: "time", again: true, keywords: "epoch seconds milliseconds date iso 8601 log time",
    blurb: "Turn an epoch time from a log or a JWT into a readable date, or a date into epoch seconds. Leave it empty for now.",
    fields: [
      { id: "in", kind: "text", label: "Epoch (s or ms) or a date", init: "1796803600", rows: 1, mono: true, placeholder: "empty = now" },
      { id: "tz", kind: "select", label: "Also show in", init: "Europe/Berlin", options: ZONES.map((z) => [z, z.replace("_", " ")] as [string, string]) },
    ],
    run(v) {
      const s = str(v, "in").trim();
      let d: Date;
      if (!s) d = new Date();
      else if (/^-?\d+(\.\d+)?$/.test(s)) { const n = Number(s); d = new Date(Math.abs(n) >= 1e14 ? n / 1000 : Math.abs(n) >= 1e11 ? n : n * 1000); }
      else d = new Date(s);
      if (Number.isNaN(d.getTime())) return { error: "Could not read that. Try 1796803600, 1796803600000 or 2026-12-09T21:07:00Z." };
      const ago = d.getTime() - Date.now();
      return { stats: [
        ["Epoch seconds", String(Math.floor(d.getTime() / 1000))], ["Epoch ms", String(d.getTime())], ["ISO 8601 (UTC)", d.toISOString()],
        ["UTC", zoned(d, "UTC")], [str(v, "tz"), zoned(d, str(v, "tz"))], ["Your browser", d.toString().replace(/ \(.*\)$/, "")],
        ["Relative", Math.abs(ago) < 1000 ? "now" : ago > 0 ? `in ${span(ago)}` : `${span(ago)} ago`],
      ] };
    },
  },
  {
    id: "timezone-converter", name: "Time Zone Converter", cat: "time", keywords: "utc meeting on-call handover cities",
    blurb: "Set a date and time in one zone and see it in UTC and the cities your team works in. Handy for on-call handovers.",
    fields: [
      { id: "at", kind: "text", label: "Date and time", init: "2026-12-10 09:00", rows: 1, mono: true },
      { id: "from", kind: "select", label: "In zone", init: "Europe/Berlin", options: ZONES.map((z) => [z, z] as [string, string]) },
    ],
    run(v) {
      try {
        const d = fromZone(str(v, "at"), str(v, "from"));
        return { table: { head: ["Zone", "Local time"], rows: ZONES.map((z) => [z, zoned(d, z)]) }, stats: [["UTC instant", d.toISOString()]] };
      } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
    },
  },
  {
    id: "date-difference", name: "Date Difference", cat: "time", keywords: "days between duration incident length calendar",
    blurb: "Pick two dates and times to see the gap in days, hours and minutes, e.g. how long an incident or a certificate lasted.",
    fields: [
      { id: "a", kind: "text", label: "Start", init: "2026-12-04 21:07", rows: 1, mono: true },
      { id: "b", kind: "text", label: "End", init: "2026-12-04 21:14", rows: 1, mono: true },
    ],
    run(v) {
      const p = (s: string) => new Date(s.trim().replace(" ", "T"));
      const a = p(str(v, "a")), b = p(str(v, "b"));
      if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return { error: "Use the form 2026-12-04 21:07 (or just a date)." };
      const ms = b.getTime() - a.getTime();
      let wd = 0;
      for (let t = new Date(Math.min(a.getTime(), b.getTime())); t < new Date(Math.max(a.getTime(), b.getTime())) && wd < 100000; t.setDate(t.getDate() + 1)) if (t.getDay() % 6) wd++;
      return { stats: [["Difference", `${ms < 0 ? "−" : ""}${span(ms)}`], ["Total days", g(Math.abs(ms) / 864e5)], ["Total hours", g(Math.abs(ms) / 36e5)], ["Total minutes", g(Math.abs(ms) / 6e4)], ["Weekdays", String(wd)]] };
    },
  },
  {
    id: "data-size", name: "Data Size Converter", cat: "time", keywords: "bytes kb mb gb gib mib tb bits unit storage",
    blurb: "Convert between bytes, KB, MB, GB and the binary KiB, MiB, GiB that disks, RAM and Kubernetes use.",
    fields: [
      { id: "n", kind: "number", label: "Amount", init: 500, min: 0, step: 0.1 },
      { id: "u", kind: "select", label: "Unit", init: "GB", options: UNITS.map(([u]) => [u, u] as [string, string]) },
    ],
    run(v) {
      const bytes = num(v, "n") * (UNITS.find(([u]) => u === str(v, "u"))?.[1] ?? 1);
      return { table: { head: ["Unit", "Value"], rows: UNITS.map(([u, f]) => [u, g(bytes / f)]) }, note: "KB, MB, GB are powers of 1000 (how disks are sold); KiB, MiB, GiB are powers of 1024 (how the OS counts). That's why a 500 GB disk shows about 465 GiB." };
    },
  },
  {
    id: "transfer-time", name: "Transfer Time Calculator", cat: "time", keywords: "bandwidth download upload backup migration mbps speed",
    blurb: "How long will it take to copy a backup, an image or a database over a given link? Allow for real-world overhead.",
    fields: [
      { id: "size", kind: "number", label: "Size (GB)", init: 250, min: 0, step: 0.1 },
      { id: "speed", kind: "number", label: "Link speed (Mbit/s)", init: 100, min: 0.1, step: 0.1 },
      { id: "eff", kind: "number", label: "Efficiency % (overhead, sharing)", init: 80, min: 1, max: 100 },
    ],
    run(v) {
      const bits = num(v, "size") * 8e9, bps = num(v, "speed") * 1e6 * (num(v, "eff") / 100);
      if (!(bps > 0)) return { error: "Enter a speed above 0." };
      const s = bits / bps;
      return { stats: [["Time", span(s * 1000)], ["Throughput", `${g(bps / 8e6)} MB/s`], ["Per day", `${g((bps / 8e9) * 86400)} GB`]], note: s > 7 * 86400 ? "Over a week: for big migrations, offline transfer (Azure Data Box, AWS Snowball) is often faster." : undefined };
    },
  },
];
