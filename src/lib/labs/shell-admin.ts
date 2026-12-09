import { L, type Line } from "./types";
import { canWrite, file, getNode, groupOf, ownerOf, resolvePath, split, whoIs, type Ctx, type FDir, type FNode, type Res, type ShellState } from "./shell";

/** regenerate /etc/passwd and /etc/group from the user table */
export function syncEtc(s: ShellState) {
  const etc = getNode(s.root, "/etc");
  if (!s.users || !etc || etc.type !== "dir") return;
  const users = Object.entries(s.users).sort((a, b) => a[1].uid - b[1].uid);
  etc.children.passwd = { ...file(users.map(([n, u]) => `${n}:x:${u.uid}:${u.uid}::${n === "root" ? "/root" : "/home/" + n}:${u.shell}`).join("\n") + "\n"), owner: "root", group: "root" };
  const groups = Object.entries(s.groups ?? {}).sort((a, b) => a[1] - b[1]);
  etc.children.group = { ...file(groups.map(([g, id]) => `${g}:x:${id}:${users.filter(([n, u]) => n !== g && u.groups.includes(g)).map(([n]) => n).join(",")}`).join("\n") + "\n"), owner: "root", group: "root" };
}

const KNOWN = ["ls", "cat", "grep", "bash", "tar", "awk", "cut", "sort", "uniq", "chmod", "chown", "crontab", "apt", "sudo", "ssh", "curl"];
const PKGS: Record<string, string> = { htop: "interactive process viewer", tree: "list directories as a tree", jq: "JSON processor", nginx: "web server", curl: "transfer URLs", git: "version control" };

/** "0 2 * * *" → "every day at 02:00" (common shapes only) */
export function describeCron(spec: string): string {
  const [mi, h, dom, mon, dow] = spec.split(/\s+/);
  const at = /^\d+$/.test(h) && /^\d+$/.test(mi) ? `at ${h.padStart(2, "0")}:${mi.padStart(2, "0")}` : mi.startsWith("*/") ? `every ${mi.slice(2)} minutes` : `minute ${mi}, hour ${h}`;
  const day = dow !== "*" ? `on weekday ${dow}` : dom !== "*" ? `on day ${dom} of the month` : "every day";
  return `${day} ${at}${mon !== "*" ? ` in month ${mon}` : ""}`;
}

/** cut/awk field splitting */
const fields = (line: string, delim?: string) => (delim === undefined ? line.trim().split(/\s+/) : line.split(delim));

export function adminCmd(ctx: Ctx, cmd: string, rawArgs: string[], flags: string, args: string[]): Res | null {
  const { s } = ctx;
  const me = whoIs(ctx);
  const isRoot = me === "root";
  const abs = (p?: string) => resolvePath(s.cwd, s.home, p);
  const text = (lines: string[]): Res => ({ out: lines.map(L.out), stdout: lines.join("\n") });
  const fail = (m: string): Res => ({ out: [L.err(`${cmd}: ${m}`)] });
  const needRoot = (): Res => ({ out: [L.err(`${cmd}: Permission denied (are you root?)`), L.dim(`hint: admin commands need sudo →  sudo ${[cmd, ...rawArgs].join(" ")}`)] });
  const input = (p?: string): string | Res => {
    if (!p) return ctx.stdin ?? "";
    const n = getNode(s.root, abs(p));
    if (!n || n.type !== "file") return fail(`${p}: No such file or directory`);
    return n.content;
  };
  const users = (s.users ??= {});
  const groups = (s.groups ??= {});

  switch (cmd) {
    case "id": case "groups": {
      const who = args[0] ?? me;
      const u = users[who];
      if (!u) return fail(`'${who}': no such user`);
      if (cmd === "groups") return text([`${args[0] ? who + " : " : ""}${u.groups.join(" ")}`]);
      return text([`uid=${u.uid}(${who}) gid=${u.uid}(${who}) groups=${u.groups.map((g) => `${groups[g] ?? "?"}(${g})`).join(",")}`]);
    }
    case "useradd": case "adduser": {
      if (!isRoot) return needRoot();
      const name = args.filter((a) => a !== rawArgs[rawArgs.indexOf("-s") + 1] || !rawArgs.includes("-s")).pop();
      if (!name) return fail("usage: useradd -m [-s /bin/bash] NAME");
      if (users[name]) return fail(`user '${name}' already exists`);
      const uid = Math.max(999, ...Object.values(users).map((u) => u.uid)) + 1;
      groups[name] = uid;
      users[name] = { uid, groups: [name], shell: rawArgs.includes("-s") ? rawArgs[rawArgs.indexOf("-s") + 1] : "/bin/sh" };
      const out: Line[] = [];
      if (flags.includes("m") || cmd === "adduser") {
        const home = getNode(s.root, "/home") as FDir;
        home.children[name] = { type: "dir", mode: "drwxr-x---", children: { ".bashrc": { ...file("alias ll='ls -la'\n"), owner: name, group: name } }, owner: name, group: name };
        out.push(L.dim(`created /home/${name} (owned by ${name})`));
      } else out.push(L.warn(`no home directory created for ${name}: add -m next time (userdel ${name} to start over)`));
      syncEtc(s);
      return { out };
    }
    case "userdel": {
      if (!isRoot) return needRoot();
      if (!users[args[0]] || args[0] === "root") return fail(`user '${args[0] ?? ""}' does not exist`);
      delete users[args[0]];
      syncEtc(s);
      return { out: [] };
    }
    case "groupadd": {
      if (!isRoot) return needRoot();
      if (!args[0]) return fail("usage: groupadd NAME");
      if (groups[args[0]] !== undefined) return fail(`group '${args[0]}' already exists`);
      groups[args[0]] = Math.max(1000, ...Object.values(groups)) + 1;
      syncEtc(s);
      return { out: [] };
    }
    case "usermod": {
      if (!isRoot) return needRoot();
      const [grp, who] = args;
      if (!flags.includes("G") || !grp || !who) return fail("usage: usermod -aG GROUP USER");
      if (!users[who]) return fail(`user '${who}' does not exist`);
      const wanted = grp.split(",");
      const missing = wanted.find((g) => groups[g] === undefined);
      if (missing) return fail(`group '${missing}' does not exist (create it: sudo groupadd ${missing})`);
      if (flags.includes("a")) { users[who].groups = [...new Set([...users[who].groups, ...wanted])]; syncEtc(s); return { out: [] }; }
      const lost = users[who].groups.filter((g) => g !== who && !wanted.includes(g));
      users[who].groups = [who, ...wanted];
      syncEtc(s);
      return { out: lost.length ? [L.warn(`⚠ without -a, ${who} was REMOVED from: ${lost.join(", ")}. Always use -aG to append.`)] : [] };
    }
    case "passwd": return { out: [L.dim("(lab) passwords are typed interactively by the person who owns the account: we skip that here")] };
    case "chown": case "chgrp": {
      if (!isRoot) return needRoot();
      const [spec, ...paths] = args;
      if (!spec || !paths.length) return fail(`usage: ${cmd} ${cmd === "chown" ? "USER[:GROUP]" : "GROUP"} PATH`);
      const [u, g] = cmd === "chgrp" ? [undefined, spec] : spec.split(":");
      if (u && !users[u]) return fail(`invalid user: '${u}'`);
      if (g && groups[g] === undefined) return fail(`invalid group: '${g}'`);
      const apply = (n: FNode) => {
        if (u) n.owner = u;
        if (g) n.group = g;
        if (flags.includes("R") && n.type === "dir") Object.values(n.children).forEach(apply);
      };
      for (const p of paths) {
        const n = getNode(s.root, abs(p));
        if (!n) return fail(`cannot access '${p}': No such file or directory`);
        apply(n);
      }
      return { out: [] };
    }
    case "apt": case "apt-get": {
      const [verb, ...pk] = args;
      if (!isRoot && verb !== "list" && verb !== "search") return { out: [L.err("E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)"), L.dim(`hint: installing software changes the system → sudo ${cmd} ${args.join(" ")}`)] };
      if (verb === "update") { s.aptReady = true; return { out: [L.dim("Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease"), L.dim("Get:2 http://security.ubuntu.com/ubuntu noble-security InRelease [126 kB]"), L.ok("Reading package lists... Done"), L.out("12 packages can be upgraded. Run 'apt list --upgradable' to see them.")] }; }
      if (verb === "upgrade") return { out: [L.ok("12 upgraded, 0 newly installed, 0 to remove.")] };
      if (verb === "install") {
        const names = pk.filter((p) => !p.startsWith("-"));
        if (!names.length) return fail("install needs a package name");
        if (!s.aptReady) return { out: [L.err(`E: Unable to locate package ${names[0]}`), L.dim(`hint: the package index is empty. Refresh it first → sudo ${cmd} update`)] };
        const bad = names.find((n) => !PKGS[n]);
        if (bad) return { out: [L.err(`E: Unable to locate package ${bad}`), L.dim(`known here: ${Object.keys(PKGS).join(", ")}`)] };
        s.pkgs = [...new Set([...(s.pkgs ?? []), ...names])];
        return { out: [L.dim("Reading package lists... Done"), ...names.map((n) => L.out(`Setting up ${n} (${n === "htop" ? "3.3.0" : "1.0"}-1) ... ${PKGS[n]}`)), L.ok(`✓ installed ${names.join(", ")} → /usr/bin`)] };
      }
      if (verb === "remove") { s.pkgs = (s.pkgs ?? []).filter((p) => !pk.includes(p)); return { out: [L.ok(`Removed ${pk.join(", ")}`)] }; }
      if (verb === "list") return text((s.pkgs ?? []).map((p) => `${p}/noble,now amd64 [installed]`));
      return fail(`invalid operation ${verb ?? ""}`);
    }
    case "which": case "whereis": {
      const found = args.filter((a) => KNOWN.includes(a) || s.pkgs?.includes(a));
      if (!found.length) return { out: args.length ? [L.dim(`(no ${args[0]} on PATH: not installed?)`)] : [] };
      return text(found.map((a) => `/usr/bin/${a}`));
    }
    case "ln": {
      if (!flags.includes("s")) return fail("this lab only does symbolic links: ln -s TARGET LINK");
      const [target, link] = args;
      if (!target || !link) return fail("usage: ln -s TARGET LINK_NAME");
      const tAbs = abs(target);
      if (!getNode(s.root, tAbs)) return { out: [L.warn(`(heads up: ${target} doesn't exist yet, so the link dangles)`)] };
      const [pd, name] = split(abs(link));
      const parent = getNode(s.root, pd);
      if (!parent || parent.type !== "dir") return fail(`failed to create symbolic link '${link}': No such file or directory`);
      if (parent.children[name]) return fail(`failed to create symbolic link '${link}': File exists`);
      if (!canWrite(s, pd, me)) return fail(`failed to create symbolic link '${link}': Permission denied`);
      parent.children[name] = { ...file(""), mode: "lrwxrwxrwx", link: tAbs, owner: me, group: me };
      return { out: [] };
    }
    case "tar": {
      let f = flags;
      let rest = args;
      if (!f && /^[cxtzvf]+$/.test(args[0] ?? "")) { f = args[0]; rest = args.slice(1); }
      const ci = rawArgs.indexOf("-C");
      const [archive, ...srcs] = rest.filter((a, i) => !(ci >= 0 && a === rawArgs[ci + 1] && i >= 0));
      if (!f.includes("f") || !archive) return fail("usage: tar -czf ARCHIVE.tar.gz DIR | tar -tzf ARCHIVE | tar -xzf ARCHIVE");
      if (f.includes("c")) {
        if (!srcs.length) return fail("Cowardly refusing to create an empty archive");
        const entries: Record<string, string> = {};
        const walk = (n: FNode, p: string) => { if (n.type === "dir") { entries[p + "/"] = ""; for (const [k, c] of Object.entries(n.children)) walk(c, `${p}/${k}`); } else entries[p] = n.content; };
        for (const src of srcs) {
          const n = getNode(s.root, abs(src));
          if (!n) return fail(`${src}: Cannot stat: No such file or directory`);
          walk(n, src.replace(/^~\//, "").replace(/^\/+/, "").replace(/\/$/, ""));
        }
        const [pd, name] = split(abs(archive));
        const parent = getNode(s.root, pd);
        if (!parent || parent.type !== "dir") return fail(`${archive}: Cannot open: No such file or directory`);
        if (!canWrite(s, pd, me)) return fail(`${archive}: Cannot open: Permission denied`);
        const body = "TAR" + JSON.stringify(entries);
        parent.children[name] = { ...file(body, "-rw-r--r--", Math.max(120, Math.round(body.length * (f.includes("z") ? 0.35 : 1)))), owner: me, group: me };
        return { out: f.includes("v") ? Object.keys(entries).map(L.dim) : [] };
      }
      const a = getNode(s.root, abs(archive));
      if (!a || a.type !== "file" || !a.content.startsWith("TAR")) return fail(`${archive}: Cannot open: not a tar archive`);
      const entries = JSON.parse(a.content.slice(3)) as Record<string, string>;
      if (f.includes("t")) return text(Object.keys(entries));
      if (f.includes("x")) {
        const base = ci >= 0 ? abs(rawArgs[ci + 1]) : s.cwd;
        for (const [p, c] of Object.entries(entries)) {
          const parts = p.replace(/\/$/, "").split("/").filter(Boolean);
          let d = getNode(s.root, base) as FDir;
          if (!d || d.type !== "dir") return fail(`-C ${rawArgs[ci + 1]}: no such directory`);
          parts.forEach((part, i) => {
            const leaf = i === parts.length - 1;
            if (leaf && !p.endsWith("/")) d.children[part] = { ...file(c), owner: me, group: me };
            else { d.children[part] ??= { type: "dir", mode: "drwxr-xr-x", children: {}, owner: me, group: me }; d = d.children[part] as FDir; }
          });
        }
        return { out: [L.ok(`extracted ${Object.keys(entries).length} entries into ${base}`)] };
      }
      return fail("pick one of -c (create), -t (list), -x (extract)");
    }
    case "crontab": {
      if (flags.includes("l")) return s.cron?.length ? text(s.cron) : { out: [L.dim(`no crontab for ${me}`)] };
      if (flags.includes("r")) { s.cron = []; return { out: [] }; }
      if (flags.includes("e")) return { out: [L.dim("(lab) no editor here. Install a line from stdin instead:"), L.info('echo "0 2 * * * /home/dev/backup.sh" | crontab -')] };
      const src = args[0] === "-" || !args[0] ? ctx.stdin ?? "" : input(args[0]);
      if (typeof src !== "string") return src;
      const lines = src.split("\n").map((l) => l.trim()).filter(Boolean);
      if (!lines.length) return fail("nothing on stdin. Try: echo \"0 2 * * * /home/dev/backup.sh\" | crontab -");
      const bad = lines.find((l) => !l.startsWith("#") && !/^(\S+\s+){5}\S/.test(l));
      if (bad) return { out: [L.err(`"-":1: bad minute/hour/day spec: ${bad}`), L.dim("format: MIN HOUR DAY MONTH WEEKDAY COMMAND  e.g. 0 2 * * * /home/dev/backup.sh"), L.err("errors in crontab file, can't install.")] };
      s.cron = lines;
      return { out: [L.ok("crontab: installing new crontab"), ...lines.filter((l) => !l.startsWith("#")).map((l) => L.dim(`  ⏰ ${l.split(/\s+/).slice(5).join(" ")} runs ${describeCron(l.split(/\s+/).slice(0, 5).join(" "))}`))] };
    }
    case "tee": {
      const target = args[0];
      if (!target) return text((ctx.stdin ?? "").split("\n"));
      const tAbs = abs(target);
      const [pd, name] = split(tAbs);
      const parent = getNode(s.root, pd);
      if (!parent || parent.type !== "dir") return fail(`${target}: No such file or directory`);
      if (!canWrite(s, pd, me) && !(parent.children[name] && (isRoot || ownerOf(s, parent.children[name]) === me))) return fail(`${target}: Permission denied`);
      const prev = parent.children[name];
      const body = (ctx.stdin ?? "") + "\n";
      parent.children[name] = { ...file(flags.includes("a") && prev?.type === "file" ? prev.content + body : body, prev?.mode), owner: prev?.owner ?? me, group: prev?.group ?? me };
      return text((ctx.stdin ?? "").split("\n"));
    }
    case "cut": {
      let delim: string | undefined = "\t", spec = "";
      const fileArgs: string[] = [];
      for (let i = 0; i < rawArgs.length; i++) {
        const a = rawArgs[i];
        if (a.startsWith("-d")) { delim = a.length > 2 ? a.slice(2) : rawArgs[++i]; continue; }
        if (a.startsWith("-f")) { spec = a.length > 2 ? a.slice(2) : rawArgs[++i]; continue; }
        fileArgs.push(a);
      }
      if (!spec) return fail("you must specify a list of fields: -f1");
      const src = input(fileArgs[0]);
      if (typeof src !== "string") return src;
      const cols = spec.split(",").map(Number);
      return text(src.split("\n").filter(Boolean).map((l) => cols.map((c) => fields(l, delim)[c - 1] ?? "").join(delim)));
    }
    case "awk": {
      let delim: string | undefined;
      const rest = [...rawArgs];
      const fi = rest.findIndex((a) => a.startsWith("-F"));
      if (fi >= 0) { delim = rest[fi].length > 2 ? rest[fi].slice(2) : rest[fi + 1]; rest.splice(fi, rest[fi].length > 2 ? 1 : 2); }
      const [prog, f] = rest;
      const m = /^\s*(?:(\$\d+)\s*(==|!=|>|<)\s*"?([^"\s{]+)"?|\/([^/]+)\/)?\s*\{\s*print\s+([^}]*)\}\s*$/.exec(prog ?? "");
      if (!m) return fail("this lab knows:  awk '{print $1}'   awk -F: '{print $1, $7}'   awk '$9 == 500 {print $1}'");
      const src = input(f);
      if (typeof src !== "string") return src;
      const outs: string[] = [];
      for (const line of src.split("\n").filter(Boolean)) {
        const fs = fields(line, delim);
        const val = (ref: string) => (ref === "$0" ? line : fs[Number(ref.slice(1)) - 1] ?? "");
        if (m[1]) { const v = val(m[1]); const want = m[3]; if (!(m[2] === "==" ? v === want : m[2] === "!=" ? v !== want : m[2] === ">" ? Number(v) > Number(want) : Number(v) < Number(want))) continue; }
        if (m[4] && !new RegExp(m[4]).test(line)) continue;
        outs.push(m[5].split(",").map((p) => p.trim()).map((p) => (p.startsWith("$") ? val(p) : p.replace(/^"|"$/g, ""))).join(" "));
      }
      return text(outs);
    }
    case "uniq": {
      const src = input(args[0]);
      if (typeof src !== "string") return src;
      const rows: [string, number][] = [];
      for (const l of src.split("\n").filter(Boolean)) { const last = rows[rows.length - 1]; if (last && last[0] === l) last[1]++; else rows.push([l, 1]); }
      return text(rows.map(([l, n]) => (flags.includes("c") ? `${String(n).padStart(7)} ${l}` : l)));
    }
    case "tr": {
      const expand = (set: string) => set.replace(/(.)-(.)/g, (_, a: string, b: string) => Array.from({ length: b.charCodeAt(0) - a.charCodeAt(0) + 1 }, (_, i) => String.fromCharCode(a.charCodeAt(0) + i)).join(""));
      const src = ctx.stdin ?? "";
      if (flags.includes("d")) { const del = expand(args[0] ?? ""); return text(src.split("").filter((c) => !del.includes(c)).join("").split("\n")); }
      const [from, to] = [expand(args[0] ?? ""), expand(args[1] ?? "")];
      return text(src.split("").map((c) => (from.includes(c) ? to[Math.min(from.indexOf(c), to.length - 1)] ?? c : c)).join("").split("\n"));
    }
    case "stat": {
      const n = getNode(s.root, abs(args[0]));
      if (!n) return fail(`cannot stat '${args[0] ?? ""}'`);
      return text([`  File: ${args[0]}`, `Access: (${n.mode})  Uid: (${ownerOf(s, n)})  Gid: (${groupOf(s, n)})`]);
    }
    default:
      return null;
  }
}
