// Cron expressions (5 fields, plus @hourly-style macros): parse, explain in words, list the next runs.

const MONTHS = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MACROS: Record<string, string> = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" };

type Spec = { set: Set<number>; star: boolean; raw: string };
export type Cron = { min: Spec; hour: Spec; dom: Spec; mon: Spec; dow: Spec };

const FIELDS: [keyof Cron, string, number, number, string[] | null][] = [
  ["min", "minute", 0, 59, null], ["hour", "hour", 0, 23, null], ["dom", "day of month", 1, 31, null],
  ["mon", "month", 1, 12, ["", "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]],
  ["dow", "day of week", 0, 7, ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]],
];

function field(raw: string, name: string, lo: number, hi: number, names: string[] | null): Spec {
  const set = new Set<number>();
  const val = (s: string) => {
    const i = names ? names.indexOf(s.toLowerCase()) : -1;
    const n = i >= 0 ? i : Number(s);
    if (!/^\d+$/.test(String(n)) || n < lo || n > hi) throw new Error(`"${s}" is not a valid ${name} (${lo}–${hi})`);
    return n;
  };
  for (const part of raw.split(",")) {
    const [range, stepS] = part.split("/");
    const step = stepS === undefined ? 1 : Number(stepS);
    if (!Number.isInteger(step) || step < 1) throw new Error(`bad step "/${stepS}" in the ${name} field`);
    let a: number, b: number;
    if (range === "*" || range === "?") { a = lo; b = name === "day of week" ? 6 : hi; }
    else if (range.includes("-")) { const [x, y] = range.split("-"); a = val(x); b = val(y); if (a > b) throw new Error(`range ${range} runs backwards in the ${name} field`); }
    else { a = val(range); b = stepS === undefined ? a : hi; }
    for (let n = a; n <= b; n += step) set.add(name === "day of week" && n === 7 ? 0 : n);
  }
  return { set, star: raw === "*" || raw === "?", raw };
}

export function parseCron(expr: string): Cron {
  const e = MACROS[expr.trim().toLowerCase()] ?? expr.trim();
  if (e.toLowerCase() === "@reboot") throw new Error("@reboot runs once when the machine starts, so it has no schedule to show");
  const parts = e.split(/\s+/);
  if (parts.length === 6) throw new Error("this has 6 fields: standard cron (crontab, Kubernetes CronJob, GitHub Actions) uses 5: minute hour day-of-month month day-of-week");
  if (parts.length !== 5) throw new Error(`cron needs 5 fields (minute hour day month weekday); this has ${parts.length}`);
  const out = {} as Cron;
  FIELDS.forEach(([k, name, lo, hi, names], i) => { out[k] = field(parts[i], name, lo, hi, names); });
  return out;
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const pad = (n: number) => String(n).padStart(2, "0");

/** "every 15 minutes", "minutes 0 and 30", "from 9 through 17" … */
function describe(s: Spec, unit: string, label: (n: number) => string): string {
  const m = /^\*\/(\d+)$/.exec(s.raw);
  if (m) return `every ${m[1]} ${unit}s`;
  const r = /^(\w+)-(\w+)(?:\/(\d+))?$/.exec(s.raw);
  const vals = [...s.set].sort((a, b) => a - b);
  if (r && !s.raw.includes(",")) return `${r[3] ? `every ${r[3]} ${unit}s from ` : ""}${label(vals[0])} through ${label(vals[vals.length - 1])}`;
  return list(vals.map(label));
}

export function explain(c: Cron): string {
  let time: string;
  const single = (s: Spec) => s.set.size === 1 && !s.star;
  if (single(c.min) && single(c.hour)) time = `At ${pad([...c.hour.set][0])}:${pad([...c.min.set][0])}`;
  else if (single(c.min) && !c.hour.star && /^[\d,]+$/.test(c.hour.raw)) time = `At ${list([...c.hour.set].sort((a, b) => a - b).map((h) => `${pad(h)}:${pad([...c.min.set][0])}`))}`;
  else {
    const minPart = c.min.star ? "Every minute" : single(c.min) ? `At minute ${[...c.min.set][0]}` : /^\*\/\d+$/.test(c.min.raw) ? describe(c.min, "minute", String).replace(/^e/, "E") : `At minutes ${describe(c.min, "minute", String)}`;
    const hr = c.hour.raw;
    const hourPart = /^\*\//.test(hr) ? describe(c.hour, "hour", pad)
      : /^\d+-\d+$/.test(hr) ? `between ${pad(Math.min(...c.hour.set))}:00 and ${pad(Math.max(...c.hour.set))}:59`
      : `during hour${c.hour.set.size > 1 ? "s" : ""} ${describe(c.hour, "hour", pad)}`;
    time = c.hour.star ? (single(c.min) ? `${minPart} past every hour` : minPart) : `${minPart}, ${hourPart}`;
  }
  const parts = [time];
  if (!c.dom.star) parts.push(`on day${c.dom.set.size > 1 ? "s" : ""} ${describe(c.dom, "day", String)} of the month`);
  if (!c.dow.star) parts.push(`${c.dom.star ? "on" : "or on"} ${describe(c.dow, "day", (n) => DAYS[n])}`);
  if (!c.mon.star) parts.push(`in ${describe(c.mon, "month", (n) => MONTHS[n])}`);
  return parts.join(" ") + ".";
}

/** next run times after `from`, in UTC or the browser's local time */
export function nextRuns(c: Cron, from: Date, n: number, utc: boolean): Date[] {
  const g = (d: Date) => utc
    ? { mi: d.getUTCMinutes(), h: d.getUTCHours(), dom: d.getUTCDate(), mon: d.getUTCMonth() + 1, dow: d.getUTCDay() }
    : { mi: d.getMinutes(), h: d.getHours(), dom: d.getDate(), mon: d.getMonth() + 1, dow: d.getDay() };
  const dayOk = (x: ReturnType<typeof g>) => {
    if (!c.mon.set.has(x.mon)) return false;
    const domOk = c.dom.set.has(x.dom), dowOk = c.dow.set.has(x.dow);
    return c.dom.star || c.dow.star ? domOk && dowOk : domOk || dowOk;
  };
  const out: Date[] = [];
  const t = new Date(from.getTime());
  t.setUTCSeconds(0, 0);
  t.setTime(t.getTime() + 60000);
  const limit = from.getTime() + 5 * 366 * 864e5;
  while (out.length < n && t.getTime() < limit) {
    const x = g(t);
    if (!dayOk(x)) { // jump to the next midnight
      t.setTime(t.getTime() + ((23 - x.h) * 60 + (60 - x.mi)) * 60000);
      continue;
    }
    if (c.hour.set.has(x.h) && c.min.set.has(x.mi)) out.push(new Date(t));
    t.setTime(t.getTime() + 60000);
  }
  return out;
}
