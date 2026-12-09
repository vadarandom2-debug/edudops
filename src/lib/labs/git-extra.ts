import { L, type Line } from "./types";
import { ancestors, newCommit, status, tip, treeOf, type Files, type Repo } from "./git";

/** In-progress rebase: commits still to replay onto `onto`. */
export type Rebase = { onto: string; todo: string[]; branch: string; orig: string; cur?: string };
export type Stash = { msg: string; work: Files; index: Files; base?: string };

const union = (...fs: Files[]) => new Set(fs.flatMap((f) => Object.keys(f)));
const markers = (ours = "", theirs = "", label: string) => `<<<<<<< HEAD\n${ours.trimEnd()}\n=======\n${theirs.trimEnd()}\n>>>>>>> ${label}\n`;
const isDirty = (r: Repo) => { const st = status(r); return st.staged.length + st.unstaged.length > 0; };

/** HEAD, HEAD~2, HEAD^, branch, origin/main, tag or a (4+ char) commit id prefix */
export function resolveRef(r: Repo, ref = "HEAD"): string | undefined {
  const m = /^(.*?)(?:~(\d*)|(\^+))?$/.exec(ref)!;
  const base = m[1] || "HEAD";
  let n = m[2] !== undefined ? Number(m[2] || 1) : m[3] ? m[3].length : 0;
  let id: string | undefined = base === "HEAD" ? tip(r) : r.branches[base] ?? r.remotes[base] ?? r.tags?.[base] ?? (base.length >= 4 ? Object.keys(r.commits).find((c) => c.startsWith(base)) : undefined);
  while (id && n-- > 0) id = r.commits[id]?.parents[0];
  return id;
}

/** apply the change introduced by commit `id` (vs its first parent) onto `onto` */
function replay(r: Repo, id: string, onto: Files) {
  const c = r.commits[id];
  const parent = treeOf(r, c.parents[0]);
  const next = { ...onto };
  const conflicts: string[] = [];
  for (const f of union(c.files, parent)) {
    if (c.files[f] === parent[f]) continue;
    if (onto[f] === parent[f] || onto[f] === c.files[f]) { if (c.files[f] === undefined) delete next[f]; else next[f] = c.files[f]; }
    else conflicts.push(f);
  }
  return { next, conflicts };
}

/** write a tree into index + work, keeping untracked files */
function checkout(r: Repo, files: Files) {
  const untracked = Object.fromEntries(Object.entries(r.work).filter(([f]) => !(f in r.index)));
  r.index = { ...files };
  r.work = { ...untracked, ...files };
}

function continueRebase(r: Repo): Line[] {
  const rb = r.rebasing!;
  while (rb.todo.length) {
    const id = rb.todo.shift()!;
    const c = r.commits[id];
    const ontoTree = treeOf(r, rb.onto);
    const { next, conflicts } = replay(r, id, ontoTree);
    if (conflicts.length) {
      rb.cur = id;
      r.branches[r.head] = rb.onto;
      checkout(r, next);
      for (const f of conflicts) r.work[f] = r.index[f] = markers(ontoTree[f], c.files[f], `${id} (${c.msg})`);
      return [
        ...conflicts.map((f) => L.err(`CONFLICT (content): Merge conflict in ${f}`)),
        L.warn(`error: could not apply ${id}... ${c.msg}`),
        L.dim("fix the file (remove the <<<<<<< ======= >>>>>>> markers), then: git add <file> && git rebase --continue"),
      ];
    }
    rb.onto = newCommit(r, c.msg, [rb.onto], next, c.author).id;
  }
  r.branches[r.head] = rb.onto;
  checkout(r, treeOf(r, rb.onto));
  r.rebasing = undefined;
  return [L.ok(`Successfully rebased and updated refs/heads/${r.head}.`)];
}

/** Handles the "advanced" git commands. Returns null to fall through to the core ones. */
export function gitExtra(r: Repo, sub: string | undefined, rest: string[]): Line[] | null {
  const has = (...f: string[]) => f.some((x) => rest.includes(x));
  const pos = rest.filter((a, i) => !a.startsWith("-") && !["-m"].includes(rest[i - 1] ?? ""));

  if (r.rebasing && sub === "commit") return [L.err("error: you are in the middle of a rebase"), L.dim("git add <file>, then git rebase --continue (or --abort)")];

  switch (sub) {
    case "commit": {
      if (!has("--amend")) return null;
      const t = tip(r);
      if (!t) return [L.err("fatal: You have nothing to amend.")];
      const c = r.commits[t];
      if (has("-a", "-am")) for (const f of Object.keys(r.index)) { if (f in r.work) r.index[f] = r.work[f]; else delete r.index[f]; }
      const mi = rest.findIndex((a) => a === "-m" || a === "-am");
      const msg = mi >= 0 && rest[mi + 1] ? rest[mi + 1] : c.msg;
      const nc = newCommit(r, msg, c.parents, r.index, c.author);
      r.branches[r.head] = nc.id;
      return [L.ok(`[${r.head} ${nc.id}] ${msg}`), L.dim(` (amended: ${t} was replaced by a brand-new commit ${nc.id})`)];
    }
    case "stash": {
      r.stash ??= [];
      const verb = pos[0] ?? "push";
      if (verb === "list") return r.stash.length ? r.stash.map((x, i) => L.out(`stash@{${i}}: ${x.msg}`)) : [];
      if (verb === "drop") { if (!r.stash.shift()) return [L.err("No stash entries found.")]; return [L.out("Dropped refs/stash@{0}")]; }
      if (verb === "pop" || verb === "apply") {
        const x = r.stash[0];
        if (!x) return [L.err("No stash entries found.")];
        const base = treeOf(r, x.base);
        const clash = [...union(x.work, base)].filter((f) => x.work[f] !== base[f] && r.work[f] !== base[f] && r.work[f] !== x.work[f]);
        if (clash.length) return [L.err(`error: Your local changes to ${clash.join(", ")} would be overwritten`), L.dim("commit or restore them first")];
        for (const f of union(x.work, base)) {
          if (x.work[f] === base[f]) continue;
          if (x.work[f] === undefined) delete r.work[f]; else r.work[f] = x.work[f];
        }
        for (const f of Object.keys(x.index)) if (x.index[f] !== base[f] && f in x.work && !(f in r.index)) r.index[f] = x.index[f];
        if (verb === "pop") { r.stash.shift(); r.popped = (r.popped ?? 0) + 1; }
        return [L.out(`On branch ${r.head}`), L.ok(verb === "pop" ? "Dropped refs/stash@{0}: your changes are back" : "Applied stash@{0}")];
      }
      if (verb !== "push" && verb !== "save") return [L.err(`error: unknown subcommand: ${verb}`)];
      if (!isDirty(r)) return [L.dim("No local changes to save")];
      const t = tip(r);
      r.stash.unshift({ msg: `WIP on ${r.head}: ${t ? `${t} ${r.commits[t].msg}` : "(no commits)"}`, work: { ...r.work }, index: { ...r.index }, base: t });
      checkout(r, treeOf(r, t));
      return [L.ok(`Saved working directory and index state ${r.stash[0].msg}`)];
    }
    case "reset": {
      const mode = has("--hard") ? "hard" : has("--soft") ? "soft" : "mixed";
      const target = resolveRef(r, pos[0] ?? "HEAD");
      if (!target) {
        const f = pos[0]!;
        if (f in r.index || f in r.work) { const h = treeOf(r, tip(r)); if (f in h) r.index[f] = h[f]; else delete r.index[f]; return [L.dim(`Unstaged changes after reset:\nM\t${f}`)]; }
        return [L.err(`fatal: ambiguous argument '${pos[0]}': unknown revision`)];
      }
      r.branches[r.head] = target;
      if (mode !== "soft") r.index = treeOf(r, target);
      if (mode === "hard") checkout(r, treeOf(r, target));
      return [mode === "hard" ? L.out(`HEAD is now at ${target} ${r.commits[target].msg}`) : L.dim(mode === "soft" ? `HEAD moved to ${target}. Your changes are still staged, ready to commit again.` : `HEAD moved to ${target}. Changes kept in your working tree.`)];
    }
    case "revert": case "cherry-pick": {
      const id = resolveRef(r, pos[0]);
      if (!id) return [L.err(`fatal: bad revision '${pos[0] ?? ""}'`)];
      const c = r.commits[id];
      const cur = treeOf(r, tip(r));
      let next: Files, conflicts: string[];
      if (sub === "cherry-pick") {
        if (ancestors(r, tip(r)).has(id)) return [L.dim("The previous cherry-pick is now empty: that commit is already on this branch.")];
        ({ next, conflicts } = replay(r, id, cur));
      } else {
        const parent = treeOf(r, c.parents[0]);
        next = { ...cur }; conflicts = [];
        for (const f of union(c.files, parent)) {
          if (c.files[f] === parent[f]) continue;
          if (cur[f] !== c.files[f]) { conflicts.push(f); continue; }
          if (parent[f] === undefined) delete next[f]; else next[f] = parent[f];
        }
      }
      if (conflicts.length) return [L.err(`error: could not ${sub} ${id}: conflict in ${conflicts.join(", ")}`), L.dim("(this lab keeps it simple: pick a commit that applies cleanly)")];
      const touched = [...union(next, cur)].filter((f) => next[f] !== cur[f]);
      const busy = touched.filter((f) => r.work[f] !== cur[f] || r.index[f] !== cur[f]);
      if (busy.length) return [L.err(`error: your local changes to ${busy.join(", ")} would be overwritten`), L.dim("commit or stash them first")];
      const msg = sub === "revert" ? `Revert "${c.msg}"` : c.msg;
      const nc = newCommit(r, msg, tip(r) ? [tip(r)!] : [], next, sub === "revert" ? "you" : c.author);
      r.branches[r.head] = nc.id;
      for (const f of touched) { if (next[f] === undefined) { delete r.work[f]; delete r.index[f]; } else r.work[f] = r.index[f] = next[f]; }
      return [L.ok(`[${r.head} ${nc.id}] ${msg}`), L.dim(sub === "revert" ? ` undoes ${id} with a new commit: history is kept, nothing rewritten` : ` copied ${id} (by ${c.author}) onto ${r.head} as a new commit`)];
    }
    case "rebase": {
      if (has("--abort")) {
        if (!r.rebasing) return [L.err("fatal: No rebase in progress?")];
        r.branches[r.rebasing.branch] = r.rebasing.orig;
        r.head = r.rebasing.branch;
        r.rebasing = undefined;
        checkout(r, treeOf(r, tip(r)));
        return [L.out("Rebase aborted. Your branch is back where it started.")];
      }
      if (has("--continue")) {
        const rb = r.rebasing;
        if (!rb || !rb.cur) return [L.err("fatal: No rebase in progress?")];
        const bad = Object.entries(r.index).filter(([, v]) => v.includes("<<<<<<<")).map(([f]) => f);
        if (bad.length) return [L.err(`error: ${bad.join(", ")} still has conflict markers (or wasn't re-added)`), L.dim("edit it, then git add " + bad[0])];
        const c = r.commits[rb.cur];
        rb.onto = newCommit(r, c.msg, [rb.onto], r.index, c.author).id;
        rb.cur = undefined;
        return [L.dim(`[detached HEAD ${rb.onto}] ${c.msg}`), ...continueRebase(r)];
      }
      if (r.rebasing) return [L.err("fatal: a rebase is already in progress: --continue or --abort")];
      const onto = resolveRef(r, pos[0]);
      if (!onto) return [L.err(`fatal: invalid upstream '${pos[0] ?? ""}'`), L.dim("try: git rebase upstream/main")];
      if (isDirty(r)) return [L.err("error: cannot rebase: You have unstaged changes."), L.dim("commit or stash them first")];
      const cur = tip(r)!;
      if (ancestors(r, cur).has(onto)) return [L.out(`Current branch ${r.head} is up to date.`)];
      const base = ancestors(r, onto);
      const todo = [...ancestors(r, cur)].filter((id) => !base.has(id)).map((id) => r.commits[id]).filter((c) => c.parents.length <= 1).sort((a, b) => a.n - b.n).map((c) => c.id);
      r.rebasing = { onto, todo, branch: r.head, orig: cur };
      return [L.dim(`replaying ${todo.length} commit${todo.length === 1 ? "" : "s"} on top of ${pos[0]}…`), ...continueRebase(r)];
    }
    case "blame": {
      const f = pos[0];
      const t = tip(r);
      if (!f || !t || r.commits[t].files[f] === undefined) return [L.err(`fatal: no such path '${f ?? ""}' in HEAD`)];
      const chain: string[] = [];
      for (let id: string | undefined = t; id; id = r.commits[id].parents[0]) chain.unshift(id);
      return r.commits[t].files[f].replace(/\n$/, "").split("\n").map((line) => {
        let since = chain[0];
        for (let i = 0; i < chain.length; i++) if ((r.commits[chain[i]].files[f] ?? "").split("\n").includes(line) && !(i > 0 && (r.commits[chain[i - 1]].files[f] ?? "").split("\n").includes(line))) since = chain[i];
        const c = r.commits[since];
        return (c.author === "you" ? L.ok : L.out)(`${c.id} (${c.author.padEnd(6)}) ${line}`);
      });
    }
    default:
      return null;
  }
}
