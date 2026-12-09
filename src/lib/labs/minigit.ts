import { L, type Line } from "./types";

/** A small single-repo git for the delivery labs: branches, a remote, add/commit/push/revert. */
export type Files = Record<string, string>;
export type Commit = { id: string; msg: string; files: Files; author: string; parent?: string; n: number };
export type MiniGit = {
  commits: Record<string, Commit>;
  branches: Record<string, string>;
  /** what the server (Azure Repos) has */
  remote: Record<string, string>;
  head: string;
  work: Files;
  staged: string[];
  n: number;
};

function hash(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

export function newRepo(files: Files, msg: string, author: string): MiniGit {
  const g: MiniGit = { commits: {}, branches: {}, remote: {}, head: "main", work: { ...files }, staged: [], n: 0 };
  const c = addCommit(g, msg, files, author);
  g.branches.main = c.id;
  g.remote.main = c.id;
  return g;
}

export function addCommit(g: MiniGit, msg: string, files: Files, author: string, parent?: string): Commit {
  g.n += 1;
  const c: Commit = { id: hash(`${g.n}:${msg}:${author}`), msg, files: { ...files }, author, parent, n: g.n };
  g.commits[c.id] = c;
  return c;
}

export const tip = (g: MiniGit, branch = g.head) => g.commits[g.branches[branch]];
export const remoteTree = (g: MiniGit, branch = "main"): Files => g.commits[g.remote[branch]]?.files ?? {};

/** A teammate (or a bot) commits straight to the server and you pull it: both sides move. */
export function teammateCommit(g: MiniGit, msg: string, author: string, change: (f: Files) => void): Line[] {
  const files = { ...remoteTree(g) };
  change(files);
  const c = addCommit(g, msg, files, author, g.remote.main);
  g.remote.main = c.id;
  if (g.head === "main") {
    g.branches.main = c.id;
    for (const [k, v] of Object.entries(files)) if (!g.staged.includes(k)) g.work[k] = v;
    for (const k of Object.keys(g.work)) if (!(k in files) && !g.staged.includes(k)) delete g.work[k];
  }
  return [L.dim(`↓ git pull · ${c.id} ${msg} (${author}) · fast-forward`)];
}

const changed = (g: MiniGit): string[] => {
  const head = tip(g)?.files ?? {};
  return [...new Set([...Object.keys(g.work), ...Object.keys(head)])].filter((f) => g.work[f] !== head[f]).sort();
};

function isAncestor(g: MiniGit, anc: string, of: string): boolean {
  for (let c: Commit | undefined = g.commits[of]; c; c = c.parent ? g.commits[c.parent] : undefined) if (c.id === anc) return true;
  return false;
}

export type GitResult = { out: Line[]; pushed?: string; committed?: boolean };

/** `git …` — returns output plus which branch (if any) reached the server */
export function git(g: MiniGit, args: string[], who = "you", server = "dev.azure.com/rocketpizza"): GitResult {
  const [sub, ...rest] = args;
  const pos = rest.filter((a) => !a.startsWith("-"));
  const head = tip(g);
  switch (sub) {
    case "status": {
      const ch = changed(g);
      const ahead = g.remote[g.head] !== g.branches[g.head];
      const out = [L.out(`On branch ${g.head}`)];
      if (!g.remote[g.head]) out.push(L.dim("Your branch is not on the server yet: git push -u origin " + g.head));
      else if (ahead) out.push(L.warn(`Your branch is ahead of 'origin/${g.head}'. (use "git push" to publish)`));
      else out.push(L.dim(`Your branch is up to date with 'origin/${g.head}'.`));
      const st = ch.filter((f) => g.staged.includes(f)), un = ch.filter((f) => !g.staged.includes(f));
      if (st.length) out.push(L.out("Changes to be committed:"), ...st.map((f) => L.ok(`\t${f in g.work ? (f in (head?.files ?? {}) ? "modified" : "new file") : "deleted"}:   ${f}`)));
      const mod = un.filter((f) => f in (head?.files ?? {})), fresh = un.filter((f) => !(f in (head?.files ?? {})));
      if (mod.length) out.push(L.out("Changes not staged for commit:"), ...mod.map((f) => L.red(`\t${f in g.work ? "modified" : "deleted"}:   ${f}`)));
      if (fresh.length) out.push(L.out("Untracked files:  (git add -A to include them)"), ...fresh.map((f) => L.red(`\t${f}`)));
      if (!ch.length) out.push(L.dim("nothing to commit, working tree clean"));
      return { out };
    }
    case "add": {
      const all = rest.includes("-A") || rest.includes(".") || rest.includes("--all");
      const ch = changed(g);
      const pick = all ? ch : pos.filter((p) => ch.includes(p));
      const bad = all ? [] : pos.filter((p) => !(p in g.work) && !ch.includes(p));
      if (bad.length) return { out: [L.err(`fatal: pathspec '${bad[0]}' did not match any files`)] };
      g.staged = [...new Set([...g.staged, ...pick])];
      return { out: [] };
    }
    case "rm": {
      const f = pos[0];
      if (!f || !(f in g.work)) return { out: [L.err(`fatal: pathspec '${f ?? ""}' did not match any files`)] };
      delete g.work[f];
      g.staged = [...new Set([...g.staged, f])];
      return { out: [L.out(`rm '${f}'`)] };
    }
    case "diff": {
      const ch = changed(g);
      if (!ch.length) return { out: [L.dim("(no changes)")] };
      const out: Line[] = [];
      for (const f of ch) {
        const a = (head?.files[f] ?? "").split("\n"), b = (g.work[f] ?? "").split("\n");
        out.push(L.info(`--- a/${f}`), L.info(`+++ b/${f}`));
        a.filter((l) => l && !b.includes(l)).forEach((l) => out.push(L.red(`-${l}`)));
        b.filter((l) => l && !a.includes(l)).forEach((l) => out.push(L.ok(`+${l}`)));
      }
      return { out };
    }
    case "commit": {
      const mi = rest.findIndex((a) => a === "-m" || a === "-am");
      const msg = mi >= 0 ? rest[mi + 1] : undefined;
      if (!msg) return { out: [L.err('error: add a message: git commit -m "what and why"')] };
      if (rest.includes("-am") || rest.includes("-a")) g.staged = [...new Set([...g.staged, ...changed(g).filter((f) => f in (head?.files ?? {}))])];
      if (!g.staged.length) return { out: [L.err("nothing added to commit (use \"git add FILE\" or \"git commit -am\")")] };
      const files = { ...(head?.files ?? {}) };
      for (const f of g.staged) { if (f in g.work) files[f] = g.work[f]; else delete files[f]; }
      const c = addCommit(g, msg, files, who, head?.id);
      g.branches[g.head] = c.id;
      const n = g.staged.length;
      g.staged = [];
      return { out: [L.out(`[${g.head} ${c.id}] ${msg}`), L.dim(` ${n} file${n > 1 ? "s" : ""} changed`)], committed: true };
    }
    case "push": {
      const b = pos[1] ?? g.head;
      const local = g.branches[b];
      if (!local) return { out: [L.err(`error: src refspec ${b} does not match any`)] };
      const theirs = g.remote[b];
      if (theirs === local) return { out: [L.dim("Everything up-to-date")] };
      if (theirs && !isAncestor(g, theirs, local)) return { out: [L.err(`! [rejected]  ${b} -> ${b} (fetch first)`), L.dim("someone pushed before you: git pull, then push again")] };
      g.remote[b] = local;
      return { out: [L.dim(`To ${server}`), L.ok(theirs ? `   ${theirs}..${local}  ${b} -> ${b}` : ` * [new branch]      ${b} -> ${b}`)], pushed: b };
    }
    case "pull": case "fetch": {
      const r = g.remote[g.head];
      if (!r || r === g.branches[g.head]) return { out: [L.dim("Already up to date.")] };
      g.branches[g.head] = r;
      g.work = { ...g.commits[r].files };
      return { out: [L.ok(`Fast-forward to ${r}`)] };
    }
    case "log": {
      const out: Line[] = [];
      for (let c: Commit | undefined = head; c && out.length < 8; c = c.parent ? g.commits[c.parent] : undefined) {
        const refs = [g.branches[g.head] === c.id ? `HEAD -> ${g.head}` : "", ...Object.entries(g.remote).filter(([, id]) => id === c!.id).map(([b]) => `origin/${b}`)].filter(Boolean);
        out.push(L.out(`${c.id}${refs.length ? ` (${refs.join(", ")})` : ""} ${c.msg}${rest.includes("--oneline") ? "" : `  · ${c.author}`}`));
      }
      return { out };
    }
    case "revert": {
      if (!head?.parent) return { out: [L.err("error: nothing to revert")] };
      const parent = g.commits[head.parent];
      const c = addCommit(g, `Revert "${head.msg}"`, parent.files, who, head.id);
      g.branches[g.head] = c.id;
      g.work = { ...parent.files };
      g.staged = [];
      return { out: [L.out(`[${g.head} ${c.id}] Revert "${head.msg}"`), L.dim("a NEW commit that undoes the last one; history stays honest")], committed: true };
    }
    case "switch": case "checkout": {
      const create = rest.includes("-c") || rest.includes("-b");
      const b = pos[0];
      if (!b) return { out: [L.err(`usage: git ${sub} ${sub === "switch" ? "-c" : "-b"} BRANCH`)] };
      if (create) {
        if (g.branches[b]) return { out: [L.err(`fatal: a branch named '${b}' already exists`)] };
        g.branches[b] = g.branches[g.head];
      } else if (!g.branches[b]) {
        if (!g.remote[b]) return { out: [L.err(`error: pathspec '${b}' did not match any branch`)] };
        g.branches[b] = g.remote[b];
      }
      if (changed(g).length && !create) return { out: [L.err("error: your local changes would be overwritten; commit them first")] };
      g.head = b;
      if (!create) g.work = { ...tip(g).files };
      return { out: [L.out(create ? `Switched to a new branch '${b}'` : `Switched to branch '${b}'`)] };
    }
    case "branch": return { out: Object.keys(g.branches).map((b) => (b === g.head ? L.ok(`* ${b}`) : L.out(`  ${b}`))) };
    default:
      return { out: [L.info("git status · add FILE · rm FILE · diff · commit -m \"msg\" / -am · push · pull · log --oneline · revert HEAD · switch -c BRANCH")] };
  }
}

/** `ls`, `ls DIR`, `cat`, `sed -i 's/a/b/' FILE` on the working tree */
export function files(g: MiniGit, toks: string[], repo = "repo"): Line[] | null {
  const [cmd, ...args] = toks;
  if (cmd === "ls") {
    const arg = args.find((a) => !a.startsWith("-"));
    const dir = arg ? arg.replace(/^\.\/?/, "").replace(/\/?$/, "/") : "";
    const prefix = dir === "/" ? "" : dir;
    const names = [...new Set(Object.keys(g.work).filter((f) => f.startsWith(prefix)).map((f) => { const rest = f.slice(prefix.length); const i = rest.indexOf("/"); return i >= 0 ? rest.slice(0, i + 1) : rest; }))].sort();
    if (!names.length) return [L.err(`ls: cannot access '${args[0]}': No such file or directory`)];
    return [L.info(names.join("   "))];
  }
  if (cmd === "cat") {
    const f = args[0]?.replace(/^\.\//, "");
    if (!f) return [L.err("cat: missing file")];
    if (g.work[f] === undefined) return [L.err(`cat: ${f}: No such file or directory`)];
    return g.work[f].replace(/\n$/, "").split("\n").map((l) => (/^\s*#/.test(l) ? L.dim(l) : L.out(l)));
  }
  if (cmd === "sed") {
    const rest = args.filter((t) => t !== "-i");
    const [expr, f0] = rest;
    const f = f0?.replace(/^\.\//, "");
    const m = expr?.match(/^s(.)(.*?)\1(.*?)\1g?$/);
    if (!args.includes("-i") || !m || !f) return [L.err("usage: sed -i 's/old/new/' FILE")];
    if (g.work[f] === undefined) return [L.err(`sed: can't read ${f}: No such file or directory`)];
    if (!g.work[f].includes(m[2])) return [L.warn(`(nothing in ${f} matched '${m[2]}', file unchanged)`)];
    g.work[f] = g.work[f].split(m[2]).join(m[3].replace(/\\n/g, "\n"));
    return [L.dim(`✎ edited ${f} · check it with: git diff`)];
  }
  if (cmd === "pwd") return [L.out(`/home/you/${repo}`)];
  return null;
}
