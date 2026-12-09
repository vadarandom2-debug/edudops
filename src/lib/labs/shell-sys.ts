import { L, humanSize, type Line } from "./types";
import { getNode, globRe, resolvePath, sizeOf, type Ctx, type FDir, type FNode, type Res, type ShellState } from "./shell";

export const DISK_TOTAL = 20e9;
const DISK_BASE = 9.3e9;
export const diskUsed = (s: ShellState) => DISK_BASE + sizeOf(s.root);
export const diskPct = (s: ShellState) => Math.round((diskUsed(s) / DISK_TOTAL) * 100);

/** effective value of a key in /etc/app.conf (last one wins, like most parsers) */
export function confValue(s: ShellState, key: string): string | undefined {
  const n = getNode(s.root, "/etc/app.conf");
  if (!n || n.type !== "file") return undefined;
  let v: string | undefined;
  for (const l of n.content.split("\n")) {
    const m = new RegExp(`^\\s*${key}\\s*=\\s*(\\S+)`).exec(l);
    if (m) v = m[1];
  }
  return v;
}

export function serviceProblems(s: ShellState): string[] {
  const p: string[] = [];
  if (s.procs.some((x) => x.pid === 1337)) p.push("pizza-oven-worker (PID 1337) is pinning the CPU at 99%, health checks time out");
  if (diskPct(s) >= 90) p.push(`write /var/log/rocket-pizza.log: no space left on device (disk ${diskPct(s)}% full)`);
  const env = confValue(s, "env");
  if (env !== "production") p.push(`config env=${env ?? "missing"} → cannot reach the production database`);
  return p;
}

const SVC_ALIASES: Record<string, string> = { "rocket-pizza": "rocket-pizza", "rocket-pizza.service": "rocket-pizza", nginx: "nginx", "nginx.service": "nginx" };

export function sysCmd(ctx: Ctx, cmd: string, rawArgs: string[], flags: string, args: string[]): Res | null {
  const { s } = ctx;
  const abs = (p?: string) => resolvePath(s.cwd, s.home, p);
  const text = (lines: string[]): Res => ({ out: lines.map(L.out), stdout: lines.join("\n") });
  const fail = (m: string): Res => ({ out: [L.err(`${cmd}: ${m}`)] });

  switch (cmd) {
    case "export": {
      if (!args.length) return text(Object.entries(s.env).map(([k, v]) => `declare -x ${k}="${v}"`));
      for (const a of args) {
        const m = /^(\w+)=(.*)$/.exec(a);
        if (!m) return fail(`\`${a}': not a valid identifier (use KEY=value, no spaces around =)`);
        s.env[m[1]] = m[2];
      }
      return { out: [] };
    }
    case "unset": for (const a of args) delete s.env[a]; return { out: [] };
    case "env": case "printenv":
      if (args[0]) return s.env[args[0]] !== undefined ? text([s.env[args[0]]]) : { out: [] };
      return text(Object.entries(s.env).map(([k, v]) => `${k}=${v}`));
    case "ps": case "top": {
      const sorted = cmd === "top" ? [...s.procs].sort((a, b) => b.cpu - a.cpu) : s.procs;
      const head = cmd === "top" ? [L.dim(`top - 22:31:07 up 41 days, load average: ${s.procs.some((p) => p.pid === 1337) ? "3.98, 3.71, 2.20" : "0.31, 0.88, 1.40"}`)] : [];
      return {
        out: [...head, L.dim("USER     PID  %CPU %MEM  COMMAND"), ...sorted.map((p) => (p.cpu > 50 ? L.red : L.out)(`${p.user.padEnd(6)} ${String(p.pid).padStart(5)}  ${p.cpu.toFixed(1).padStart(4)} ${p.mem.toFixed(1).padStart(4)}  ${p.cmd}`))],
        stdout: sorted.map((p) => `${p.user} ${p.pid} ${p.cpu} ${p.mem} ${p.cmd}`).join("\n"),
      };
    }
    case "kill": case "pkill": {
      const target = args[0];
      if (!target) return fail("usage: kill [-9] PID");
      const p = cmd === "pkill" ? s.procs.find((x) => x.cmd.includes(target)) : s.procs.find((x) => String(x.pid) === target);
      if (!p) return fail(`(${target}) - No such process`);
      if (p.pid === 1 || p.user === "root") return fail(`(${p.pid}) - Operation not permitted`);
      if (p.pid === 2048) return fail("(2048) - that's your own shell! Let's not.");
      s.procs = s.procs.filter((x) => x !== p);
      if (p.cmd.startsWith("node server.js")) s.svc["rocket-pizza"] = "failed";
      return { out: [L.dim(`[${p.pid}] ${p.cmd.split(" ")[0]} terminated`)] };
    }
    case "uptime": return text([` 22:31:07 up 41 days,  2 users,  load average: ${s.procs.some((p) => p.pid === 1337) ? "3.98, 3.71, 2.20" : "0.31, 0.88, 1.40"}`]);
    case "free": return { out: [L.dim("               total        used        free"), L.out(`Mem:           7.8G        ${s.procs.some((p) => p.pid === 1337) ? "6.9G        0.9G" : "2.1G        5.7G"}`)] };
    case "df": {
      const used = diskUsed(s), pct = diskPct(s);
      return {
        out: [L.dim("Filesystem      Size  Used Avail Use% Mounted on"), (pct >= 90 ? L.red : L.ok)(`/dev/sda1        20G ${humanSize(used).padStart(5)} ${humanSize(DISK_TOTAL - used).padStart(5)}  ${String(pct).padStart(3)}% /`), L.out("tmpfs           2.0G     0  2.0G    0% /run")],
        stdout: `${pct}%`,
      };
    }
    case "du": {
      const targets = args.length ? args : ["."];
      const rows: Line[] = [];
      for (const t of targets) {
        const n = getNode(s.root, abs(t));
        if (!n) return fail(`cannot access '${t}': No such file or directory`);
        const sz = sizeOf(n);
        rows.push((sz > 1e8 ? L.red : L.out)(`${(flags.includes("h") ? humanSize(sz) : String(Math.ceil(sz / 1024))).padEnd(7)} ${t}`));
      }
      return { out: rows, stdout: rows.map((r) => r.s).join("\n") };
    }
    case "sed": {
      const inPlace = flags.includes("i");
      const [expr, f] = args;
      const m = expr ? /^s(.)(.*?)\1(.*?)\1(g?)$/.exec(expr) : null;
      if (!m) return fail("only the s/old/new/[g] form is supported here");
      const re = new RegExp(m[2].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), m[4] ? "g" : "");
      const src = f ? getNode(s.root, abs(f)) : null;
      const input = f ? (src?.type === "file" ? src.content : null) : ctx.stdin ?? "";
      if (input === null) return fail(`can't read ${f}: No such file or directory`);
      const out = input.split("\n").map((l) => l.replace(re, m[3])).join("\n");
      if (inPlace && src?.type === "file") { src.content = out; return { out: [] }; }
      return text(out.replace(/\n$/, "").split("\n"));
    }
    case "find": {
      const start = rawArgs[0] && !rawArgs[0].startsWith("-") ? rawArgs[0] : ".";
      const ni = rawArgs.indexOf("-name"), ti = rawArgs.indexOf("-type");
      const re = ni >= 0 ? globRe(rawArgs[ni + 1] ?? "*") : null;
      const type = ti >= 0 ? rawArgs[ti + 1] : null;
      const base = abs(start);
      const root = getNode(s.root, base);
      if (!root) return fail(`'${start}': No such file or directory`);
      const hits: string[] = [];
      const walk = (n: FNode, p: string, name: string) => {
        if ((!re || re.test(name)) && (!type || (type === "d") === (n.type === "dir"))) hits.push(p);
        if (n.type === "dir") for (const [k, c] of Object.entries(n.children).sort(([a], [b]) => a.localeCompare(b))) walk(c, `${p === "/" ? "" : p}/${k}`, k);
      };
      walk(root, start === "." ? "." : base, base.split("/").pop() || "/");
      const shown = start === "." ? hits.map((h) => h) : hits;
      return { out: shown.map((h) => (re ? L.warn(h) : L.out(h))), stdout: shown.join("\n") };
    }
    case "systemctl": case "service": {
      let [verb, name] = args;
      if (cmd === "service") [name, verb] = args;
      const svc = SVC_ALIASES[name ?? ""];
      if (!verb) return fail("usage: systemctl status|restart|start|stop SERVICE");
      if (!svc) return { out: [L.err(`Unit ${name ?? ""}.service could not be found.`), L.dim("services on this box: rocket-pizza, nginx")] };
      if (verb === "status") {
        const st = s.svc[svc];
        const desc = svc === "nginx" ? "A high performance web server" : "Rocket Pizza ordering API";
        return {
          out: [
            (st === "active" ? L.ok : L.err)(`● ${svc}.service - ${desc}`),
            L.dim(`     Loaded: loaded (/etc/systemd/system/${svc}.service; enabled)`),
            st === "active" ? L.ok(`     Active: active (running) since Fri 22:41:03 UTC`) : L.err(`     Active: ${st === "failed" ? "failed (Result: exit-code)" : "inactive (dead)"} since Fri 22:17:11 UTC`),
            ...(st === "active" && svc === "rocket-pizza" ? [L.dim("   Main PID: 3001 (node)")] : []),
            ...(st !== "active" ? [L.dim(`   see why:  journalctl -u ${svc}`)] : []),
          ],
        };
      }
      if (verb === "stop") { s.svc[svc] = "inactive"; s.procs = s.procs.filter((p) => !(svc === "rocket-pizza" && p.cmd.startsWith("node"))); return { out: [] }; }
      if (verb === "restart" || verb === "start") {
        if (svc === "nginx") { s.svc.nginx = "active"; return { out: [] }; }
        const probs = serviceProblems(s);
        if (probs.length) {
          s.svc[svc] = "failed";
          return { out: [L.err(`Job for ${svc}.service failed because the control process exited with error code.`), L.dim(`See "systemctl status ${svc}" and "journalctl -u ${svc}" for details.`)] };
        }
        s.svc[svc] = "active";
        if (!s.procs.some((p) => p.cmd.startsWith("node server.js"))) s.procs.splice(3, 0, { pid: 3001, user: "dev", cpu: 2.3, mem: 4.1, cmd: "node server.js (rocket-pizza)" });
        return { out: [L.ok(`● ${svc}.service restarted. Active: active (running)`)] };
      }
      return fail(`unknown verb '${verb}'`);
    }
    case "journalctl": {
      const ui = rawArgs.indexOf("-u");
      const svc = SVC_ALIASES[rawArgs[ui + 1] ?? ""];
      if (ui < 0 || !svc) return { out: [L.dim("usage: journalctl -u rocket-pizza")] };
      if (svc === "nginx") return text(["Dec 06 21:58:00 nginx[733]: started", 'Dec 06 22:17:12 nginx[733]: upstream "localhost:8080" refused connection']);
      if (s.svc[svc] === "active") return { out: [L.dim("Dec 06 22:17:11 systemd[1]: rocket-pizza.service: Failed."), L.ok("Dec 06 22:41:03 systemd[1]: Started Rocket Pizza ordering API.")] };
      const probs = serviceProblems(s);
      return { out: [L.dim("Dec 06 22:17:11 systemd[1]: Starting Rocket Pizza ordering API..."), ...probs.map((p) => L.err(`Dec 06 22:17:11 rocket-pizza[1021]: FATAL ${p}`)), L.err("Dec 06 22:17:11 systemd[1]: rocket-pizza.service: Failed with result 'exit-code'."), ...(probs.length ? [] : [L.dim("(nothing blocking anymore, try a restart)")])] };
    }
    case "curl": case "wget": {
      const url = args.find((a) => !a.startsWith("-")) ?? "";
      const m = /^(?:https?:\/\/)?(localhost|127\.0\.0\.1)(?::(\d+))?(\/\S*)?$/.exec(url);
      if (!m) return fail(url ? `(6) Could not resolve host: ${url.replace(/^https?:\/\//, "").split("/")[0]} (this box is offline)` : "no URL specified");
      const port = m[2] ?? "80";
      const up = s.svc["rocket-pizza"] === "active";
      if (!up) return { out: [L.err(`curl: (7) Failed to connect to localhost port ${port}: Connection refused`)] };
      const path = m[3] ?? "/";
      const body = path.startsWith("/health") ? '{"status":"ok","oven":"🔥 hot","orders":"flowing"}' : path.startsWith("/menu") ? '{"pizzas":["margherita","pepperoni","diavola","quattro formaggi"]}' : '{"name":"rocket-pizza","version":"2.4.1"}';
      return { out: [...(flags.includes("I") || flags.includes("i") ? [L.dim("HTTP/1.1 200 OK"), L.dim("content-type: application/json")] : []), L.ok(body)], stdout: body };
    }
    default:
      return null;
  }
}

export type { FDir };
