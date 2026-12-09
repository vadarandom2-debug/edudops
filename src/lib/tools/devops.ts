import { b64encode } from "./encode";
import { explain, nextRuns, parseCron } from "./cron";
import { HTTP_CODES, PORTS } from "./reference";
import { toYaml } from "./yaml";
import { fail, num, str, type Tool } from "./types";

// ── IPv4 helpers ─────────────────────────────────────────
const ipNum = (s: string) => {
  const p = s.trim().split(".");
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) throw new Error(`"${s}" is not an IPv4 address`);
  return p.reduce((a, x) => a * 256 + Number(x), 0);
};
const ipStr = (n: number) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join(".");
const maskOf = (bits: number) => (bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0);
function cidr(s: string) {
  const m = /^\s*([\d.]+)\s*\/\s*(\d{1,2})\s*$/.exec(s);
  if (!m) throw new Error("Use CIDR notation, like 10.0.0.0/16");
  const bits = Number(m[2]);
  if (bits > 32) throw new Error("A prefix can't be longer than /32");
  const ip = ipNum(m[1]), mask = maskOf(bits);
  const net = (ip & mask) >>> 0;
  const size = 2 ** (32 - bits);
  return { ip, bits, mask, net, bcast: net + size - 1, size };
}
const privateRange = (n: number) =>
  n >>> 24 === 10 ? "private (RFC 1918, 10/8)" : n >>> 20 === 0xac1 ? "private (RFC 1918, 172.16/12)" : n >>> 16 === 0xc0a8 ? "private (RFC 1918, 192.168/16)" :
  n >>> 22 === 0x191 ? "carrier-grade NAT (100.64/10)" : n >>> 24 === 127 ? "loopback" : n >>> 16 === 0xa9fe ? "link-local (169.254/16)" : "public";

// ── chmod ────────────────────────────────────────────────
const WHO = ["Owner (u)", "Group (g)", "Others (o)"];
const rwx = (d: number) => `${d & 4 ? "r" : "-"}${d & 2 ? "w" : "-"}${d & 1 ? "x" : "-"}`;

// ── Kubernetes quantities ────────────────────────────────
const BIN: Record<string, number> = { Ki: 2 ** 10, Mi: 2 ** 20, Gi: 2 ** 30, Ti: 2 ** 40 };
const DEC: Record<string, number> = { k: 1e3, K: 1e3, M: 1e6, G: 1e9, T: 1e12 };
const fmt = (n: number, d = 3) => Number(n.toPrecision(d + 3)).toLocaleString("en", { maximumFractionDigits: d });

export const DEVOPS_TOOLS: Tool[] = [
  {
    id: "cron-explainer", name: "Cron Expression Explainer", cat: "devops", keywords: "crontab schedule cronjob kubernetes github actions next run",
    blurb: "Paste a cron schedule from a crontab, a Kubernetes CronJob or a GitHub Actions workflow. Read it in words and see the next runs.",
    fields: [
      { id: "in", kind: "text", label: "Cron expression", init: "*/15 9-17 * * 1-5", rows: 1, mono: true },
      { id: "tz", kind: "select", label: "Show times in", init: "utc", options: [["utc", "UTC (Kubernetes, GitHub Actions)"], ["local", "My local time"]] },
      { id: "n", kind: "number", label: "Next runs", init: 8, min: 1, max: 50 },
    ],
    run(v) {
      try {
        const c = parseCron(str(v, "in"));
        const utc = str(v, "tz") === "utc";
        const runs = nextRuns(c, new Date(), Math.max(1, Math.min(50, num(v, "n") || 5)), utc);
        const f = new Intl.DateTimeFormat("en-GB", { weekday: "short", year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: utc ? "UTC" : undefined });
        return {
          stats: [["Means", explain(c)], ["Fields", "minute · hour · day of month · month · day of week"]],
          table: runs.length ? { head: ["#", `Next run (${utc ? "UTC" : Intl.DateTimeFormat().resolvedOptions().timeZone})`], rows: runs.map((d, i) => [String(i + 1), f.format(d)]) } : undefined,
          note: runs.length ? undefined : "This schedule never fires in the next 5 years (check the day and month, e.g. 31 * in February).",
        };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "cidr-calculator", name: "Subnet / CIDR Calculator", cat: "devops", keywords: "ip subnet mask network vnet vpc azure aws hosts",
    blurb: "Enter a CIDR block to see its mask, range and usable hosts, check an IP is inside, or split it into smaller subnets for a VNet or VPC.",
    fields: [
      { id: "in", kind: "text", label: "CIDR block", init: "10.20.0.0/16", rows: 1, mono: true },
      { id: "split", kind: "number", label: "Split into subnets of /… (0 = don't split)", init: 24, min: 0, max: 32 },
      { id: "ip", kind: "text", label: "Is this IP inside? (optional)", init: "10.20.3.17", rows: 1, mono: true },
    ],
    run(v) {
      try {
        const c = cidr(str(v, "in"));
        const usable = c.bits >= 31 ? c.size : c.size - 2;
        const stats: [string, string][] = [
          ["Network", `${ipStr(c.net)}/${c.bits}`], ["Netmask", ipStr(c.mask)], ["Wildcard", ipStr(~c.mask >>> 0)],
          ["Range", `${ipStr(c.net)} – ${ipStr(c.bcast)}`], ["Usable hosts", `${usable.toLocaleString("en")} (${ipStr(c.bits >= 31 ? c.net : c.net + 1)} – ${ipStr(c.bits >= 31 ? c.bcast : c.bcast - 1)})`],
          ["In Azure / AWS", `${Math.max(0, c.size - 5).toLocaleString("en")} usable (both reserve 5 per subnet)`], ["Type", privateRange(c.net)],
        ];
        if (c.ip !== c.net) stats.splice(1, 0, ["Note", `you typed ${ipStr(c.ip)}; the block starts at ${ipStr(c.net)}`]);
        const ipQ = str(v, "ip").trim();
        if (ipQ) { const n = ipNum(ipQ); stats.push([`${ipQ} inside?`, n >= c.net && n <= c.bcast ? "✓ yes" : "✗ no"]); }
        const sp = num(v, "split");
        if (sp && sp > c.bits) {
          const each = 2 ** (32 - sp), total = 2 ** (sp - c.bits);
          const rows = Array.from({ length: Math.min(total, 256) }, (_, i) => { const s = c.net + i * each; return [`${ipStr(s)}/${sp}`, `${ipStr(s)} – ${ipStr(s + each - 1)}`, (sp >= 31 ? each : each - 2).toLocaleString("en")]; });
          return { stats, table: { head: [`Subnet (${total.toLocaleString("en")} × /${sp})`, "Range", "Usable"], rows }, note: total > 256 ? `Showing the first 256 of ${total.toLocaleString("en")} subnets.` : undefined };
        }
        return { stats };
      } catch (e) { return fail(e); }
    },
  },
  {
    id: "chmod-calculator", name: "chmod Calculator", cat: "devops", keywords: "linux permissions octal rwx 755 644 file mode",
    blurb: "Type 755 or rwxr-xr-x and see who can read, write and run the file, the other notation and the command.",
    fields: [
      { id: "in", kind: "text", label: "Octal (755) or symbolic (rwxr-xr-x)", init: "640", rows: 1, mono: true },
      { id: "file", kind: "text", label: "File name", init: "deploy.sh", rows: 1, mono: true },
    ],
    run(v) {
      const s = str(v, "in").trim().replace(/^-/, "");
      let d: number[];
      let special = 0;
      if (/^[0-7]{3,4}$/.test(s)) { const all = s.padStart(4, "0").split("").map(Number); special = all[0]; d = all.slice(1); }
      else if (/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(s)) {
        d = [0, 3, 6].map((i) => (s[i] === "r" ? 4 : 0) + (s[i + 1] === "w" ? 2 : 0) + (/[xst]/.test(s[i + 2]) ? 1 : 0));
        special = (/[sS]/.test(s[2]) ? 4 : 0) + (/[sS]/.test(s[5]) ? 2 : 0) + (/[tT]/.test(s[8]) ? 1 : 0);
      } else return { error: "Type 3 or 4 octal digits (like 755) or 9 letters (like rwxr-xr-x)." };
      let sym = d.map(rwx).join("");
      if (special & 4) sym = sym.slice(0, 2) + (d[0] & 1 ? "s" : "S") + sym.slice(3);
      if (special & 2) sym = sym.slice(0, 5) + (d[1] & 1 ? "s" : "S") + sym.slice(6);
      if (special & 1) sym = sym.slice(0, 8) + (d[2] & 1 ? "t" : "T");
      const oct = (special ? String(special) : "") + d.join("");
      const warn = d[2] & 2 ? "Anyone on the machine can change this file: almost never what you want." : d[2] & 4 && /key|secret|\.pem|id_rsa|\.env/i.test(str(v, "file")) ? "This looks like a secret, and others can read it. SSH refuses private keys that aren't 600 or 400." : undefined;
      return {
        stats: [["Octal", oct], ["Symbolic", `-${sym}`], ["Command", `chmod ${oct} ${str(v, "file") || "file"}`]],
        table: { head: ["Who", "Read", "Write", "Execute"], rows: d.map((x, i) => [WHO[i], x & 4 ? "✓" : "—", x & 2 ? "✓" : "—", x & 1 ? "✓" : "—"]) },
        note: warn ?? (special ? `Special bits: ${[special & 4 && "setuid", special & 2 && "setgid", special & 1 && "sticky"].filter(Boolean).join(", ")}.` : "Common picks: 755 scripts and folders, 644 normal files, 600 private keys and .env files."),
      };
    },
  },
  {
    id: "k8s-secret", name: "Kubernetes Secret / ConfigMap", cat: "devops", keywords: "env file yaml base64 manifest configmap kubectl",
    blurb: "Paste KEY=value lines from a .env file and get a ready Secret (values Base64-encoded) or ConfigMap manifest.",
    fields: [
      { id: "in", kind: "text", label: ".env lines", rows: 6, mono: true, init: "# orders service\nDB_HOST=orders-db.internal\nDB_USER=orders\nDB_PASSWORD=change-me-please\nLOG_LEVEL=info" },
      { id: "kind", kind: "select", label: "Kind", init: "Secret", options: [["Secret", "Secret (Base64 data)"], ["SecretString", "Secret (stringData, plain)"], ["ConfigMap", "ConfigMap"]] },
      { id: "name", kind: "text", label: "Name", init: "orders-env", rows: 1, mono: true },
      { id: "ns", kind: "text", label: "Namespace", init: "checkout", rows: 1, mono: true },
    ],
    run(v) {
      const pairs: [string, string][] = [];
      const bad: string[] = [];
      str(v, "in").split(/\r?\n/).forEach((l, i) => {
        const t = l.trim();
        if (!t || t.startsWith("#")) return;
        const m = /^(?:export\s+)?([A-Za-z_][\w.-]*)\s*=\s*(.*)$/.exec(t);
        if (!m) { bad.push(`line ${i + 1}`); return; }
        pairs.push([m[1], m[2].replace(/^(['"])(.*)\1$/, "$2")]);
      });
      if (!pairs.length) return { error: "No KEY=value lines found." };
      const kind = str(v, "kind");
      const enc = new TextEncoder();
      const doc: Record<string, unknown> = { apiVersion: "v1", kind: kind === "ConfigMap" ? "ConfigMap" : "Secret", metadata: { name: str(v, "name") || "app-env", namespace: str(v, "ns") || "default" } };
      if (kind === "Secret") { doc.type = "Opaque"; doc.data = Object.fromEntries(pairs.map(([k, x]) => [k, b64encode(enc.encode(x))])); }
      else if (kind === "SecretString") { doc.type = "Opaque"; doc.stringData = Object.fromEntries(pairs); }
      else doc.data = Object.fromEntries(pairs);
      const cmd = `kubectl create ${kind === "ConfigMap" ? "configmap" : "secret generic"} ${str(v, "name") || "app-env"} -n ${str(v, "ns") || "default"} --from-env-file=.env`;
      return {
        text: toYaml(doc), ext: "yaml", stats: [["Keys", String(pairs.length)], ["Same as", cmd]],
        note: (bad.length ? `Skipped ${bad.join(", ")}: not KEY=value. ` : "") + (kind === "ConfigMap" ? "" : "Base64 is encoding, not encryption: don't commit this file. Use Sealed Secrets, SOPS or an external secret store (Key Vault) for git."),
      };
    },
  },
  {
    id: "k8s-units", name: "Kubernetes CPU & Memory Units", cat: "devops", keywords: "millicores mi gi mib quantity requests limits resources",
    blurb: "Make sense of 500m, 0.25, 256Mi and 1G. See the value in cores, millicores, MiB, GiB and bytes.",
    fields: [{ id: "in", kind: "text", label: "Quantity", init: "1536Mi", rows: 1, mono: true }],
    run(v) {
      const s = str(v, "in").trim();
      const cpu = /^(\d+(?:\.\d+)?)(m?)$/.exec(s);
      const mem = /^(\d+(?:\.\d+)?)(Ki|Mi|Gi|Ti|k|K|M|G|T)?$/.exec(s);
      if (cpu && (cpu[2] === "m" || Number(cpu[1]) < 128)) {
        const cores = cpu[2] ? Number(cpu[1]) / 1000 : Number(cpu[1]);
        return { stats: [["Cores", fmt(cores)], ["Millicores", `${fmt(cores * 1000, 0)}m`], ["Share of a 4-core node", `${fmt((cores / 4) * 100, 1)}%`]], note: "Read as CPU. 1 = one vCPU / core, 500m = half a core. Plain numbers ≥ 128 are read as memory bytes." };
      }
      if (mem) {
        const bytes = Number(mem[1]) * (mem[2] ? BIN[mem[2]] ?? DEC[mem[2]] : 1);
        return {
          stats: [["Bytes", bytes.toLocaleString("en")], ["MiB (Mi)", fmt(bytes / 2 ** 20)], ["GiB (Gi)", fmt(bytes / 2 ** 30)], ["MB (M)", fmt(bytes / 1e6)], ["GB (G)", fmt(bytes / 1e9)]],
          note: mem[2] && DEC[mem[2]] ? `Careful: ${mem[2]} is decimal (powers of 1000). ${s} is ${fmt(bytes / 2 ** 20)}Mi, a bit less than it looks. Prefer Mi and Gi.` : "Read as memory. Mi/Gi are powers of 1024; M/G are powers of 1000.",
        };
      }
      return { error: "Use a Kubernetes quantity: CPU like 250m or 1.5, memory like 512Mi, 2Gi or 1G." };
    },
  },
  {
    id: "uptime-calculator", name: "SLA / Uptime Calculator", cat: "devops", keywords: "sla slo nines downtime error budget availability",
    blurb: "Type an SLA like 99.9% and see the downtime it allows per day, week, month and year: your error budget.",
    fields: [
      { id: "sla", kind: "text", label: "Availability %", init: "99.9", rows: 1, mono: true },
      { id: "deps", kind: "text", label: "Services in a chain (optional, comma-separated %)", init: "99.95, 99.99", rows: 1, mono: true },
    ],
    run(v) {
      const p = Number(str(v, "sla").replace("%", ""));
      if (!(p > 0 && p <= 100)) return { error: "Enter a percentage between 0 and 100." };
      const down = (1 - p / 100);
      const t = (sec: number) => { sec *= down; return sec < 1 ? `${(sec * 1000).toFixed(0)} ms` : sec < 120 ? `${sec.toFixed(1)} s` : sec < 7200 ? `${(sec / 60).toFixed(1)} min` : sec < 172800 ? `${(sec / 3600).toFixed(2)} h` : `${(sec / 86400).toFixed(2)} days`; };
      const rows = [["Day", 86400], ["Week", 604800], ["Month (30 d)", 2592000], ["Quarter", 7776000], ["Year", 31536000]].map(([k, s]) => [k as string, t(s as number)]);
      const chain = str(v, "deps").split(/[,\s]+/).map((x) => Number(x.replace("%", ""))).filter((x) => x > 0 && x <= 100);
      const stats: [string, string][] = [["Nines", `${(-Math.log10(down || 1e-12)).toFixed(1)}`]];
      if (chain.length) {
        const total = [p, ...chain].reduce((a, x) => a * (x / 100), 1) * 100;
        stats.push(["Your service + chain", `${total.toFixed(4).replace(/0+$/, "")}% (each dependency in series lowers it)`]);
      }
      return { stats, table: { head: ["Period", "Allowed downtime"], rows } };
    },
  },
  {
    id: "http-status", name: "HTTP Status Codes", cat: "devops", keywords: "404 500 502 503 504 error response code meaning",
    blurb: "Look up any HTTP status code: what it means and, for the common errors, where to start looking.",
    fields: [{ id: "q", kind: "text", label: "Code or word", init: "50", rows: 1, placeholder: "e.g. 502, timeout, auth" }],
    run(v) {
      const q = str(v, "q").trim().toLowerCase();
      const rows = HTTP_CODES.filter(([c, n, w]) => !q || c.startsWith(q) || `${n} ${w}`.toLowerCase().includes(q)).map(([c, n, w]) => [c, n, w]);
      return rows.length ? { table: { head: ["Code", "Name", "What it means / where to look"], rows } } : { note: "No code matches." };
    },
  },
  {
    id: "port-lookup", name: "Common Ports", cat: "devops", keywords: "port number tcp udp service firewall nsg security group",
    blurb: "Which service listens on 5432, 6443 or 9090? Search the ports you meet in DevOps work and firewall rules.",
    fields: [{ id: "q", kind: "text", label: "Port or service", init: "", rows: 1, placeholder: "e.g. 6443, postgres, grafana" }],
    run(v) {
      const q = str(v, "q").trim().toLowerCase();
      const rows = PORTS.filter(([p, s, n]) => !q || p === q || p.startsWith(q) || `${s} ${n}`.toLowerCase().includes(q)).map(([p, s, n]) => [p, s, n]);
      return rows.length ? { table: { head: ["Port", "Service", "Notes"], rows } } : { note: "Not in the list. Ports above 1024 are often app-specific: check the app's docs." };
    },
  },
  {
    id: "dns-lookup", name: "DNS Lookup", cat: "devops", button: "Look up", keywords: "dig nslookup a aaaa cname mx txt ns records",
    blurb: "Look up A, AAAA, CNAME, MX, TXT and NS records for a domain, like dig, using Cloudflare's public DNS-over-HTTPS.",
    fields: [
      { id: "name", kind: "text", label: "Domain or URL", init: "github.com", rows: 1, mono: true },
      { id: "type", kind: "select", label: "Record type", init: "A", options: ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SOA", "CAA", "SRV"].map((t) => [t, t] as [string, string]) },
    ],
    async run(v) {
      let name = str(v, "name").trim();
      try { if (/^\w+:\/\//.test(name)) name = new URL(name).hostname; } catch { /* keep as typed */ }
      name = name.replace(/\/.*$/, "");
      if (!/^[a-z0-9_.-]+\.[a-z0-9-]+\.?$/i.test(name)) return { error: "Enter a domain like example.com." };
      try {
        const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${str(v, "type")}`, { headers: { accept: "application/dns-json" } });
        const j = await r.json();
        const STATUS = ["OK", "format error", "server failure", "no such domain (NXDOMAIN)", "not implemented", "refused"];
        const TYPES: Record<number, string> = { 1: "A", 2: "NS", 5: "CNAME", 6: "SOA", 15: "MX", 16: "TXT", 28: "AAAA", 33: "SRV", 257: "CAA" };
        const ans = (j.Answer ?? []) as { name: string; type: number; TTL: number; data: string }[];
        return {
          stats: [["Status", STATUS[j.Status] ?? String(j.Status)], ["DNSSEC validated", j.AD ? "yes" : "no"]],
          table: ans.length ? { head: ["Name", "Type", "TTL", "Value"], rows: ans.map((a) => [a.name, TYPES[a.type] ?? String(a.type), `${a.TTL}s`, a.data]) } : undefined,
          note: ans.length ? `Same as: dig ${name} ${str(v, "type")} +short` : `No ${str(v, "type")} records for ${name}.`,
        };
      } catch { return { error: "The lookup failed. Check your connection and try again." }; }
    },
  },
];
