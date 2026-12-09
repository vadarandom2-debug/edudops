import { commitHash } from "@/lib/journey";
import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import { gitScene } from "./scene";
import { gitExtra, resolveRef, type Rebase, type Stash } from "./git-extra";

export type Files = Record<string, string>;
export type Commit = { id: string; msg: string; parents: string[]; lane: string; files: Files; n: number; author: string };
export type Repo = {
  commits: Record<string, Commit>;
  branches: Record<string, string>;
  head: string;
  index: Files;
  work: Files;
  merging?: { theirs: string; branch: string };
  remotes: Record<string, string>;
  upstream: Record<string, string>;
  remoteUrl?: string;
  seq: number;
  tags?: Record<string, string>;
  rebasing?: Rebase;
  stash?: Stash[];
  popped?: number;
};
export type GitState = { repo: Repo | null; work: Files; last?: string };

export const emptyRepo = (work: Files = {}): Repo => ({
  commits: {}, branches: {}, head: "main", index: {}, work, remotes: {}, upstream: {}, seq: 0, tags: {},
});

// ── helpers ───────────────────────────────────────────
export function isIgnored(work: Files, f: string): boolean {
  const gi = work[".gitignore"];
  if (!gi || f === ".gitignore") return false;
  return gi.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).some((pat) => {
    const p = pat.replace(/^\//, "").replace(/\/$/, "");
    return new RegExp("^" + p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$").test(f);
  });
}
export const tip = (r: Repo) => r.branches[r.head] as string | undefined;
export const treeOf = (r: Repo, id?: string): Files => (id ? { ...r.commits[id].files } : {});
const same = (a: Files, b: Files) => {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
};
export function ancestors(r: Repo, id?: string): Set<string> {
  const seen = new Set<string>();
  const stack = id ? [id] : [];
  while (stack.length) {
    const c = stack.pop()!;
    if (seen.has(c) || !r.commits[c]) continue;
    seen.add(c);
    stack.push(...r.commits[c].parents);
  }
  return seen;
}
export function mergeBase(r: Repo, a: string, b: string): string | undefined {
  const aa = ancestors(r, a);
  const q = [b];
  const seen = new Set<string>();
  while (q.length) {
    const c = q.shift()!;
    if (aa.has(c)) return c;
    if (seen.has(c)) continue;
    seen.add(c);
    q.push(...(r.commits[c]?.parents ?? []));
  }
}
export function newCommit(r: Repo, msg: string, parents: string[], files: Files, author = "you"): Commit {
  r.seq += 1;
  const id = commitHash(`${msg}|${parents.join(",")}|${r.seq}|${Object.keys(files).join()}`);
  const c: Commit = { id, msg, parents, lane: r.head, files: { ...files }, n: r.seq, author };
  r.commits[id] = c;
  return c;
}
export function status(r: Repo) {
  const head = treeOf(r, tip(r));
  const staged: string[] = [], unstaged: string[] = [], untracked: string[] = [];
  for (const f of new Set([...Object.keys(head), ...Object.keys(r.index)])) {
    if (head[f] !== r.index[f]) staged.push(`${f in head ? (f in r.index ? "modified" : "deleted") : "new file"}:   ${f}`);
  }
  for (const f of Object.keys(r.index)) if (r.work[f] !== r.index[f]) unstaged.push(`${f in r.work ? "modified" : "deleted"}:   ${f}`);
  for (const f of Object.keys(r.work)) if (!(f in r.index) && !isIgnored(r.work, f)) untracked.push(f);
  return { staged, unstaged, untracked, clean: !staged.length && !unstaged.length && !untracked.length };
}
const decorate = (r: Repo, id: string) => {
  const refs: string[] = [];
  for (const [b, t] of Object.entries(r.branches)) if (t === id) refs.push(b === r.head ? `HEAD -> ${b}` : b);
  for (const [b, t] of Object.entries(r.remotes)) if (t === id) refs.push(b);
  for (const [b, t] of Object.entries(r.tags ?? {})) if (t === id) refs.push(`tag: ${b}`);
  return refs.length ? ` (${refs.join(", ")})` : "";
};

/** Three-way merge `theirs` into the current branch. Mutates r. */
export function doMerge(r: Repo, theirs: string, label: string): Line[] {
  const ours = tip(r);
  if (!ours) {
    r.branches[r.head] = theirs;
    r.index = treeOf(r, theirs); r.work = treeOf(r, theirs);
    return [L.out(`Fast-forward to ${theirs}`)];
  }
  if (ancestors(r, ours).has(theirs)) return [L.out("Already up to date.")];
  const st = status(r);
  if (st.staged.length || st.unstaged.length) return [L.err("error: your local changes would be overwritten by merge."), L.dim("commit or restore them first")];
  if (ancestors(r, theirs).has(ours)) {
    r.branches[r.head] = theirs;
    r.index = treeOf(r, theirs);
    r.work = { ...treeOf(r, theirs), ...Object.fromEntries(Object.entries(r.work).filter(([f]) => !(f in r.commits[ours].files))) };
    return [L.out(`Updating ${ours}..${theirs}`), L.ok("Fast-forward")];
  }
  const base = treeOf(r, mergeBase(r, ours, theirs));
  const o = treeOf(r, ours), t = treeOf(r, theirs);
  const merged: Files = {};
  const conflicts: string[] = [];
  for (const f of new Set([...Object.keys(base), ...Object.keys(o), ...Object.keys(t)])) {
    const b = base[f], x = o[f], y = t[f];
    let v: string | undefined;
    if (x === y) v = x;
    else if (b === x) v = y;
    else if (b === y) v = x;
    else {
      conflicts.push(f);
      r.work[f] = `<<<<<<< HEAD\n${(x ?? "").trimEnd()}\n=======\n${(y ?? "").trimEnd()}\n>>>>>>> ${label}\n`;
      if (x !== undefined) merged[f] = x;
      continue;
    }
    if (v !== undefined) merged[f] = v;
  }
  r.index = { ...merged };
  for (const f of Object.keys(merged)) if (!conflicts.includes(f)) r.work[f] = merged[f];
  for (const f of Object.keys(r.work)) if (!(f in merged) && !conflicts.includes(f) && f in o) delete r.work[f];
  if (conflicts.length) {
    r.merging = { theirs, branch: label };
    return [
      L.out("Auto-merging " + conflicts.join(", ")),
      ...conflicts.map((f) => L.err(`CONFLICT (content): Merge conflict in ${f}`)),
      L.warn("Automatic merge failed; fix conflicts and then commit the result."),
    ];
  }
  const c = newCommit(r, `Merge branch '${label}' into ${r.head}`, [ours, theirs], merged);
  r.branches[r.head] = c.id;
  return [L.out("Merge made by the 'ort' strategy."), L.ok(`[${r.head} ${c.id}] ${c.msg}`)];
}

/** LCS line diff: changed lines plus one line of context, like a tiny `git diff` hunk */
function lineDiff(a: string, b: string): Line[] {
  const x = a.split("\n").filter(Boolean), y = b.split("\n").filter(Boolean);
  const dp = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const rows: { t: " " | "-" | "+"; s: string }[] = [];
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) { rows.push({ t: " ", s: x[i] }); i++; j++; }
    else if (i < x.length && (j >= y.length || dp[i + 1][j] >= dp[i][j + 1])) rows.push({ t: "-", s: x[i++] });
    else rows.push({ t: "+", s: y[j++] });
  }
  const near = (k: number) => rows.slice(Math.max(0, k - 1), k + 2).some((r) => r.t !== " ");
  return rows.flatMap((r, k) => (r.t === "-" ? [L.red("- " + r.s)] : r.t === "+" ? [L.ok("+ " + r.s)] : near(k) ? [L.dim("  " + r.s)] : []));
}

// ── file commands (tiny shell inside the repo folder) ─
export function fileCmd(work: Files, argv: string[]): Line[] | null {
  const toks = [...argv];
  const ri = toks.findIndex((t) => t === ">" || t === ">>");
  const [cmd, ...args] = toks;
  if (cmd === "echo" && ri > 0) {
    const f = toks[ri + 1];
    if (!f) return [L.err("bash: syntax error")];
    const body = toks.slice(1, ri).join(" ") + "\n";
    work[f] = toks[ri] === ">>" && work[f] !== undefined ? work[f] + body : body;
    return [];
  }
  switch (cmd) {
    case "echo": return [L.out(args.join(" "))];
    case "ls": {
      const names = Object.keys(work).sort().filter((n) => args.includes("-a") || !n.startsWith("."));
      return names.length ? [L.info(names.join("   "))] : [];
    }
    case "cat":
      if (!args[0]) return [L.err("cat: missing file")];
      if (work[args[0]] === undefined) return [L.err(`cat: ${args[0]}: No such file or directory`)];
      return work[args[0]].replace(/\n$/, "").split("\n").map((l) => (/^(<<<<<<<|=======|>>>>>>>)/.test(l) ? L.warn(l) : L.out(l)));
    case "touch": for (const a of args) work[a] ??= ""; return [];
    case "rm":
      for (const a of args) {
        if (work[a] === undefined) return [L.err(`rm: cannot remove '${a}': No such file or directory`)];
        delete work[a];
      }
      return [];
    case "pwd": return [L.out("/home/dev/my-app")];
    default: return null;
  }
}

// ── git commands ──────────────────────────────────────
export function gitCmd(r: Repo, args: string[]): Line[] {
  const [sub, ...rest] = args;
  const has = (f: string) => rest.includes(f);
  const pos = rest.filter((a) => !a.startsWith("-"));
  const ex = gitExtra(r, sub, rest);
  if (ex) return ex;
  switch (sub) {
    case "status": {
      const st = status(r);
      const out: Line[] = [L.out(`On branch ${r.head}`)];
      if (r.upstream[r.head]) out.push(L.dim(`Your branch is tracking '${r.upstream[r.head]}'.`));
      if (!tip(r)) out.push(L.out("No commits yet"));
      if (r.merging) out.push(L.warn("You have unmerged paths. (fix conflicts and run \"git commit\")"));
      if (r.rebasing) out.push(L.warn(`interactive rebase in progress onto ${r.rebasing.onto}: fix conflicts, git add, then git rebase --continue`));
      if (st.staged.length) out.push(L.out("Changes to be committed:"), ...st.staged.map((s) => L.ok("        " + s)));
      if (st.unstaged.length) out.push(L.out("Changes not staged for commit:"), ...st.unstaged.map((s) => L.red("        " + s)));
      if (st.untracked.length) out.push(L.out("Untracked files:"), ...st.untracked.map((s) => L.red("        " + s)));
      if (st.clean) out.push(L.dim("nothing to commit, working tree clean"));
      else if (!st.staged.length) out.push(L.dim('(use "git add <file>" to stage changes)'));
      return out;
    }
    case "add": {
      if (!pos.length && !has("-A")) return [L.err("Nothing specified, nothing added."), L.dim("try: git add <file>  or  git add .")];
      if (pos.includes(".") || has("-A") || has("--all")) {
        r.index = Object.fromEntries(Object.entries(r.work).filter(([f]) => f in r.index || !isIgnored(r.work, f)));
        return [];
      }
      for (const f of pos) {
        if (!(f in r.index) && isIgnored(r.work, f)) return [L.err("The following paths are ignored by one of your .gitignore files:"), L.err(f), L.dim("(that's the point: it stays out of git)")];
        if (f in r.work) r.index[f] = r.work[f];
        else if (f in r.index) delete r.index[f];
        else return [L.err(`fatal: pathspec '${f}' did not match any files`)];
      }
      return [];
    }
    case "commit": {
      const mi = rest.findIndex((a) => a === "-m" || a === "-am");
      if (rest.includes("-am") || has("-a")) for (const f of Object.keys(r.index)) {
        if (f in r.work) r.index[f] = r.work[f]; else delete r.index[f];
      }
      const msg = mi >= 0 ? rest[mi + 1] : undefined;
      if (!msg) return [L.err("error: a commit message is required"), L.dim('try: git commit -m "describe your change"')];
      if (r.merging && Object.values(r.index).some((v) => v.includes("<<<<<<<")))
        return [L.err("error: Committing is not possible because you have unmerged files."), L.dim("edit the file to remove the <<<<<<< ======= >>>>>>> markers, then git add it")];
      const parent = tip(r);
      if (!r.merging && same(r.index, treeOf(r, parent))) return [L.out(`On branch ${r.head}`), L.dim("nothing to commit, working tree clean")];
      const parents = parent ? [parent] : [];
      if (r.merging) parents.push(r.merging.theirs);
      const c = newCommit(r, msg, parents, r.index);
      r.branches[r.head] = c.id;
      r.merging = undefined;
      const changed = Object.keys(r.index).filter((f) => r.index[f] !== treeOf(r, parent)[f]).length;
      return [L.ok(`[${r.head}${parent ? "" : " (root-commit)"} ${c.id}] ${msg}`), L.dim(` ${changed} file${changed === 1 ? "" : "s"} changed`)];
    }
    case "log": {
      const start = pos[0] ? resolveRef(r, pos[0]) : tip(r);
      if (pos[0] && !start) return [L.err(`fatal: ambiguous argument '${pos[0]}': unknown revision`)];
      const ids = [...ancestors(r, start)].map((id) => r.commits[id]).sort((a, b) => b.n - a.n);
      if (!ids.length) return [L.err(`fatal: your current branch '${r.head}' does not have any commits yet`)];
      const graph = has("--graph");
      if (has("--oneline") || graph)
        return ids.map((c) => ({ t: "out", s: `${graph ? (c.parents.length > 1 ? "*-.  " : "*    ") : ""}${c.id}${decorate(r, c.id)} ${c.msg}` }) as Line);
      return ids.flatMap((c) => [L.warn(`commit ${c.id}${decorate(r, c.id)}`), L.dim(`Author: ${c.author}`), L.out(`    ${c.msg}`), L.out("")]);
    }
    case "branch": {
      if (has("-d") || has("-D")) {
        const b = pos[0];
        if (!b || !(b in r.branches)) return [L.err(`error: branch '${b ?? ""}' not found.`)];
        if (b === r.head) return [L.err(`error: Cannot delete branch '${b}' checked out`)];
        if (!has("-D") && !ancestors(r, tip(r)).has(r.branches[b])) return [L.err(`error: The branch '${b}' is not fully merged.`), L.dim(`use -D to force`)];
        delete r.branches[b];
        return [L.out(`Deleted branch ${b}.`)];
      }
      if (!pos.length) {
        const names = Object.keys(r.branches).sort();
        if (has("-a")) names.push(...Object.keys(r.remotes).map((x) => "remotes/" + x));
        return names.map((b) => (b === r.head ? L.ok(`* ${b}`) : L.out(`  ${b}`)));
      }
      if (!tip(r)) return [L.err(`fatal: not a valid object name: '${r.head}'`), L.dim("make your first commit before branching")];
      if (pos[0] in r.branches) return [L.err(`fatal: a branch named '${pos[0]}' already exists`)];
      r.branches[pos[0]] = tip(r)!;
      return [];
    }
    case "switch": case "checkout": {
      const create = has("-c") || has("-b");
      const name = pos[0];
      if (!name) return [L.err(`fatal: missing branch name`)];
      if (create) {
        if (name in r.branches) return [L.err(`fatal: a branch named '${name}' already exists`)];
        if (!tip(r)) { r.head = name; return [L.out(`Switched to a new branch '${name}'`)]; }
        r.branches[name] = tip(r)!;
        r.head = name;
        return [L.out(`Switched to a new branch '${name}'`)];
      }
      if (!(name in r.branches)) {
        const remote = r.remotes[`origin/${name}`];
        if (!remote) return [L.err(`fatal: invalid reference: ${name}`), L.dim(`create it with: git ${sub} ${sub === "switch" ? "-c" : "-b"} ${name}`)];
        r.branches[name] = remote;
        r.upstream[name] = `origin/${name}`;
      }
      if (name === r.head) return [L.out(`Already on '${name}'`)];
      if (r.merging) return [L.err("error: you need to resolve your current merge first")];
      const from = treeOf(r, tip(r)), to = treeOf(r, r.branches[name]);
      const dirty = Object.keys({ ...r.work, ...from }).filter((f) => r.work[f] !== from[f] || r.index[f] !== from[f]);
      const clash = dirty.filter((f) => from[f] !== to[f]);
      if (clash.length) return [L.err("error: Your local changes to the following files would be overwritten:"), ...clash.map((f) => L.err("        " + f)), L.dim("commit or restore them first")];
      const work = { ...to }, index = { ...to };
      for (const f of dirty) {
        if (f in r.work) work[f] = r.work[f]; else delete work[f];
        if (f in r.index) index[f] = r.index[f]; else delete index[f];
      }
      r.work = work; r.index = index; r.head = name;
      return [L.out(`Switched to branch '${name}'`)];
    }
    case "merge": {
      if (has("--abort")) {
        if (!r.merging) return [L.err("fatal: There is no merge to abort")];
        r.merging = undefined; r.index = treeOf(r, tip(r)); r.work = treeOf(r, tip(r));
        return [L.out("Merge aborted.")];
      }
      const b = pos[0];
      const target = b ? r.branches[b] ?? r.remotes[b] : undefined;
      if (!target) return [L.err(`merge: ${b ?? ""} - not something we can merge`)];
      if (b === r.head) return [L.out("Already up to date.")];
      return doMerge(r, target, b!);
    }
    case "diff": {
      const out: Line[] = [];
      const base = has("--staged") ? treeOf(r, tip(r)) : r.index;
      const cmp = has("--staged") ? r.index : r.work;
      for (const f of new Set([...Object.keys(base), ...Object.keys(cmp)])) {
        if (!(f in r.index) && !has("--staged")) continue;
        if (base[f] === cmp[f]) continue;
        out.push(L.info(`diff --git a/${f} b/${f}`));
        out.push(...lineDiff(base[f] ?? "", cmp[f] ?? ""));
      }
      return out;
    }
    case "restore": {
      const f = pos[0];
      if (!f) return [L.err("fatal: you must specify path(s) to restore")];
      if (has("--staged")) { const h = treeOf(r, tip(r)); if (f in h) r.index[f] = h[f]; else delete r.index[f]; }
      else if (f in r.index) r.work[f] = r.index[f];
      else return [L.err(`error: pathspec '${f}' did not match any file(s) known to git`)];
      return [];
    }
    case "rm": {
      const cached = has("--cached");
      if (!pos.length) return [L.err("usage: git rm [--cached] <file>")];
      for (const f of pos) {
        if (!(f in r.index)) return [L.err(`fatal: pathspec '${f}' did not match any files`)];
        delete r.index[f];
        if (!cached) delete r.work[f];
      }
      return pos.map((f) => L.out(`rm '${f}'`));
    }
    case "tag": {
      r.tags ??= {};
      if (has("-d")) { const t = pos[0]; if (!t || !r.tags[t]) return [L.err(`error: tag '${t ?? ""}' not found.`)]; delete r.tags[t]; return [L.out(`Deleted tag '${t}'`)]; }
      const name = rest.find((a, i) => !a.startsWith("-") && rest[i - 1] !== "-m");
      if (!name) return Object.keys(r.tags).sort().map((t) => L.out(t));
      if (r.tags[name]) return [L.err(`fatal: tag '${name}' already exists`)];
      if (!tip(r)) return [L.err("fatal: Failed to resolve 'HEAD' as a valid ref.")];
      r.tags[name] = tip(r)!;
      return [];
    }
    case "--version": case "version": return [L.out("git version 2.47.0")];
    case "help": case undefined:
      return [L.info("init · status · add · commit -m [--amend] · log [ref] --oneline --graph · branch · switch [-c] · merge · diff · restore · rm · tag · stash [pop|list] · reset [--soft|--hard] REF · revert REF · cherry-pick REF · rebase REF [--continue|--abort] · blame FILE")];
    default: return [L.err(`git: '${sub}' is not a git command. See 'git help'.`)];
  }
}

export function initGit(): GitState {
  return { repo: null, work: {} };
}

export function runGit(prev: GitState, line: string): RunResult<GitState> {
  const s: GitState = structuredClone(prev);
  const toks = tokenize(line.trim());
  if (!toks.length) return { state: prev, out: [] };
  if (toks[0] === "clear") return { state: prev, out: [], clear: true };
  const work = s.repo ? s.repo.work : s.work;
  if (toks[0] === "help") return { state: prev, out: [L.info("files: ls · cat · echo \"text\" > file · echo more >> file · touch · rm"), ...gitCmd(emptyRepo(), ["help"])] };
  if (toks[0] !== "git") {
    const res = fileCmd(work, toks);
    if (res) return { state: s, out: res };
    return { state: prev, out: [L.err(`${toks[0]}: command not found`), L.dim("this lab speaks git + a few file commands — type `help`")] };
  }
  if (toks[1] === "init") {
    if (s.repo) return { state: prev, out: [L.dim("Reinitialized existing Git repository in /home/dev/my-app/.git/")] };
    s.repo = emptyRepo(s.work);
    return { state: s, out: [L.ok("Initialized empty Git repository in /home/dev/my-app/.git/")] };
  }
  if (!s.repo) return { state: prev, out: [L.err("fatal: not a git repository (or any of the parent directories): .git"), L.dim("start with: git init")] };
  const out = gitCmd(s.repo, toks.slice(1));
  s.last = toks.slice(0, 2).join(" ");
  return { state: s, out };
}

export const gitPrompt = (s: GitState) => `dev@edudops:~/my-app${s.repo ? ` (${s.repo.head}${s.repo.merging ? "|MERGING" : s.repo.rebasing ? "|REBASE" : ""})` : ""}$`;

export const gitEngine: LabEngine<GitState> = {
  init: initGit,
  run: runGit,
  prompt: gitPrompt,
  scene: (s) => gitScene(s.repo ? [{ repo: s.repo, y: 0, title: "~/my-app  ·  local repository" }] : [], s.repo ? s.repo.work : s.work),
  words: ["git", "init", "status", "add", "commit", "log", "branch", "switch", "checkout", "merge", "diff", "restore", "ls", "cat", "echo", "touch", "rm", "clear", "help"],
};
