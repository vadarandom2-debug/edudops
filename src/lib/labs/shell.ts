import { L, humanSize, tokenize, type LabEngine, type Line } from "./types";
import { fsScene, type Fx } from "./scene";
import { sysCmd } from "./shell-sys";
import { adminCmd } from "./shell-admin";

export type FDir = { type: "dir"; mode: string; children: Record<string, FNode>; owner?: string; group?: string };
export type FFile = { type: "file"; mode: string; content: string; size?: number; owner?: string; group?: string; link?: string };
export type FNode = FDir | FFile;
export type Proc = { pid: number; user: string; cpu: number; mem: number; cmd: string };
export type ShellState = {
  root: FDir; cwd: string; home: string;
  env: Record<string, string>;
  procs: Proc[];
  svc: Record<string, "active" | "failed" | "inactive">;
  ran?: string;
  /** sysadmin world: enforce ownership + permissions */
  strict?: boolean;
  users?: Record<string, { uid: number; groups: string[]; shell: string }>;
  groups?: Record<string, number>;
  pkgs?: string[];
  aptReady?: boolean;
  cron?: string[];
};

const HOME = "/home/dev";
const dir = (children: Record<string, FNode> = {}, mode = "drwxr-xr-x"): FDir => ({ type: "dir", mode, children });
export const file = (content: string, mode = "-rw-r--r--", size?: number): FFile => ({ type: "file", mode, content, ...(size ? { size } : {}) });

export function initShell(): ShellState {
  return {
    cwd: HOME,
    home: HOME,
    env: { USER: "dev", HOME, SHELL: "/bin/bash", PATH: "/usr/local/bin:/usr/bin:/bin", HOSTNAME: "pizza-prod-01" },
    svc: { "rocket-pizza": "failed", nginx: "active" },
    procs: [
      { pid: 1, user: "root", cpu: 0.0, mem: 0.1, cmd: "/sbin/init" },
      { pid: 412, user: "root", cpu: 0.1, mem: 0.3, cmd: "sshd: dev@pts/0" },
      { pid: 733, user: "www", cpu: 0.4, mem: 1.2, cmd: "nginx: worker process" },
      { pid: 1337, user: "dev", cpu: 99.1, mem: 22.4, cmd: "pizza-oven-worker --retry-forever" },
      { pid: 2048, user: "dev", cpu: 0.0, mem: 0.1, cmd: "-bash" },
    ],
    root: dir({
      etc: dir({
        hostname: file("pizza-prod-01\n"),
        "app.conf": file("# rocket-pizza config\nport=8080\nenv=staging\nreplicas=2\nlog_level=debug\n"),
        nginx: dir({ "nginx.conf": file("server {\n  listen 80;\n  location / { proxy_pass http://localhost:8080; }\n}\n") }),
      }),
      srv: dir({
        "rocket-pizza": dir({
          "server.js": file("const app = require('express')();\napp.get('/health', (_, res) => res.json({ status: 'ok' }));\napp.listen(8080);\n"),
          "menu.json": file('{ "pizzas": ["margherita", "pepperoni", "diavola", "quattro formaggi"] }\n'),
          ".env": file("DB_PASSWORD=pizza-demo-not-real\n"),
        }),
      }),
      var: dir({
        log: dir({
          "app.log": file(
            "21:58:02 INFO  rocket-pizza started on :8080 (env=staging)\n22:03:12 INFO  GET /menu 200 4ms\n22:14:37 WARN  pizza-oven-worker queue depth 1200 and climbing\n22:15:01 ERROR pizza-oven-worker stuck in retry loop (99% CPU)\n22:16:44 ERROR write /var/log/debug.log: no space left on device\n22:17:10 ERROR POST /orders 500: database unreachable from env=staging\n22:17:11 INFO  health check failed (503), service stopped\n",
          ),
          "debug.log": file("DEBUG oven temp=231C\nDEBUG oven temp=231C\nDEBUG oven temp=231C\n… (9.6 GB more of this)\n", "-rw-r--r--", 9.6e9),
          "nginx.log": file('127.0.0.1 "GET /health" 503\n127.0.0.1 "GET /health" 503\n'),
        }),
      }),
      home: dir({
        dev: dir({
          ".bashrc": file("export PS1='\\u@\\h:\\w$ '\nalias ll='ls -la'\n"),
          ".ssh": dir({
            id_ed25519: file("-----BEGIN OPENSSH PRIVATE KEY-----\n(demo key, not real)\n-----END OPENSSH PRIVATE KEY-----\n", "-rw-r--r--"),
            "id_ed25519.pub": file("ssh-ed25519 AAAAC3Nza…demo dev@laptop\n"),
          }, "drwx------"),
          "notes.txt": file("ON-CALL CHECKLIST\n1. read the logs: what broke, when?\n2. check processes and disk\n3. fix config, deploy, restart the service\n4. verify with a health check\n5. harden and clean up\n"),
          projects: dir({
            "deploy.sh": file("#!/bin/bash\n# ships rocket-pizza to $APP_ENV\necho \"🚀 Building rocket-pizza v2.4.1...\"\necho \"📦 Shipping build to $APP_ENV\"\necho \"✅ Deploy complete. Restart the service to load it.\"\n"),
          }),
          tmp: dir({ "cache-01.tmp": file("x"), "cache-02.tmp": file("y"), "core.dump": file("…", "-rw-r--r--", 2.1e6) }),
        }),
      }),
    }),
  };
}

// ── path helpers ─────────────────────────────────────
export function resolvePath(cwd: string, home: string, p = ""): string {
  if (!p || p === "~") return home;
  let base = p.startsWith("/") ? [] : cwd.split("/").filter(Boolean);
  if (p.startsWith("~/")) { base = home.split("/").filter(Boolean); p = p.slice(2); }
  for (const part of p.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") base.pop();
    else base.push(part);
  }
  return "/" + base.join("/");
}
export function getNode(root: FDir, abs: string): FNode | null {
  let n: FNode = root;
  for (const part of abs.split("/").filter(Boolean)) {
    if (n.type === "file" && n.link) { const t = getNode(root, n.link); if (!t) return null; n = t; }
    if (n.type !== "dir" || !n.children[part]) return null;
    n = n.children[part];
  }
  if (n.type === "file" && n.link) return getNode(root, n.link) ?? n;
  return n;
}
export const split = (abs: string): [string, string] => {
  const i = abs.lastIndexOf("/");
  return [abs.slice(0, i) || "/", abs.slice(i + 1)];
};
export const sizeOf = (n: FNode): number => (n.type === "file" ? n.size ?? n.content.length : Object.values(n.children).reduce((s, c) => s + sizeOf(c), 0));
const pretty = (abs: string, home: string) => (abs === home ? "~" : abs.startsWith(home + "/") ? "~" + abs.slice(home.length) : abs);
export const globRe = (g: string) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");

function chmod(mode: string, spec: string): string | null {
  const m = mode.split("");
  if (/^[0-7]{3}$/.test(spec)) {
    spec.split("").forEach((d, gi) => {
      const v = Number(d);
      for (let b = 0; b < 3; b++) m[1 + gi * 3 + b] = v & (4 >> b) ? "rwx"[b] : "-";
    });
    return m.join("");
  }
  const r = /^([ugoa]*)([+-])([rwx]+)$/.exec(spec);
  if (!r) return null;
  const who = r[1] && r[1] !== "a" ? r[1] : "ugo";
  for (const w of who) for (const p of r[3]) m[1 + "ugo".indexOf(w) * 3 + "rwx".indexOf(p)] = r[2] === "+" ? p : "-";
  return m.join("");
}

// ── command runner ───────────────────────────────────
export type Ctx = { s: ShellState; stdin?: string; root?: boolean; user?: string };

export const ownerOf = (s: ShellState, n: FNode) => n.owner ?? (s.strict ? "root" : "dev");
export const groupOf = (s: ShellState, n: FNode) => n.group ?? ownerOf(s, n);
export const whoIs = (ctx: Ctx) => ctx.user ?? (ctx.root ? "root" : ctx.s.env.USER ?? "dev");
/** may `user` create/delete entries inside directory `dirAbs`? (only enforced in strict worlds) */
export function canWrite(s: ShellState, dirAbs: string, user: string): boolean {
  if (!s.strict || user === "root") return true;
  const n = getNode(s.root, dirAbs);
  if (!n) return true;
  const groups = s.users?.[user]?.groups ?? [user];
  const bit = ownerOf(s, n) === user ? n.mode[2] : groups.includes(groupOf(s, n)) ? n.mode[5] : n.mode[8];
  return bit === "w";
}
const stamp = <T extends FNode>(ctx: Ctx, n: T): T => { if (ctx.s.strict) { n.owner = whoIs(ctx); n.group = whoIs(ctx); } return n; };
export type Res = { out: Line[]; stdout?: string };

const HELP = [
  "files     pwd · ls [-la] · cd · tree · mkdir [-p] · touch · cat · echo · cp [-r] · mv · rm [-r] · find",
  "text      head/tail [-n N] · grep [-i -c -v] · wc -l · sort · sed 's/a/b/' [-i]",
  "system    ps aux · top · kill PID · df -h · du -sh · free -h · uptime · systemctl · journalctl -u · curl",
  "env       export K=V · echo $K · env · chmod · ./script.sh · whoami · clear",
  "plumbing  cat file | grep ERROR    echo hi > file    echo more >> file    > file (truncate)",
];

function treeLines(n: FDir, prefix = ""): string[] {
  const names = Object.keys(n.children).sort();
  return names.flatMap((name, i) => {
    const last = i === names.length - 1;
    const c = n.children[name];
    const line = `${prefix}${last ? "└── " : "├── "}${name}${c.type === "dir" ? "/" : ""}`;
    return c.type === "dir" ? [line, ...treeLines(c, prefix + (last ? "    " : "│   "))] : [line];
  });
}

function exec(ctx: Ctx, argv: string[]): Res {
  const { s } = ctx;
  const [cmd, ...rawArgs] = argv;
  const flags = rawArgs.filter((a) => /^-[a-zA-Z]+$/.test(a)).join("").replace(/-/g, "");
  const args = rawArgs.filter((a) => !/^-[a-zA-Z]+$/.test(a));
  const abs = (p?: string) => resolvePath(s.cwd, s.home, p);
  const text = (lines: string[]): Res => ({ out: lines.map(L.out), stdout: lines.join("\n") });
  const fail = (m: string): Res => ({ out: [L.err(`${cmd}: ${m}`)] });
  const denied = (m: string): Res => ({ out: [L.err(`${cmd}: ${m}: Permission denied`), L.dim(whoIs(ctx) === s.env.USER ? `hint: that needs root →  sudo ${argv.join(" ")}` : `${whoIs(ctx)} has no write permission there (check ls -l: owner, group, mode)`)] });
  const readInput = (p?: string): string | Res => {
    if (!p) return ctx.stdin ?? "";
    const n = getNode(s.root, abs(p));
    if (!n) return fail(`${p}: No such file or directory`);
    if (n.type === "dir") return fail(`${p}: Is a directory`);
    return n.content;
  };

  switch (cmd) {
    case "help": return { out: HELP.map(L.info) };
    case "sudo":
      if (rawArgs[0] === "-u") return rawArgs[2] ? (s.users && !s.users[rawArgs[1]] ? fail(`unknown user ${rawArgs[1]}`) : exec({ ...ctx, root: false, user: rawArgs[1] }, rawArgs.slice(2))) : fail("usage: sudo -u USER COMMAND");
      if (rawArgs[0] === "-l") return { out: [L.out(`User ${s.env.USER} may run the following commands on ${s.env.HOSTNAME}:`), L.ok("    (ALL : ALL) ALL")] };
      return rawArgs.length ? exec({ ...ctx, root: true, user: "root" }, rawArgs) : fail("usage: sudo COMMAND");
    case "pwd": return text([s.cwd]);
    case "whoami": return text([whoIs(ctx)]);
    case "hostname": return text([s.env.HOSTNAME ?? "pizza-prod-01"]);
    case "date": return text(["Fri Dec  6 22:31:07 UTC 2026"]);
    case "uname": return text([flags.includes("a") ? "Linux pizza-prod-01 6.8.0-49-generic x86_64 GNU/Linux" : "Linux"]);
    case "echo": return text([args.join(" ")]);
    case "man": return { out: [L.dim(`No manual entry for ${args[0] ?? ""} here. Try: help`)] };
    case "cd": {
      const target = abs(args[0]);
      const n = getNode(s.root, target);
      if (!n) return fail(`${args[0]}: No such file or directory`);
      if (n.type !== "dir") return fail(`${args[0]}: Not a directory`);
      s.cwd = target;
      return { out: [] };
    }
    case "ls": case "ll": {
      const long = flags.includes("l") || cmd === "ll";
      const all = flags.includes("a") || cmd === "ll";
      const targets = args.length ? args : [undefined];
      const out: Line[] = [];
      const plain: string[] = [];
      for (const t of targets) {
        const n = getNode(s.root, abs(t));
        if (!n) return fail(`cannot access '${t}': No such file or directory`);
        if (targets.length > 1) out.push(L.dim(`${t}:`));
        const entries: [string, FNode][] = n.type === "file" ? [[t!, n]] : Object.entries(n.children).sort(([a], [b]) => a.localeCompare(b)).filter(([k]) => all || !k.startsWith("."));
        if (long) {
          if (n.type === "dir") out.push(L.dim(`total ${entries.length}`));
          for (const [k, c] of entries) {
            const sz = c.type === "file" ? sizeOf(c) : 4096;
            if (c.type === "file" && c.link) { out.push(L.info(`${c.mode}  ${ownerOf(s, c).padEnd(5)} ${groupOf(s, c).padEnd(5)} ${"4.0K".padStart(6)}  ${k} -> ${c.link}`)); continue; }
            out.push((c.type === "dir" ? L.info : c.mode[3] === "x" ? L.ok : sz > 1e8 ? L.red : L.out)(`${c.mode}  ${ownerOf(s, c).padEnd(5)} ${groupOf(s, c).padEnd(5)} ${humanSize(sz).padStart(6)}  ${k}${c.type === "dir" ? "/" : c.mode[3] === "x" ? "*" : ""}`));
          }
        } else {
          const shown = entries.map(([k, c]) => (c.type === "dir" ? k + "/" : c.type === "file" && c.link ? k + "@" : c.mode[3] === "x" ? k + "*" : k));
          if (shown.length) out.push(L.info(shown.join("   ")));
        }
        plain.push(...entries.map(([k]) => k));
      }
      return { out, stdout: plain.join("\n") };
    }
    case "tree": {
      const n = getNode(s.root, abs(args[0]));
      if (!n || n.type !== "dir") return fail("not a directory");
      return text([args[0] ?? ".", ...treeLines(n)]);
    }
    case "mkdir": {
      if (!args.length) return fail("missing operand");
      for (const a of args) {
        const parts = abs(a).split("/").filter(Boolean);
        let n: FDir = s.root;
        for (let i = 0; i < parts.length; i++) {
          const last = i === parts.length - 1;
          const c = n.children[parts[i]];
          if (c && c.type === "file") return fail(`cannot create directory '${a}': File exists`);
          if (!c) {
            if (!last && !flags.includes("p")) return fail(`cannot create directory '${a}': No such file or directory (hint: -p)`);
            if (!canWrite(s, "/" + parts.slice(0, i).join("/"), whoIs(ctx))) return denied(`cannot create directory '${a}'`);
            n.children[parts[i]] = stamp(ctx, dir());
          } else if (last && !flags.includes("p")) return fail(`cannot create directory '${a}': File exists`);
          n = n.children[parts[i]] as FDir;
        }
      }
      return { out: [] };
    }
    case "touch": {
      if (!args.length) return fail("missing file operand");
      for (const a of args) {
        const [pd, name] = split(abs(a));
        const p = getNode(s.root, pd);
        if (!p || p.type !== "dir") return fail(`cannot touch '${a}': No such file or directory`);
        if (!p.children[name] && !canWrite(s, pd, whoIs(ctx))) return denied(`cannot touch '${a}'`);
        if (!p.children[name]) p.children[name] = stamp(ctx, file(""));
      }
      return { out: [] };
    }
    case "cat": {
      if (!args.length) return text((ctx.stdin ?? "").split("\n").filter(Boolean));
      const all: string[] = [];
      for (const a of args) {
        const c = readInput(a);
        if (typeof c !== "string") return c;
        all.push(...c.replace(/\n$/, "").split("\n"));
      }
      return { out: all.map((l) => (/\bERROR\b/.test(l) ? L.err(l) : /\bWARN\b/.test(l) ? L.warn(l) : L.out(l))), stdout: all.join("\n") };
    }
    case "head": case "tail": {
      const ni = rawArgs.indexOf("-n");
      const count = ni >= 0 ? Number(rawArgs[ni + 1]) || 10 : Number(rawArgs.find((a) => /^-\d+$/.test(a))?.slice(1)) || 10;
      const fileArg = rawArgs.find((a, i) => a !== "-n" && rawArgs[i - 1] !== "-n" && !a.startsWith("-"));
      const c = readInput(fileArg);
      if (typeof c !== "string") return c;
      const lines = c.replace(/\n$/, "").split("\n");
      return text(cmd === "head" ? lines.slice(0, count) : lines.slice(-count));
    }
    case "grep": {
      const [pat, ...files] = args;
      if (!pat) return fail("usage: grep PATTERN [FILE]");
      const re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags.includes("i") ? "i" : "");
      const hits: string[] = [];
      for (const f of files.length ? files : [undefined]) {
        const c = readInput(f);
        if (typeof c !== "string") return c;
        hits.push(...c.split("\n").filter((l) => l && (flags.includes("v") ? !re.test(l) : re.test(l))).map((l) => (files.length > 1 ? `${f}:${l}` : l)));
      }
      if (flags.includes("c")) return text([String(hits.length)]);
      return { out: hits.map((h) => L.warn(h)), stdout: hits.join("\n") };
    }
    case "wc": {
      const c = readInput(args[0]);
      if (typeof c !== "string") return c;
      const n = c.split("\n").filter(Boolean).length;
      return text([flags.includes("l") ? `${n}${args[0] ? " " + args[0] : ""}` : `${n} ${c.split(/\s+/).filter(Boolean).length} ${c.length}`]);
    }
    case "sort": {
      const c = readInput(args[0]);
      if (typeof c !== "string") return c;
      const lines = c.split("\n").filter(Boolean);
      if (flags.includes("n")) lines.sort((a, b) => (parseFloat(a.trim()) || 0) - (parseFloat(b.trim()) || 0) || a.localeCompare(b));
      else lines.sort();
      return text(flags.includes("r") ? lines.reverse() : lines);
    }
    case "rm": {
      if (!args.length) return fail("missing operand");
      for (const a of args) {
        const target = abs(a);
        const n = getNode(s.root, target);
        if (!n) { if (flags.includes("f")) continue; return fail(`cannot remove '${a}': No such file or directory`); }
        if (n.type === "dir" && !flags.includes("r")) return fail(`cannot remove '${a}': Is a directory (hint: -r)`);
        if (target === "/" || s.cwd === target || s.cwd.startsWith(target + "/")) return fail(`refusing to remove '${a}'`);
        const [pd, name] = split(target);
        if (!canWrite(s, pd, whoIs(ctx))) return denied(`cannot remove '${a}'`);
        delete (getNode(s.root, pd) as FDir).children[name];
      }
      return { out: [] };
    }
    case "cp": case "mv": {
      const [src, dst] = args;
      if (!src || !dst) return fail("missing destination file operand");
      const sAbs = abs(src);
      const n = getNode(s.root, sAbs);
      if (!n) return fail(`cannot stat '${src}': No such file or directory`);
      if (n.type === "dir" && cmd === "cp" && !flags.includes("r")) return fail(`-r not specified; omitting directory '${src}'`);
      let dAbs = abs(dst);
      const d = getNode(s.root, dAbs);
      if (d && d.type === "dir") dAbs = `${dAbs === "/" ? "" : dAbs}/${split(sAbs)[1]}`;
      const [pd, name] = split(dAbs);
      const parent = getNode(s.root, pd);
      if (!parent || parent.type !== "dir") return fail(`cannot create '${dst}': No such file or directory`);
      if (!canWrite(s, pd, whoIs(ctx))) return denied(`cannot create '${dst}'`);
      parent.children[name] = stamp(ctx, structuredClone(n));
      if (cmd === "mv") {
        const [sp, sn] = split(sAbs);
        delete (getNode(s.root, sp) as FDir).children[sn];
      }
      return { out: [] };
    }
    case "chmod": {
      const [spec, ...fs] = args.length >= 2 ? args : rawArgs;
      if (!fs.length) return fail("missing operand");
      for (const f of fs) {
        const n = getNode(s.root, abs(f));
        if (!n) return fail(`cannot access '${f}': No such file or directory`);
        if (s.strict && whoIs(ctx) !== "root" && ownerOf(s, n) !== whoIs(ctx)) return denied(`changing permissions of '${f}'`);
        const m = chmod(n.mode, spec);
        if (!m) return fail(`invalid mode: '${spec}'`);
        n.mode = m;
      }
      return { out: [] };
    }
    case "bash": case "sh": {
      const n = args[0] ? getNode(s.root, abs(args[0])) : null;
      if (!n || n.type !== "file") return fail(`${args[0] ?? ""}: No such file or directory`);
      return runScript(s, n, abs(args[0]));
    }
    default: {
      if (cmd?.startsWith("./") || cmd?.startsWith("/") || cmd?.startsWith("~/")) {
        const n = getNode(s.root, abs(cmd));
        if (!n) return { out: [L.err(`bash: ${cmd}: No such file or directory`)] };
        if (n.type === "dir") return { out: [L.err(`bash: ${cmd}: Is a directory`)] };
        if (n.mode[3] !== "x") return { out: [L.err(`bash: ${cmd}: Permission denied`), L.dim("hint: it needs the execute bit →  chmod +x " + cmd.replace("./", ""))] };
        return runScript(s, n, abs(cmd));
      }
      const sys = sysCmd(ctx, cmd, rawArgs, flags, args) ?? adminCmd(ctx, cmd, rawArgs, flags, args);
      if (sys) return sys;
      return { out: [L.err(`${cmd}: command not found`), L.dim("type `help` to see what this shell knows")] };
    }
  }
}

function runScript(s: ShellState, n: FFile, path: string): Res {
  const needsEnv = n.content.includes("$APP_ENV");
  const lines = n.content.split("\n").filter((l) => l.startsWith("echo ")).map((l) => expandVars(l.slice(5), s.env).replace(/^["']|["']$/g, ""));
  if (needsEnv && !s.env.APP_ENV) return { out: [L.ok(lines[0]), L.err("✗ APP_ENV is not set. Where should I ship this?"), L.dim("hint: export APP_ENV=production")] };
  s.ran = path;
  return { out: lines.map(L.ok), stdout: lines.join("\n") };
}

export function expandVars(line: string, env: Record<string, string>): string {
  let out = "", single = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "'") single = !single;
    if (c === "$" && !single) {
      const m = /^\$(?:\{(\w+)\}|(\w+)|\?)/.exec(line.slice(i));
      if (m) { out += m[0] === "$?" ? "0" : env[m[1] ?? m[2]] ?? ""; i += m[0].length - 1; continue; }
    }
    out += c;
  }
  return out;
}

const GLOB_CMDS = new Set(["ls", "du", "rm", "cat", "cp", "mv", "chmod", "wc", "head", "tail", "grep"]);

export function runShell(prev: ShellState, line: string) {
  const s: ShellState = structuredClone(prev);
  s.ran = undefined;
  const toks = tokenize(expandVars(line.trim(), s.env));
  if (!toks.length) return { state: prev, out: [] as Line[] };
  if (toks[0] === "clear") return { state: s, out: [] as Line[], clear: true };

  // globbing (last path segment only)
  if (GLOB_CMDS.has(toks[0])) {
    for (let i = toks.length - 1; i > 0; i--) {
      const t = toks[i];
      if (!/[*?]/.test(t) || (toks[0] === "grep" && i === toks.findIndex((x, j) => j > 0 && !x.startsWith("-")))) continue;
      const [pd, pat] = split(resolvePath(s.cwd, s.home, t));
      const d = getNode(s.root, pd);
      if (d?.type !== "dir") continue;
      const prefix = t.includes("/") ? t.slice(0, t.lastIndexOf("/") + 1) : "";
      const hits = Object.keys(d.children).filter((k) => !k.startsWith(".") && globRe(pat).test(k)).sort().map((k) => prefix + k);
      if (hits.length) toks.splice(i, 1, ...hits);
    }
  }

  let redirect: { file: string; append: boolean } | null = null;
  const ri = toks.findIndex((t) => t === ">" || t === ">>");
  if (ri >= 0) {
    redirect = { file: toks[ri + 1], append: toks[ri] === ">>" };
    toks.splice(ri, 2);
    if (!redirect.file) return { state: prev, out: [L.err("bash: syntax error near unexpected token `newline'")] };
  }
  const stages: string[][] = [[]];
  for (const t of toks) (t === "|" ? stages.push([]) : stages[stages.length - 1].push(t));
  let stdin: string | undefined;
  let res: Res = { out: [], stdout: "" };
  if (stages[0].length || !redirect) {
    for (const st of stages) {
      if (!st.length) return { state: prev, out: [L.err("bash: syntax error near `|'")] };
      res = exec({ s, stdin }, st);
      if (res.out.some((l) => l.t === "err")) return { state: s, out: res.out };
      stdin = res.stdout ?? "";
    }
  }
  if (redirect) {
    const target = resolvePath(s.cwd, s.home, redirect.file);
    const [pd, name] = split(target);
    const parent = getNode(s.root, pd);
    if (!parent || parent.type !== "dir") return { state: prev, out: [L.err(`bash: ${redirect.file}: No such file or directory`)] };
    const existing = parent.children[name];
    if (existing?.type === "dir") return { state: prev, out: [L.err(`bash: ${redirect.file}: Is a directory`)] };
    if (!canWrite(s, pd, s.env.USER ?? "dev")) return { state: prev, out: [L.err(`bash: ${redirect.file}: Permission denied`), L.dim("sudo can't help a redirect: the shell opens the file as you. Use:  … | sudo tee -a " + redirect.file)] };
    const body = res.stdout ? res.stdout + "\n" : "";
    parent.children[name] = file(redirect.append && existing ? existing.content + body : body, existing?.mode);
    return { state: s, out: [] as Line[] };
  }
  return { state: s, out: res.out };
}

export const shellPrompt = (s: ShellState) => `${s.env.USER ?? "dev"}@${s.env.HOSTNAME ?? "pizza-prod-01"}:${pretty(s.cwd, s.home)}$`;

export const linuxEngine: LabEngine<ShellState> = {
  init: initShell,
  run: (prev, line) => {
    const res = runShell(prev, line);
    const fx: Fx[] = [];
    if (res.state.cwd !== prev.cwd) fx.push({ kind: "travel", from: prev.cwd, to: res.state.cwd, color: "#f59e0b" });
    if (res.state.ran) fx.push({ kind: "burst", at: res.state.ran, color: "#4ade80" });
    for (const p of prev.procs) if (!res.state.procs.some((q) => q.pid === p.pid)) fx.push({ kind: "burst", at: `proc:${p.pid}`, color: "#fb7185" });
    if (prev.svc["rocket-pizza"] !== "active" && res.state.svc["rocket-pizza"] === "active") fx.push({ kind: "burst", at: "svc", color: "#4ade80" });
    for (const k of ["/var/log/debug.log"]) if (getNode(prev.root, k) && sizeOf(getNode(prev.root, k)!) > 1e8 && !(getNode(res.state.root, k) && sizeOf(getNode(res.state.root, k)!) > 1e8)) fx.push({ kind: "burst", at: "/var/log", color: "#f59e0b" });
    return { ...res, fx };
  },
  prompt: shellPrompt,
  scene: fsScene,
  words: ["pwd", "ls", "cd", "tree", "mkdir", "touch", "cat", "echo", "cp", "mv", "rm", "head", "tail", "grep", "wc", "sort", "sed", "find", "chmod", "ps", "aux", "top", "kill", "df", "du", "free", "uptime", "systemctl", "status", "restart", "rocket-pizza", "journalctl", "curl", "localhost:8080/health", "export", "APP_ENV=production", "env", "whoami", "clear", "help", "/var/log/app.log", "/etc/app.conf", "deploy.sh", "notes.txt"],
};
