import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import type { Fx } from "./scene";
import { gitScene } from "./scene";
import { ancestors, doMerge, emptyRepo, fileCmd, gitCmd, newCommit, treeOf, type Repo } from "./git";

export type PR = { n: number; title: string; body: string; head: string; base: string; state: "open" | "merged"; approved: boolean; checked: boolean; ci?: "pass" | "fail" };
export type Issue = { n: number; title: string; body: string; labels: string[]; state: "open" | "closed"; assignee?: string };
export type Run = { name: string; ref: string; ok: boolean };
export type HubState = { local: Repo | null; remote: Repo; prs: PR[]; issues: Issue[]; releases: string[]; runs: Run[] };

export const REPO = "edudops/rocket-pizza";
export const URL = `https://github.com/${REPO}.git`;

export function initHub(): HubState {
  const remote = emptyRepo();
  const c1 = newCommit(remote, "Initial commit", [], { "README.md": "# rocket-pizza 🍕\nOrder pizza at the speed of light.\n", "server.js": "app.listen(8080)\n" }, "maya");
  remote.branches.main = c1.id;
  const c2 = newCommit(remote, "Add CI workflow", [c1.id], { ...c1.files, "ci.yml": "on: [push, pull_request]\njobs: [build, test, docs-check]\n" }, "maya");
  remote.branches.main = c2.id;
  const c3 = newCommit(remote, "Add menu endpoint", [c2.id], { ...c2.files, "menu.json": '["margherita","pepperoni"]\n' }, "arjun");
  remote.branches.main = c3.id;
  return {
    local: null, remote, prs: [], releases: [], runs: [{ name: "CI", ref: "main", ok: true }],
    issues: [
      { n: 7, title: "README doesn't explain how to deploy", body: "New folks keep asking how deploys work. Add a Deploy section to README.md.", labels: ["docs", "good first issue"], state: "open", assignee: "you" },
      { n: 8, title: "Pepperoni emoji renders twice on iOS", body: "🍕🍕 instead of 🍕", labels: ["bug"], state: "open" },
      { n: 9, title: "Add a gluten-free badge to the menu", body: "Customers asked for it.", labels: ["enhancement"], state: "open" },
    ],
  };
}

/** copy commits reachable from `id` in `from` into `to`; returns ids that were new */
export function copyCommits(from: Repo, to: Repo, id: string): string[] {
  const added: string[] = [];
  for (const c of ancestors(from, id)) if (!to.commits[c]) { to.commits[c] = structuredClone(from.commits[c]); added.push(c); }
  to.seq = from.seq = Math.max(to.seq, from.seq);
  return added.sort((a, b) => to.commits[a].n - to.commits[b].n);
}

function fetch(s: HubState): { out: Line[]; fx: Fx[] } {
  const r = s.local!;
  const out: Line[] = [], fx: Fx[] = [];
  for (const [b, id] of Object.entries(s.remote.branches)) {
    copyCommits(s.remote, r, id).forEach((c) => fx.push({ kind: "travel", from: `R:${c}`, to: `L:${c}`, color: "#22d3ee" }));
    const before = r.remotes[`origin/${b}`];
    if (before !== id) out.push(L.dim(`   ${before ? `${before}..${id}` : " * [new branch]"}  ${b} -> origin/${b}`));
    r.remotes[`origin/${b}`] = id;
  }
  for (const k of Object.keys(r.remotes)) if (!(k.slice(7) in s.remote.branches)) delete r.remotes[k];
  if (out.length) out.unshift(L.dim(`From github.com:${REPO}`));
  return { out, fx };
}

const closes = (text: string) => [...text.matchAll(/\b(?:fix(?:es|ed)?|close[sd]?|resolve[sd]?)\s+#(\d+)/gi)].map((m) => Number(m[1]));

function ciResult(s: HubState, pr: PR): { ok: boolean; lines: Line[] } {
  const tree = treeOf(s.remote, s.remote.branches[pr.head]);
  const readme = tree["README.md"] ?? "";
  const leaked = Object.keys(tree).filter((f) => /^\.env/.test(f));
  const docsOk = /rollback|roll back/i.test(readme);
  const lines: Line[] = [L.ok("✓  build        1m 12s"), L.ok("✓  test         48s")];
  if (leaked.length) lines.push(L.err(`✗  secret-scan  ${leaked.join(", ")} contains a credential! remove it: git rm --cached ${leaked[0]}`));
  lines.push(docsOk ? L.ok("✓  docs-check   9s") : L.err("✗  docs-check   README: every deploy guide must explain how to roll back (expected the word 'rollback')"));
  return { ok: docsOk && !leaked.length, lines };
}

function gh(s: HubState, args: string[]): { out: Line[]; fx?: Fx[] } {
  const [area, verb, ...rest] = args;
  const flag = (...f: string[]) => { const i = rest.findIndex((a) => f.includes(a)); return i >= 0 ? rest[i + 1] : undefined; };
  const num = Number(rest.find((a) => /^#?\d+$/.test(a))?.replace("#", "")) || undefined;
  const r = s.local;
  if (area === "auth") return { out: [L.ok("✓ Logged in to github.com as you (simulated)")] };
  if (area === "repo" && verb === "view") return { out: [L.out(REPO), L.dim("Order pizza at the speed of light. · ⭐ 128 · 3 open issues")] };
  if (area === "issue") {
    switch (verb) {
      case "list": {
        const open = s.issues.filter((i) => (rest.includes("--state") ? true : i.state === "open"));
        if (!open.length) return { out: [L.dim("no open issues 🎉")] };
        return { out: [L.dim(`Showing ${open.length} issues in ${REPO}`), ...open.map((i) => (i.state === "open" ? L.out : L.dim)(`#${i.n}  ${i.title}  [${i.labels.join(", ")}]${i.assignee ? "  → @" + i.assignee : ""}${i.state === "closed" ? "  CLOSED" : ""}`))] };
      }
      case "view": {
        const i = s.issues.find((x) => x.n === num);
        if (!i) return { out: [L.err(`issue #${num ?? "?"} not found`)] };
        return { out: [L.info(`${i.title} #${i.n}`), L.dim(`${i.state.toUpperCase()} · labels: ${i.labels.join(", ")}${i.assignee ? " · assignee: @" + i.assignee : ""}`), L.out(""), L.out(i.body), ...(i.n === 7 ? [L.out(""), L.dim("💬 @maya: Bonus points if the guide says how to roll back.")] : [])] };
      }
      case "create": {
        const n = Math.max(...s.issues.map((i) => i.n)) + 1;
        s.issues.push({ n, title: flag("--title", "-t") ?? "Untitled", body: flag("--body", "-b") ?? "", labels: [], state: "open" });
        return { out: [L.ok(`https://github.com/${REPO}/issues/${n}`)] };
      }
      case "close": {
        const i = s.issues.find((x) => x.n === num);
        if (!i) return { out: [L.err("issue not found")] };
        i.state = "closed";
        return { out: [L.ok(`✓ Closed issue #${i.n} (${i.title})`)] };
      }
      default: return { out: [L.info("gh issue list · gh issue view 7 · gh issue create --title … · gh issue close 7")] };
    }
  }
  if (area === "run") {
    if (!s.runs.length) return { out: [L.dim("no runs yet")] };
    return { out: [L.dim("STATUS  WORKFLOW   BRANCH/TAG"), ...[...s.runs].reverse().map((x) => (x.ok ? L.ok : L.red)(`${x.ok ? "✓" : "✗"}       ${x.name.padEnd(10)} ${x.ref}`))] };
  }
  if (area === "release") {
    if (verb === "list") return { out: s.releases.length ? s.releases.map((t, i) => L.out(`${t}${i === s.releases.length - 1 ? "  Latest" : ""}`)) : [L.dim("no releases")] };
    if (verb !== "create") return { out: [L.info('gh release create v1.0.0 --notes "…" · gh release list')] };
    const tag = rest.find((a) => !a.startsWith("-") && !["--notes", "-n", "--title", "-t"].includes(rest[rest.indexOf(a) - 1] ?? ""));
    if (!tag) return { out: [L.err("tag required: gh release create v1.0.0")] };
    if (!s.remote.tags?.[tag]) return { out: [L.err(`tag ${tag} doesn't exist on GitHub yet`), L.dim(`git tag ${tag}  then  git push origin ${tag}`)] };
    if (s.releases.includes(tag)) return { out: [L.err(`release ${tag} already exists`)] };
    s.releases.push(tag);
    s.runs.push({ name: "Deploy", ref: tag, ok: true });
    return {
      out: [L.ok(`✓ Release ${tag} published: https://github.com/${REPO}/releases/tag/${tag}`), L.dim("⚙  GitHub Actions: deploy workflow triggered by release"), L.ok("✓  build → test → deploy:production   2m 03s"), L.ok("🍕 rocket-pizza " + tag + " is live!")],
      fx: [{ kind: "burst", at: `R:${s.remote.tags[tag]}`, color: "#f59e0b" }],
    };
  }
  if (area !== "pr") return { out: [L.info("gh issue … · gh pr … · gh run list · gh release create …")] };
  if (!r) return { out: [L.err("no git remotes found: clone the repo first")] };
  const find = () => (num ? s.prs.find((p) => p.n === num) : s.prs.find((p) => p.head === r.head && p.state === "open") ?? [...s.prs].reverse().find((p) => p.state === "open"));
  switch (verb) {
    case "create": {
      const head = flag("--head", "-H") ?? r.head;
      const base = flag("--base", "-B") ?? "main";
      if (head === base) return { out: [L.err(`pull request create failed: head branch "${head}" is the same as base`), L.dim("work on a branch: git switch -c …")] };
      if (!s.remote.branches[head]) return { out: [L.err("aborted: you must first push the current branch to a remote"), L.dim(`git push -u origin ${head}`)] };
      if (s.prs.some((p) => p.head === head && p.state === "open")) return { out: [L.err(`a pull request for branch "${head}" already exists`)] };
      const pr: PR = { n: 10 + s.prs.length, title: flag("--title", "-t") ?? r.commits[r.branches[head]]?.msg ?? head, body: flag("--body", "-b") ?? "", head, base, state: "open", approved: false, checked: false };
      s.prs.push(pr);
      s.runs.push({ name: "CI", ref: head, ok: ciResult(s, pr).ok });
      return { out: [L.dim(`Creating pull request for ${head} into ${base} in ${REPO}`), L.ok(`https://github.com/${REPO}/pull/${pr.n}`), L.dim("⚙  CI started: build · test · secret-scan · docs-check")] };
    }
    case "list": case "status":
      if (!s.prs.length) return { out: [L.dim(`no pull requests in ${REPO}`)] };
      return { out: s.prs.map((p) => (p.state === "open" ? L.ok : L.dim)(`#${p.n}  ${p.title}  ${p.head} → ${p.base}  ${p.state.toUpperCase()}${p.ci ? (p.ci === "pass" ? " · ✓ CI" : " · ✗ CI") : ""}${p.approved ? " · approved" : ""}`)) };
    case "view": {
      const p = find();
      if (!p) return { out: [L.err("no pull request found")] };
      return { out: [L.info(`${p.title} #${p.n}`), L.dim(`${p.state} · you want to merge ${p.head} into ${p.base}`), ...(p.body ? [L.out(p.body)] : []), L.out(`Checks:  ${p.ci === "pass" ? "✓ all passing" : p.ci === "fail" ? "✗ failing (gh pr checks)" : "not looked at yet: gh pr checks"}`), L.out(`Review:  ${p.approved ? "✓ approved by @maya" : "review required"}`)] };
    }
    case "checks": {
      const p = find();
      if (!p) return { out: [L.err("no open pull request for this branch")] };
      const res = ciResult(s, p);
      p.ci = res.ok ? "pass" : "fail";
      p.checked = res.ok;
      s.runs.push({ name: "CI", ref: p.head, ok: res.ok });
      return { out: [...res.lines, res.ok ? L.ok("All checks were successful") : L.err("Some checks were not successful. Fix them, commit, and push again.")] };
    }
    case "review": {
      const p = find();
      if (!p || p.state !== "open") return { out: [L.err("no open pull request to review")] };
      if (!rest.some((a) => ["--approve", "-a"].includes(a))) return { out: [L.err("pick one: --approve, --comment or --request-changes")] };
      if (p.ci !== "pass") return { out: [L.dim("(@maya reviews here: you can't approve your own PR on real GitHub)"), L.warn(`💬 @maya: I'll approve once CI is green. Run gh pr checks.`)] };
      p.approved = true;
      return { out: [L.dim("(@maya reviews here: you can't approve your own PR on real GitHub)"), L.ok(`✓ @maya approved pull request #${p.n}: "Clean docs, love the rollback note 🍕"`)] };
    }
    case "merge": {
      const p = find();
      if (!p || p.state !== "open") return { out: [L.err("no open pull request to merge")] };
      if (p.ci !== "pass") return { out: [L.err(`X Pull request #${p.n} is not mergeable: required status checks have not passed`), L.dim("gh pr checks")] };
      if (!p.approved) return { out: [L.err(`X Pull request #${p.n} is not mergeable: review required`), L.dim("gh pr review --approve")] };
      const R = s.remote;
      const headId = R.branches[p.head], baseId = R.branches[p.base];
      if (!ancestors(R, headId).has(baseId)) return { out: [L.err("merge conflict: pull main into your branch and push again")] };
      R.head = p.base;
      const squash = rest.includes("--squash") || rest.includes("-s");
      const c = squash
        ? newCommit(R, `${p.title} (#${p.n})`, [baseId], treeOf(R, headId), "you")
        : newCommit(R, `Merge pull request #${p.n} from you/${p.head}`, [baseId, headId], treeOf(R, headId), "you");
      R.branches[p.base] = c.id;
      p.state = "merged";
      const out = [L.ok(`✓ ${squash ? "Squashed and merged" : "Merged"} pull request #${p.n} (${p.title})`)];
      const msgs = [p.title, p.body, ...[...ancestors(R, headId)].filter((id) => !ancestors(R, baseId).has(id)).map((id) => R.commits[id].msg)].join("\n");
      for (const n of new Set(closes(msgs))) {
        const i = s.issues.find((x) => x.n === n && x.state === "open");
        if (i) { i.state = "closed"; out.push(L.ok(`✓ Closed issue #${n} (${i.title})`)); }
      }
      if (rest.includes("--delete-branch") || rest.includes("-d")) { delete R.branches[p.head]; out.push(L.ok(`✓ Deleted branch ${p.head}`)); }
      s.runs.push({ name: "CI", ref: "main", ok: true });
      out.push(L.dim("your laptop's main is now behind GitHub: git switch main && git pull"));
      return { out, fx: [{ kind: "travel", from: `R:${headId}`, to: `R:${c.id}`, color: "#a78bfa" }] };
    }
    default: return { out: [L.err(`unknown command "${verb ?? ""}" for "gh pr"`)] };
  }
}

export function runHub(prev: HubState, line: string): RunResult<HubState> {
  const s: HubState = structuredClone(prev);
  const toks = tokenize(line.trim());
  if (!toks.length) return { state: prev, out: [] };
  if (toks[0] === "clear") return { state: prev, out: [], clear: true };
  if (toks[0] === "help")
    return {
      state: prev,
      out: [
        L.info("git    clone · remote -v · fetch · pull · push [-u origin <branch>] · tag · rm --cached + every local git command"),
        L.info("gh     issue list|view|close · pr create|checks|review --approve|merge [--squash] · run list · release create"),
        L.info("files  ls -a · cat · echo \"text\" >> file · touch · rm"),
      ],
    };
  if (toks[0] === "gh") return { state: s, ...gh(s, toks.slice(1)) };
  if (toks[0] === "cd") return { state: prev, out: s.local && toks[1]?.startsWith("rocket-pizza") ? [L.dim("already inside rocket-pizza/")] : [] };
  if (toks[0] !== "git") {
    if (!s.local) return { state: prev, out: toks[0] === "ls" ? [] : [L.err(`${toks[0]}: nothing here yet. Clone the repo first.`)] };
    const res = fileCmd(s.local.work, toks);
    return res ? { state: s, out: res } : { state: prev, out: [L.err(`${toks[0]}: command not found`)] };
  }
  const sub = toks[1];
  if (sub === "clone") {
    if (s.local) return { state: prev, out: [L.err("fatal: destination path 'rocket-pizza' already exists")] };
    if (!toks[2]?.includes("rocket-pizza")) return { state: prev, out: [L.err(`fatal: repository '${toks[2] ?? ""}' not found`), L.dim("git clone " + URL)] };
    const r = emptyRepo();
    const added = copyCommits(s.remote, r, s.remote.branches.main);
    r.branches.main = s.remote.branches.main;
    r.remotes["origin/main"] = r.branches.main;
    r.upstream.main = "origin/main";
    r.remoteUrl = URL;
    r.index = treeOf(r, r.branches.main);
    r.work = treeOf(r, r.branches.main);
    s.local = r;
    return {
      state: s,
      out: [L.out("Cloning into 'rocket-pizza'..."), L.dim(`Receiving objects: 100% (${added.length * 3}/${added.length * 3}), done.`), L.dim("(you're now inside rocket-pizza/)")],
      fx: added.map((c) => ({ kind: "travel", from: `R:${c}`, to: `L:${c}`, color: "#22d3ee" })),
    };
  }
  const r = s.local;
  if (!r) return { state: prev, out: [L.err("fatal: not a git repository"), L.dim("start with: git clone " + URL)] };
  r.tags ??= {};
  s.remote.tags ??= {};
  if (sub === "remote") return { state: prev, out: [L.out(`origin  ${URL} (fetch)`), L.out(`origin  ${URL} (push)`)] };
  if (sub === "fetch") { const res = fetch(s); return { state: s, out: res.out.length ? res.out : [L.dim("(nothing new)")], fx: res.fx }; }
  if (sub === "pull") {
    const res = fetch(s);
    const up = r.upstream[r.head] ?? `origin/${r.head}`;
    const target = r.remotes[up];
    if (!target) return { state: s, out: [...res.out, L.err("There is no tracking information for the current branch."), L.dim(`git push -u origin ${r.head}`)] };
    return { state: s, out: [...res.out, ...doMerge(r, target, up)], fx: res.fx };
  }
  if (sub === "push") {
    const pos = toks.slice(2).filter((a) => !a.startsWith("-"));
    const tagNames = toks.includes("--tags") ? Object.keys(r.tags) : pos.filter((p) => p in r.tags!);
    if (tagNames.length) {
      const fx: Fx[] = [];
      const out: Line[] = [L.dim(`To github.com:${REPO}.git`)];
      for (const t of tagNames) {
        if (s.remote.tags[t] === r.tags[t]) continue;
        copyCommits(r, s.remote, r.tags[t]).forEach((c) => fx.push({ kind: "travel", from: `L:${c}`, to: `R:${c}`, color: "#f59e0b" }));
        s.remote.tags[t] = r.tags[t];
        out.push(L.ok(` * [new tag]         ${t} -> ${t}`));
      }
      return { state: s, out: out.length > 1 ? out : [L.dim("Everything up-to-date")], fx };
    }
    const branch = pos[1] ?? (pos[0] && pos[0] !== "origin" ? pos[0] : r.head);
    const local = r.branches[branch];
    if (!local) return { state: prev, out: [L.err(`error: src refspec ${branch} does not match any`)] };
    if (!r.upstream[branch] && !toks.includes("-u") && !toks.includes("--set-upstream") && !pos.length)
      return { state: prev, out: [L.err(`fatal: The current branch ${branch} has no upstream branch.`), L.dim(`To push and set the remote as upstream, use:  git push -u origin ${branch}`)] };
    const remoteTip = s.remote.branches[branch];
    if (remoteTip === local) return { state: prev, out: [L.dim("Everything up-to-date")] };
    if (remoteTip && !ancestors(r, local).has(remoteTip))
      return { state: prev, out: [L.err(`! [rejected]        ${branch} -> ${branch} (fetch first)`), L.err("error: failed to push some refs: the remote has work you don't have"), L.dim("hint: git pull, then push again")] };
    const added = copyCommits(r, s.remote, local);
    s.remote.branches[branch] = local;
    r.remotes[`origin/${branch}`] = local;
    if (toks.includes("-u") || toks.includes("--set-upstream")) r.upstream[branch] = `origin/${branch}`;
    const pr = s.prs.find((p) => p.head === branch && p.state === "open");
    if (pr) { pr.ci = undefined; pr.checked = false; }
    return {
      state: s,
      out: [
        L.dim(`Writing objects: 100% (${added.length * 3}/${added.length * 3}), done.`), L.dim(`To github.com:${REPO}.git`),
        L.ok(remoteTip ? `   ${remoteTip}..${local}  ${branch} -> ${branch}` : ` * [new branch]      ${branch} -> ${branch}`),
        ...(pr ? [L.dim(`⚙  PR #${pr.n} updated, CI re-running: gh pr checks`)] : !remoteTip && branch !== "main" ? [L.dim(`remote: Create a pull request:  gh pr create --title "…"`)] : []),
      ],
      fx: added.map((c) => ({ kind: "travel", from: `L:${c}`, to: `R:${c}`, color: "#f59e0b" })),
    };
  }
  return { state: s, out: gitCmd(r, toks.slice(1)) };
}

export const hubPrompt = (s: HubState) => (s.local ? `you@laptop:~/rocket-pizza (${s.local.head})$` : "you@laptop:~$");

export const githubEngine: LabEngine<HubState> = {
  init: initHub,
  run: runHub,
  prompt: hubPrompt,
  scene: (s) =>
    gitScene(
      [
        { repo: s.remote, y: 3.6, title: `GitHub · ${REPO}`, prefix: "R", remote: true, prs: s.prs },
        ...(s.local ? [{ repo: s.local, y: -1.4, title: "your laptop · ~/rocket-pizza", prefix: "L" }] : []),
      ],
      s.local?.work,
    ),
  words: ["git", "clone", URL, "remote", "fetch", "pull", "push", "origin", "status", "add", "commit", "log", "--oneline", "switch", "branch", "merge", "tag", "--tags", "gh", "issue", "list", "view", "pr", "create", "--title", "--body", "checks", "review", "--approve", "--squash", "--delete-branch", "release", "run", "ls", "cat", "echo", ".gitignore", "README.md", "clear", "help"],
};
