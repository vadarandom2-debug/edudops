import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import { PALETTE, gitScene, type Fx } from "./scene";
import { ancestors, doMerge, emptyRepo, fileCmd, gitCmd, newCommit, treeOf, type Files, type Repo } from "./git";
import { copyCommits, type PR } from "./github";

/** Robots at Work: GitHub Actions on edudops/pizza-tracker */
export type Step = { name: string; ok: boolean | null };
export type WRun = { id: number; wf: "CI" | "Deploy" | "Nightly"; event: string; ref: string; sha: string; title: string; attempt: number; ok: boolean; steps: Step[]; log: string[] };
export type ActState = { local: Repo; remote: Repo; runs: WRun[]; secrets: string[]; protect?: boolean; prs: PR[] };

export const REPO = "edudops/pizza-tracker";
export const WF = ".github/workflows/";
export const ciYml = (node: number, script = "npm test") =>
  ["name: CI", "on:", "  push:", "    branches: [main]", "  pull_request:", "jobs:", "  test:", "    runs-on: ubuntu-latest", "    steps:", "      - uses: actions/checkout@v4", "      - uses: actions/setup-node@v4", "        with:", "          node-version: " + node, "      - run: npm ci", "      - run: " + script, ""].join("\n");
const DEPLOY_YML = ["name: Deploy", "on:", "  push:", '    tags: ["v*"]', "jobs:", "  deploy:", "    runs-on: ubuntu-latest", "    environment: production", "    steps:", "      - uses: actions/checkout@v4", "      - run: ./deploy.sh", "        env:", "          DEPLOY_TOKEN: $" + "{{ secrets.DEPLOY_TOKEN }}", ""].join("\n");
const NIGHTLY_YML = ["name: Nightly", "on:", "  schedule:", '    - cron: "0 3 * * *"', "  workflow_dispatch:", "jobs:", "  e2e:", "    runs-on: ubuntu-latest", "    steps:", "      - uses: actions/checkout@v4", "      - run: npm run e2e", ""].join("\n");

export function initActions(): ActState {
  const remote = emptyRepo();
  const add = (msg: string, files: Files, author: string) => { const c = newCommit(remote, msg, remote.branches.main ? [remote.branches.main] : [], files, author); remote.branches.main = c.id; return c; };
  const c1 = add("Initial commit", { "README.md": "# pizza-tracker 🍕\nWhere is my pizza? Live.\n", "package.json": '{ "name": "pizza-tracker", "engines": { "node": ">=18" } }\n', "src/app.js": "export const eta = (km) => Math.round(km * 2.5);\n" }, "maya");
  const c2 = add("ci: add CI, deploy and nightly workflows", { ...c1.files, [WF + "ci.yml"]: ciYml(14), [WF + "deploy.yml"]: DEPLOY_YML, [WF + "nightly.yml"]: NIGHTLY_YML, "deploy.sh": "#!/bin/sh\ncurl -fsS -H \"Authorization: Bearer $DEPLOY_TOKEN\" https://deploy.edudops.dev/pizza-tracker\n" }, "maya");
  const c3 = add("chore: require node 18 (engines)", { ...c2.files, "src/app.js": "export const eta = (km, traffic = 1) => Math.round(km * 2.5 * traffic);\n" }, "arjun");
  const local = emptyRepo();
  copyCommits(remote, local, c3.id);
  Object.assign(local, { branches: { main: c3.id }, remotes: { "origin/main": c3.id }, upstream: { main: "origin/main" }, index: treeOf(local, c3.id), work: treeOf(local, c3.id) });
  const s: ActState = { local, remote, runs: [], secrets: [], prs: [] };
  trigger(s, "push", "main", c2.id);
  trigger(s, "push", "main", c3.id);
  return s;
}

/** run a workflow against the files of a commit, GitHub-style */
function evaluate(s: ActState, wf: WRun["wf"], tree: Files, ref: string): { ok: boolean; steps: Step[]; log: string[] } {
  if (wf === "CI") {
    const y = tree[WF + "ci.yml"] ?? "";
    const node = Number(/node-version:\s*"?(\d+)/.exec(y)?.[1] ?? 20);
    const script = /- run: (npm (?!ci)[^\n]+)\s*$/.exec(y)?.[1] ?? "npm test";
    const names = ["Set up job", "Run actions/checkout@v4", `Run actions/setup-node@v4 (node ${node})`, "Run npm ci", `Run ${script}`];
    if (node < 18) return { ok: false, steps: names.map((n, i) => ({ name: n, ok: i < 3 ? true : i === 3 ? false : null })), log: ["Run npm ci", "npm ERR! code EBADENGINE", 'npm ERR! engine Unsupported engine for pizza-tracker@1.4.0: wanted: {"node":">=18"} (current: {"node":"14.21.3"})', "npm ERR! notsup Not compatible with your version of node/npm", "Error: Process completed with exit code 1."] };
    if (script !== "npm test") return { ok: false, steps: names.map((n, i) => ({ name: n, ok: i < 4 ? true : false })), log: [`Run ${script}`, `npm ERR! Missing script: "${script.split(" ").pop()}"`, "npm ERR! Did you mean this?  npm test", "Error: Process completed with exit code 1."] };
    return { ok: true, steps: names.map((n) => ({ name: n, ok: true })), log: ["Run npm test", "  ✓ eta() rounds to whole minutes", "  ✓ eta() applies traffic", "  24 passing (812ms)"] };
  }
  if (wf === "Deploy") {
    const has = s.secrets.includes("DEPLOY_TOKEN");
    return { ok: has, steps: [{ name: "Set up job", ok: true }, { name: "Run actions/checkout@v4", ok: true }, { name: "Run ./deploy.sh", ok: has }], log: has ? ["Run ./deploy.sh", "  env:", "    DEPLOY_TOKEN: ***", `🍕 pizza-tracker ${ref} deployed to production`] : ["Run ./deploy.sh", "  env:", "    DEPLOY_TOKEN: ", "curl: (22) The requested URL returned error: 401 Unauthorized", "Error: Process completed with exit code 22."] };
  }
  return { ok: true, steps: [{ name: "Set up job", ok: true }, { name: "Run actions/checkout@v4", ok: true }, { name: "Run npm run e2e", ok: true }], log: ["Run npm run e2e", "  ✓ order → oven → bike → door (3.1s)"] };
}

/** fire every workflow whose `on:` matches this event; returns the new runs */
export function trigger(s: ActState, event: "push" | "pull_request" | "workflow_dispatch", ref: string, sha: string): WRun[] {
  const tree = s.remote.commits[sha]?.files ?? {};
  const want: WRun["wf"][] = [];
  if (event === "push" && ref === "main" && tree[WF + "ci.yml"]) want.push("CI");
  if (event === "pull_request" && tree[WF + "ci.yml"]) want.push("CI");
  if (event === "push" && /^v/.test(ref) && tree[WF + "deploy.yml"]) want.push("Deploy");
  if (event === "workflow_dispatch" && /workflow_dispatch/.test(tree[WF + "nightly.yml"] ?? "")) want.push("Nightly");
  return want.map((wf) => {
    const run: WRun = { id: 4101 + s.runs.length, wf, event, ref, sha, title: s.remote.commits[sha]?.msg ?? ref, attempt: 1, ...evaluate(s, wf, tree, ref) };
    s.runs.push(run);
    return run;
  });
}

const icon = (ok: boolean | null) => (ok === null ? "-" : ok ? "✓" : "X");
const runLine = (r: WRun) => (r.ok ? L.ok : L.red)(`${icon(r.ok)}  ${r.title.slice(0, 34).padEnd(35)}${r.wf.padEnd(9)}${r.ref.slice(0, 15).padEnd(16)}${r.event.padEnd(19)}${r.id}`);
const announce = (runs: WRun[]): Line[] => runs.map((r) => L.dim(`⚙  ${r.wf} #${r.id} triggered by ${r.event} on ${r.ref}  →  gh run watch ${r.id}`));

function viewRun(r: WRun, failed: boolean): Line[] {
  if (failed) return r.ok ? [L.dim("no failed steps in this run 🎉")] : r.log.map((l) => L.red(`${r.wf === "CI" ? "test" : r.wf.toLowerCase()}\t${r.steps.find((x) => x.ok === false)?.name}\t${l}`));
  return [
    (r.ok ? L.ok : L.red)(`${icon(r.ok)} ${r.ref} ${r.wf} · ${r.id}${r.attempt > 1 ? ` (attempt #${r.attempt})` : ""}`),
    L.dim(`Triggered via ${r.event} · ${r.title}`), L.out(""), L.out("JOBS"),
    (r.ok ? L.ok : L.red)(`${icon(r.ok)} ${r.wf === "CI" ? "test" : r.wf === "Deploy" ? "deploy" : "e2e"}`),
    ...r.steps.map((x) => (x.ok === false ? L.red : x.ok ? L.out : L.dim)(`  ${icon(x.ok)} ${x.name}`)),
    ...(r.ok ? [] : [L.out(""), L.dim(`To see what failed, try: gh run view ${r.id} --log-failed`)]),
  ];
}

function gh(s: ActState, args: string[]): { out: Line[]; fx?: Fx[] } {
  const [area, verb, ...rest] = args;
  const num = Number(rest.find((a) => /^\d{4}$/.test(a))) || undefined;
  const flag = (...f: string[]) => { const i = rest.findIndex((a) => f.includes(a)); return i >= 0 ? rest[i + 1] : undefined; };
  const r = s.local, R = s.remote;
  if (area === "workflow") {
    const files = Object.keys(R.commits[R.branches.main].files).filter((f) => f.startsWith(WF));
    if (verb === "list" || !verb) return { out: [L.dim("NAME      STATE   FILE"), ...files.map((f) => L.out(`${(/^name: (.*)$/m.exec(R.commits[R.branches.main].files[f])?.[1] ?? f).padEnd(10)}active  ${f.replace(WF, "")}`))] };
    if (verb === "run") {
      const which = rest.find((a) => !a.startsWith("-")) ?? "";
      if (!/nightly/i.test(which)) return { out: [L.err(`could not create workflow dispatch event: HTTP 422: Workflow does not have 'workflow_dispatch' trigger`), L.dim("only workflows with `on: workflow_dispatch:` can be started by hand → gh workflow run nightly.yml")] };
      const runs = trigger(s, "workflow_dispatch", flag("--ref", "-r") ?? "main", R.branches.main);
      return { out: [L.ok(`✓ Created workflow_dispatch event for nightly.yml at main`), ...announce(runs)], fx: runs.map((x) => ({ kind: "travel", from: `R:${x.sha}`, to: `run:${x.id}:0`, color: "#22d3ee" })) };
    }
    return { out: [L.info("gh workflow list · gh workflow run nightly.yml")] };
  }
  if (area === "run") {
    const wfName = flag("--workflow", "-w");
    const pick = () => (num ? s.runs.find((x) => x.id === num) : [...s.runs].reverse().find((x) => (!wfName || x.wf.toLowerCase() === wfName.replace(/\.ya?ml$/, "").toLowerCase()) && (rest.includes("--failed") ? !x.ok : true)) ?? s.runs[s.runs.length - 1]);
    switch (verb) {
      case "list": case undefined: {
        const list = [...s.runs].reverse().filter((x) => !wfName || x.wf.toLowerCase() === wfName.replace(/\.ya?ml$/, "").toLowerCase()).slice(0, Number(flag("-L", "--limit")) || 8);
        return { out: [L.dim("STATUS  TITLE                              WORKFLOW BRANCH          EVENT              ID"), ...list.map(runLine)] };
      }
      case "view": { const x = pick(); return x ? { out: viewRun(x, rest.includes("--log-failed")) } : { out: [L.err("no runs")] }; }
      case "watch": {
        const x = pick();
        if (!x) return { out: [L.err("no runs")] };
        return { out: [L.dim(`Refreshing run status every 3 seconds. Press Ctrl+C to quit.`), ...x.steps.map((st) => (st.ok === false ? L.red : st.ok ? L.out : L.dim)(`  ${icon(st.ok)} ${st.name}`)), (x.ok ? L.ok : L.red)(`${icon(x.ok)} Run ${x.wf} (${x.id}) completed with '${x.ok ? "success" : "failure"}'`)], fx: [{ kind: "burst", at: `run:${x.id}:${x.steps.length - 1}`, color: x.ok ? "#4ade80" : "#fb7185" }] };
      }
      case "rerun": {
        const x = num ? s.runs.find((y) => y.id === num) : [...s.runs].reverse().find((y) => !y.ok);
        if (!x) return { out: [L.err("no failed run to re-run")] };
        Object.assign(x, evaluate(s, x.wf, R.commits[x.sha]?.files ?? {}, x.ref), { attempt: x.attempt + 1 });
        return { out: [L.ok(`✓ Requested rerun${rest.includes("--failed") ? " (failed jobs)" : ""} of run ${x.id}`), L.dim(`same commit ${x.sha}, same workflow file, but TODAY's secrets → gh run watch ${x.id}`)], fx: [{ kind: "burst", at: `run:${x.id}:${x.steps.length - 1}`, color: x.ok ? "#4ade80" : "#fb7185" }] };
      }
      default: return { out: [L.info("gh run list · gh run view [ID] [--log-failed] · gh run watch · gh run rerun [--failed]")] };
    }
  }
  if (area === "secret") {
    if (verb === "list") return { out: s.secrets.length ? s.secrets.map((n) => L.out(`${n.padEnd(16)}Updated just now`)) : [L.dim("no secrets found")] };
    if (verb !== "set" || !rest[0]) return { out: [L.info("gh secret set DEPLOY_TOKEN · gh secret list")] };
    const name = rest[0].toUpperCase();
    if (!s.secrets.includes(name)) s.secrets.push(name);
    return { out: [L.dim("? Paste your secret: ****************  (simulated, nothing is stored)"), L.ok(`✓ Set Actions secret ${name} for ${REPO}`), L.dim("encrypted at rest, masked as *** in logs, never readable again, not even by you")], fx: [{ kind: "burst", at: "vault", color: "#fcd34d" }] };
  }
  if (area !== "pr") return { out: [L.info("gh workflow … · gh run … · gh secret … · gh pr create|checks|merge")] };
  const pr = (num ? s.prs.find((p) => p.n === num) : undefined) ?? s.prs.find((p) => p.head === r.head && p.state === "open") ?? [...s.prs].reverse().find((p) => p.state === "open");
  const prRun = (p: PR) => [...s.runs].reverse().find((x) => x.event === "pull_request" && x.ref === p.head);
  switch (verb) {
    case "create": {
      if (r.head === "main") return { out: [L.err('pull request create failed: head branch "main" is the same as base'), L.dim("move your work to a branch: git switch -c …")] };
      if (!R.branches[r.head]) return { out: [L.err("aborted: you must first push the current branch to a remote"), L.dim(`git push -u origin ${r.head}`)] };
      if (s.prs.some((p) => p.head === r.head && p.state === "open")) return { out: [L.err(`a pull request for branch "${r.head}" already exists`)] };
      const p: PR = { n: 20 + s.prs.length, title: flag("--title", "-t") ?? R.commits[R.branches[r.head]].msg, body: flag("--body", "-b") ?? "", head: r.head, base: "main", state: "open", approved: true, checked: false };
      s.prs.push(p);
      const runs = trigger(s, "pull_request", r.head, R.branches[r.head]);
      return { out: [L.ok(`https://github.com/${REPO}/pull/${p.n}`), ...announce(runs)], fx: runs.map((x) => ({ kind: "travel", from: `R:${x.sha}`, to: `run:${x.id}:0`, color: "#22d3ee" })) };
    }
    case "checks": case "view": {
      if (!pr) return { out: [L.err("no open pull request for this branch")] };
      const x = prRun(pr);
      return { out: [L.info(`${pr.title} #${pr.n}`), x ? (x.ok ? L.ok : L.red)(`${icon(x.ok)}  CI / test (pull_request)   run ${x.id}`) : L.dim("no checks reported"), ...(s.protect ? [L.dim("🛡 main is protected: required check 'CI / test' must pass")] : [])] };
    }
    case "merge": {
      if (!pr || pr.state !== "open") return { out: [L.err("no open pull request to merge")] };
      const x = prRun(pr);
      if (s.protect && !x?.ok) return { out: [L.err(`X Pull request #${pr.n} is not mergeable: the base branch policy prohibits the merge.`), L.dim("required status check 'CI / test' must pass → gh pr checks")] };
      const head = R.branches[pr.head], base = R.branches.main;
      R.head = "main";
      const c = newCommit(R, `${pr.title} (#${pr.n})`, [base], treeOf(R, head), "you");
      R.branches.main = c.id;
      pr.state = "merged";
      const out = [L.ok(`✓ Squashed and merged pull request #${pr.n} (${pr.title})`)];
      if (rest.includes("--delete-branch") || rest.includes("-d")) { delete R.branches[pr.head]; out.push(L.ok(`✓ Deleted branch ${pr.head}`)); }
      const runs = trigger(s, "push", "main", c.id);
      return { out: [...out, ...announce(runs), L.dim("your laptop's main is behind now: git switch main && git pull")], fx: [{ kind: "travel", from: `R:${head}`, to: `R:${c.id}`, color: "#a78bfa" }] };
    }
    default: return { out: [L.info("gh pr create --fill · gh pr checks · gh pr merge --squash --delete-branch")] };
  }
}

function push(s: ActState, args: string[]): { out: Line[]; fx?: Fx[] } {
  const r = s.local, R = s.remote;
  const pos = args.filter((a) => !a.startsWith("-"));
  const tags = args.includes("--tags") ? Object.keys(r.tags ?? {}) : pos.filter((p) => p in (r.tags ?? {}));
  const fx: Fx[] = [], out: Line[] = [L.dim(`To github.com:${REPO}.git`)];
  if (tags.length) {
    R.tags ??= {};
    for (const t of tags) {
      if (R.tags[t]) continue;
      copyCommits(r, R, r.tags![t]).forEach((c) => fx.push({ kind: "travel", from: `L:${c}`, to: `R:${c}`, color: "#f59e0b" }));
      R.tags[t] = r.tags![t];
      out.push(L.ok(` * [new tag]         ${t} -> ${t}`));
      const runs = trigger(s, "push", t, r.tags![t]);
      out.push(...announce(runs));
      runs.forEach((x) => fx.push({ kind: "travel", from: `R:${x.sha}`, to: `run:${x.id}:0`, color: "#22d3ee" }));
    }
    return { out: out.length > 1 ? out : [L.dim("Everything up-to-date")], fx };
  }
  const branch = pos[1] ?? r.head, local = r.branches[branch];
  if (!local) return { out: [L.err(`error: src refspec ${branch} does not match any`)] };
  if (!r.upstream[branch] && !args.includes("-u") && !pos.length) return { out: [L.err(`fatal: The current branch ${branch} has no upstream branch.`), L.dim(`git push -u origin ${branch}`)] };
  const tipR = R.branches[branch];
  if (tipR === local) return { out: [L.dim("Everything up-to-date")] };
  if (branch === "main" && s.protect) return { out: [L.err("remote: error: GH006: Protected branch update failed for refs/heads/main."), L.err("remote: error: Changes must be made through a pull request. Required status check \"CI / test\" is expected."), L.err(" ! [remote rejected] main -> main (protected branch hook declined)"), L.dim("hint: move the commit to a branch: git switch -c <name>, then push that and open a PR")] };
  if (tipR && !ancestors(r, local).has(tipR)) return { out: [L.err(`! [rejected]        ${branch} -> ${branch} (fetch first)`), L.dim("hint: git pull, then push again")] };
  copyCommits(r, R, local).forEach((c) => fx.push({ kind: "travel", from: `L:${c}`, to: `R:${c}`, color: "#f59e0b" }));
  R.branches[branch] = local;
  r.remotes[`origin/${branch}`] = local;
  if (args.includes("-u")) r.upstream[branch] = `origin/${branch}`;
  out.push(L.ok(tipR ? `   ${tipR}..${local}  ${branch} -> ${branch}` : ` * [new branch]      ${branch} -> ${branch}`));
  const runs = trigger(s, "push", branch, local);
  if (s.prs.some((p) => p.head === branch && p.state === "open")) runs.push(...trigger(s, "pull_request", branch, local));
  if (!runs.length && branch !== "main" && !s.prs.some((p) => p.head === branch)) out.push(L.dim("remote: no workflow runs on plain branch pushes here. Open a PR to run CI → gh pr create --fill"));
  out.push(...announce(runs));
  runs.forEach((x) => fx.push({ kind: "travel", from: `R:${x.sha}`, to: `run:${x.id}:0`, color: "#22d3ee" }));
  return { out, fx };
}

function fetch(s: ActState) {
  const r = s.local, fx: Fx[] = [];
  for (const [b, id] of Object.entries(s.remote.branches)) {
    copyCommits(s.remote, r, id).forEach((c) => fx.push({ kind: "travel", from: `R:${c}`, to: `L:${c}`, color: "#22d3ee" }));
    r.remotes[`origin/${b}`] = id;
  }
  for (const k of Object.keys(r.remotes)) if (!(k.slice(7) in s.remote.branches)) delete r.remotes[k];
  return fx;
}

export function runActions(prev: ActState, line: string): RunResult<ActState> {
  const s: ActState = structuredClone(prev);
  const toks = tokenize(line.trim());
  const [cmd, sub] = toks;
  if (!cmd) return { state: prev, out: [] };
  if (cmd === "clear") return { state: prev, out: [], clear: true };
  if (cmd === "help") return { state: prev, out: [L.info("files  ls .github/workflows · cat FILE · sed -i 's/old/new/' FILE · echo … >> FILE"), L.info("git    status · add · commit · push · tag · pull · switch -c · revert · reset --hard origin/main"), L.info("gh     run list|view [--log-failed]|watch|rerun · workflow list|run · secret set|list · pr create --fill|checks|merge --squash")] };
  if (cmd === "gh") return { state: s, ...gh(s, toks.slice(1)) };
  const r = s.local;
  if (cmd === "ls" && toks[1]) {
    const dir = toks[1].replace(/\/?$/, "/");
    const names = Object.keys(r.work).filter((f) => f.startsWith(dir)).map((f) => f.slice(dir.length));
    return { state: prev, out: names.length ? [L.info(names.join("   "))] : [L.err(`ls: cannot access '${toks[1]}': No such file or directory`)] };
  }
  if (cmd === "sed") {
    const [expr, f] = toks.filter((t) => t !== "-i").slice(1);
    const m = expr?.match(/^s(.)(.*?)\1(.*?)\1g?$/);
    if (!toks.includes("-i") || !m || !f) return { state: prev, out: [L.err("usage: sed -i 's/old/new/' FILE")] };
    if (r.work[f] === undefined) return { state: prev, out: [L.err(`sed: can't read ${f}: No such file or directory`)] };
    if (!r.work[f].includes(m[2])) return { state: prev, out: [L.dim(`(nothing in ${f} matched '${m[2]}')`)] };
    r.work[f] = r.work[f].split(m[2]).join(m[3]);
    return { state: s, out: [] };
  }
  if (cmd === "cd") return { state: prev, out: [L.dim("already inside pizza-tracker/")] };
  if (cmd !== "git") {
    const res = fileCmd(r.work, toks);
    return res ? { state: s, out: res } : { state: prev, out: [L.err(`${cmd}: command not found`)] };
  }
  r.tags ??= {};
  if (sub === "push") return { state: s, ...push(s, toks.slice(2)) };
  if (sub === "fetch") return { state: s, out: [L.dim(`From github.com:${REPO}`)], fx: fetch(s) };
  if (sub === "pull") {
    const fx = fetch(s);
    const up = r.upstream[r.head];
    if (!up || !r.remotes[up]) return { state: s, out: [L.err("There is no tracking information for the current branch.")] };
    return { state: s, out: doMerge(r, r.remotes[up], up), fx };
  }
  if (sub === "remote") return { state: prev, out: [L.out(`origin  git@github.com:${REPO}.git (fetch)`), L.out(`origin  git@github.com:${REPO}.git (push)`)] };
  return { state: s, out: gitCmd(r, toks.slice(1)) };
}

export const actionsEngine: LabEngine<ActState> = {
  init: initActions,
  run: (prev, line) => {
    const res = runActions(prev, line);
    const fx = [...(res.fx ?? [])];
    for (const x of res.state.runs) if (!prev.runs.some((y) => y.id === x.id)) fx.push({ kind: "burst", at: `run:${x.id}:${x.steps.length - 1}`, color: x.ok ? "#4ade80" : "#fb7185" });
    return { ...res, fx };
  },
  prompt: (s) => `you@laptop:~/pizza-tracker (${s.local.head}${s.local.rebasing ? "|REBASE" : s.local.merging ? "|MERGING" : ""})$`,
  scene: (s) => {
    const spec = gitScene([{ repo: s.remote, y: 3.6, title: `GitHub · ${REPO}`, prefix: "R", remote: true, prs: s.prs }, { repo: s.local, y: -1.4, title: "your laptop · ~/pizza-tracker", prefix: "L" }]);
    // pipelines hover above the commit that triggered them: one cube per step
    const stack: Record<string, number> = {};
    for (const run of s.runs.slice(-6)) {
      const at = spec.nodes.find((n) => n.key === `R:${run.sha}`);
      if (!at) continue;
      const k = (stack[run.sha] = (stack[run.sha] ?? -1) + 1);
      const [x, y, z] = at.pos;
      run.steps.forEach((st, j) => spec.nodes.push({ key: `run:${run.id}:${j}`, pos: [x + (j - (run.steps.length - 1) / 2) * 0.42, y + 1.7 + k * 0.85, z], shape: "cube", size: 0.3, color: st.ok === null ? PALETTE.dim : st.ok ? PALETTE.green : PALETTE.red, pulse: st.ok === false }));
      spec.edges.push({ key: `e:run:${run.id}`, a: `R:${run.sha}`, b: `run:${run.id}:0`, color: run.ok ? PALETTE.green : PALETTE.red, opacity: 0.45, thick: 1 });
      spec.tags.push({ key: `t:run:${run.id}`, at: `run:${run.id}:${run.steps.length - 1}`, text: `${run.ok ? "✓" : "✗"} ${run.wf} #${run.id}`, color: run.ok ? PALETTE.green : PALETTE.red });
    }
    const xs = spec.nodes.filter((n) => n.key.startsWith("R:")).map((n) => n.pos[0]);
    spec.nodes.push({ key: "vault", pos: [Math.min(...xs) - 3.2, 3.6, -2.6], shape: "cube", size: 0.9, color: s.secrets.length ? PALETTE.gold : PALETTE.dim, ring: s.secrets.length ? PALETTE.gold : undefined, label: "🔐 secrets", sub: s.secrets.length ? s.secrets.join(", ") : "empty", lo: [0, -0.75, 0] });
    if (s.protect) spec.tags.push({ key: "t:protect", at: `R:${s.remote.branches.main}`, text: "🛡 protected", color: PALETTE.gold, stack: 3 });
    spec.focus = [spec.focus[0], 2.5, 0];
    spec.dist += 4;
    return spec;
  },
  words: ["ls", ".github/workflows", "cat", ".github/workflows/ci.yml", ".github/workflows/deploy.yml", ".github/workflows/nightly.yml", "sed", "-i", "git", "status", "add", "-A", "commit", "-m", "-am", "push", "-u", "origin", "tag", "v1.0.0", "pull", "fetch", "switch", "-c", "main", "revert", "HEAD", "reset", "--hard", "origin/main", "log", "--oneline", "gh", "run", "list", "view", "--log-failed", "watch", "rerun", "--failed", "workflow", "nightly.yml", "secret", "set", "DEPLOY_TOKEN", "pr", "create", "--fill", "checks", "merge", "--squash", "--delete-branch", "README.md", "help", "clear"],
};
