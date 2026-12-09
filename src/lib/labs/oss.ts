import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import { gitScene, type Fx } from "./scene";
import { ancestors, doMerge, emptyRepo, fileCmd, gitCmd, newCommit, treeOf, type Files, type Repo } from "./git";
import { copyCommits, type Issue, type PR } from "./github";

/** First Contribution: upstream (orbit-ui/orbit) → your fork (you/orbit) → your laptop */
export type OssState = {
  up: Repo; fork: Repo | null; local: Repo | null;
  urls: Record<string, string>;
  prs: PR[]; issues: Issue[];
  key?: boolean; keyOnGh?: boolean;
  /** a newer upstream change conflicts with the open PR */
  conflict?: boolean;
};

export const UP = "orbit-ui/orbit", FORK = "you/orbit";
export const SSH_FORK = `git@github.com:${FORK}.git`, SSH_UP = `git@github.com:${UP}.git`;
export const TOGGLE = (label: string, pressed = false) => `export const toggle = { role: "button", label: "${label}"${pressed ? ", ariaPressed: true" : ""} };\n`;
export const CONTRIB_V1 = "# Contributing to orbit\n1. Fork, branch, open a PR against main.\n2. One fix per PR. Link the issue: Closes #N\n";
export const CONTRIB_V2 = CONTRIB_V1 + "3. Commit messages use Conventional Commits: type(scope): summary\n   e.g.  fix(toggle): announce state to screen readers\n4. Rebase on upstream/main. Never merge main into your branch.\n";

function commitOn(r: Repo, branch: string, msg: string, files: Files, author: string) {
  const prev = r.head;
  r.head = branch;
  const c = newCommit(r, msg, r.branches[branch] ? [r.branches[branch]] : [], files, author);
  r.branches[branch] = c.id;
  r.head = prev;
  return c;
}

export function initOss(): OssState {
  const up = emptyRepo();
  const c1 = commitOn(up, "main", "chore: initial commit", { "README.md": "# orbit 🪐\nTiny, accessible UI components.\n", "CONTRIBUTING.md": CONTRIB_V1, "src/toggle.js": TOGGLE("Dark mode") }, "lena");
  commitOn(up, "main", "feat: add switch component", { ...c1.files, "src/switch.js": 'export const sw = { role: "switch" };\n' }, "omar");
  up.branches["a11y-helpers"] = up.branches.main;
  commitOn(up, "a11y-helpers", "feat(a11y): add ariaPressed helper", { ...treeOf(up, up.branches.main), "src/a11y.js": "export const ariaPressed = (on) => String(!!on);\n" }, "omar");
  return {
    up, fork: null, local: null, urls: {}, prs: [],
    issues: [
      { n: 42, title: "Toggle state isn't announced by screen readers", body: "VoiceOver reads 'Dark mode, button' but never says whether it's on.\nThe toggle needs aria-pressed. @omar's helper on branch a11y-helpers does the hard part, so build on that.", labels: ["good first issue", "a11y"], state: "open" },
      { n: 51, title: "Docs: dark mode screenshots are outdated", body: "", labels: ["docs"], state: "open" },
    ],
  };
}

const repoFor = (s: OssState, url = "") => (/you\/orbit/.test(url) ? s.fork : /orbit-ui\/orbit/.test(url) ? s.up : null);
const nameOf = (s: OssState, r: Repo | null) => (r === s.up ? UP : FORK);
const keyOf = (s: OssState, r: Repo) => (r === s.up ? "U" : r === s.fork ? "F" : "L");

function fetchRemote(s: OssState, name: string): { out: Line[]; fx: Fx[] } {
  const r = s.local!, src = repoFor(s, s.urls[name]);
  if (!src) return { out: [L.err(`fatal: '${name}' does not appear to be a git repository`), L.dim("git remote -v shows what you have")], fx: [] };
  const auth = sshBlock(s, s.urls[name]);
  if (auth) return { out: auth, fx: [] };
  const out: Line[] = [], fx: Fx[] = [];
  for (const [b, id] of Object.entries(src.branches)) {
    copyCommits(src, r, id).forEach((c) => fx.push({ kind: "travel", from: `${keyOf(s, src)}:${c}`, to: `L:${c}`, color: "#22d3ee" }));
    const before = r.remotes[`${name}/${b}`];
    if (before !== id) out.push(L.dim(`   ${before ? `${before}..${id}` : " * [new branch]"}  ${b.padEnd(14)} -> ${name}/${b}`));
    r.remotes[`${name}/${b}`] = id;
  }
  for (const k of Object.keys(r.remotes)) if (k.startsWith(name + "/") && !(k.slice(name.length + 1) in src.branches)) delete r.remotes[k];
  if (out.length) out.unshift(L.dim(`From github.com:${nameOf(s, src)}`));
  return { out, fx };
}

function sshBlock(s: OssState, url: string): Line[] | null {
  if (!url.startsWith("git@") || s.keyOnGh) return null;
  return [L.err("git@github.com: Permission denied (publickey)."), L.err("fatal: Could not read from remote repository."), L.dim(s.key ? "hint: GitHub doesn't know your key yet → gh ssh-key add ~/.ssh/id_ed25519.pub" : "hint: make a key first → ssh-keygen -t ed25519")];
}

function push(s: OssState, args: string[]): { out: Line[]; fx?: Fx[] } {
  const r = s.local!;
  const pos = args.filter((a) => !a.startsWith("-"));
  const force = args.includes("--force") || args.includes("-f"), lease = args.includes("--force-with-lease");
  const branch0 = pos[1] ?? r.head;
  const name = pos[0] ?? r.upstream[branch0]?.split("/")[0];
  if (!name) return { out: [L.err(`fatal: The current branch ${r.head} has no upstream branch.`), L.dim(`git push -u origin ${r.head}`)] };
  const dst = repoFor(s, s.urls[name]);
  if (!dst) return { out: [L.err(`fatal: '${name}' does not appear to be a git repository`)] };
  if (dst === s.up) return { out: [L.err(`ERROR: Permission to ${UP}.git denied to you.`), L.err("fatal: Could not read from remote repository. (403)"), L.dim("you can't push to someone else's repo. Push to YOUR fork (origin) and open a pull request.")] };
  if (s.urls[name].startsWith("https")) return { out: [L.err("remote: Support for password authentication was removed on August 13, 2021."), L.err(`fatal: Authentication failed for '${s.urls[name]}'`), L.dim(`switch to SSH: git remote set-url ${name} ${SSH_FORK}`)] };
  const auth = sshBlock(s, s.urls[name]);
  if (auth) return { out: auth };
  if (args.includes("--delete") || args.includes("-d")) {
    const b = pos[1];
    if (!b || !dst.branches[b]) return { out: [L.err(`error: unable to delete '${b ?? ""}': remote ref does not exist`)] };
    delete dst.branches[b]; delete r.remotes[`${name}/${b}`];
    return { out: [L.dim(`To github.com:${FORK}.git`), L.ok(` - [deleted]         ${b}`)] };
  }
  const branch = branch0, local = r.branches[branch];
  if (!local) return { out: [L.err(`error: src refspec ${branch} does not match any`)] };
  const remoteTip = dst.branches[branch];
  if (remoteTip === local) return { out: [L.dim("Everything up-to-date")] };
  const out: Line[] = [];
  if (remoteTip && !ancestors(r, local).has(remoteTip)) {
    if (!force && !lease) return { out: [L.err(`! [rejected]        ${branch} -> ${branch} (non-fast-forward)`), L.err("error: failed to push some refs: the tip of your branch is behind its remote counterpart"), L.dim(r.rebasing ? "" : "you rewrote history (rebase/amend). If that was on purpose: git push --force-with-lease")].filter((l) => l.s) };
    if (lease && r.remotes[`${name}/${branch}`] !== remoteTip) return { out: [L.err(`! [rejected]        ${branch} -> ${branch} (stale info)`), L.dim("someone else pushed since your last fetch. Fetch and look before overwriting!")] };
    out.push(L.warn(`+ ${remoteTip}...${local} ${branch} -> ${branch} (forced update)`));
    if (force) out.push(L.dim("tip: --force-with-lease is the polite version: it refuses if someone else pushed in the meantime."));
  }
  const added = copyCommits(r, dst, local);
  dst.branches[branch] = local;
  r.remotes[`${name}/${branch}`] = local;
  if (args.includes("-u") || args.includes("--set-upstream")) r.upstream[branch] = `${name}/${branch}`;
  if (s.conflict && s.prs.some((p) => p.head === branch && p.state === "open") && ancestors(dst, local).has(s.up.branches.main)) s.conflict = false;
  if (!out.length) out.push(L.ok(remoteTip ? `   ${remoteTip}..${local}  ${branch} -> ${branch}` : ` * [new branch]      ${branch} -> ${branch}`));
  if (!remoteTip && branch !== "main") out.push(L.dim(`remote: Create a pull request for '${branch}' on GitHub:  gh pr create`));
  return { out: [L.dim(`To github.com:${FORK}.git`), ...out], fx: added.map((c) => ({ kind: "travel", from: `L:${c}`, to: `F:${c}`, color: "#f59e0b" })) };
}

const conventional = (m: string) => /^(fix|feat|docs|chore|refactor|test|perf)(\([\w-]+\))?!?: .{6,}/.test(m);

function gh(s: OssState, args: string[]): { out: Line[]; fx?: Fx[] } {
  const [area, verb, ...rest] = args;
  const flag = (...f: string[]) => { const i = rest.findIndex((a) => f.includes(a)); return i >= 0 ? rest[i + 1] : undefined; };
  const num = Number(rest.find((a) => /^#?\d+$/.test(a))?.replace("#", "")) || undefined;
  if (area === "auth") return { out: [L.ok("✓ Logged in to github.com account you (keyring)"), L.dim(`- Git operations protocol: ssh · SSH key on GitHub: ${s.keyOnGh ? "yes" : "none yet"}`)] };
  if (area === "ssh-key") {
    if (verb === "list") return { out: s.keyOnGh ? [L.out("laptop  ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOrbit…  2026-12-07")] : [L.dim("no SSH keys on your GitHub account")] };
    if (verb !== "add") return { out: [L.info("gh ssh-key add ~/.ssh/id_ed25519.pub --title laptop · gh ssh-key list")] };
    if (!s.key) return { out: [L.err("open ~/.ssh/id_ed25519.pub: no such file or directory"), L.dim("ssh-keygen -t ed25519 first")] };
    if (rest.some((a) => /id_ed25519$/.test(a))) return { out: [L.err("✗ that's your PRIVATE key. Never upload it anywhere. Use the .pub file.")] };
    s.keyOnGh = true;
    return { out: [L.ok("✓ Public key added to your account")] };
  }
  if (area === "issue") {
    const i = s.issues.find((x) => x.n === num);
    if (verb === "view" && i) return { out: [L.info(`${i.title} ${UP}#${i.n}`), L.dim(`${i.state.toUpperCase()} · ${i.labels.join(", ")}`), L.out(""), ...i.body.split("\n").map(L.out), L.out(""), L.dim("💬 @lena: Happy to review a PR for this! Please follow CONTRIBUTING.md 🙏")] };
    return { out: s.issues.map((x) => (x.state === "open" ? L.out : L.dim)(`#${x.n}  ${x.title}  [${x.labels.join(", ")}]${x.state === "closed" ? "  CLOSED" : ""}`)) };
  }
  if (area === "repo") {
    if (verb === "fork") {
      if (!rest.some((a) => a.includes(UP)) && !s.local) return { out: [L.err("usage: gh repo fork orbit-ui/orbit")] };
      if (s.fork) return { out: [L.dim(`! ${FORK} already exists`)] };
      const f = emptyRepo();
      copyCommits(s.up, f, s.up.branches.main);
      f.branches.main = s.up.branches.main;
      s.fork = f;
      const out = [L.ok(`✓ Created fork ${FORK}`)];
      if (rest.includes("--clone")) out.push(...clone(s, s.keyOnGh ? SSH_FORK : `https://github.com/${FORK}.git`).out, ...remoteAdd(s, "upstream", s.keyOnGh ? SSH_UP : `https://github.com/${UP}.git`), L.ok("✓ Added remote upstream"));
      return { out, fx: Object.keys(f.commits).map((c) => ({ kind: "travel", from: `U:${c}`, to: `F:${c}`, color: "#a78bfa" })) };
    }
    if (verb === "sync") {
      if (!s.fork) return { out: [L.err("no fork yet")] };
      if (!ancestors(s.up, s.up.branches.main).has(s.fork.branches.main)) return { out: [L.err("can't sync: your fork's main has commits upstream doesn't")] };
      const added = copyCommits(s.up, s.fork, s.up.branches.main);
      s.fork.branches.main = s.up.branches.main;
      return { out: [L.ok(`✓ Synced the "${FORK}:main" branch from "${UP}:main"`), L.dim("(your laptop's main is still old: git pull upstream main)")], fx: added.map((c) => ({ kind: "travel", from: `U:${c}`, to: `F:${c}`, color: "#a78bfa" })) };
    }
    const behind = s.fork ? [...ancestors(s.up, s.up.branches.main)].filter((c) => !s.fork!.commits[c]).length : 0;
    return { out: [L.out(s.fork ? FORK : UP), L.dim(s.fork ? `forked from ${UP} · ${behind ? `${behind} commit${behind > 1 ? "s" : ""} behind ${UP}:main` : "up to date with upstream"}` : "Tiny, accessible UI components · ⭐ 4.2k · 2 open issues")] };
  }
  if (area !== "pr") return { out: [L.info("gh ssh-key add · gh issue view 42 · gh repo fork · gh repo sync · gh pr create|view|checks|list")] };
  const r = s.local;
  if (!r) return { out: [L.err("no git repository here: clone your fork first")] };
  const pr = s.prs.find((p) => p.n === num) ?? s.prs.find((p) => p.head === r.head) ?? s.prs[s.prs.length - 1];
  switch (verb) {
    case "create": {
      if (r.head === "main") return { out: [L.err("you're on main. PRs come from a feature branch: git switch -c …")] };
      if (!s.fork?.branches[r.head]) return { out: [L.err("aborted: you must first push the current branch to a remote"), L.dim(`git push -u origin ${r.head}`)] };
      if (s.prs.some((p) => p.head === r.head && p.state === "open")) return { out: [L.err(`a pull request for branch "you:${r.head}" already exists`)] };
      const tipMsg = r.commits[s.fork.branches[r.head]].msg;
      const p: PR = { n: 58, title: flag("--title", "-t") ?? tipMsg, body: flag("--body", "-b") ?? "", head: r.head, base: "main", state: "open", approved: false, checked: false };
      s.prs.push(p);
      return { out: [L.dim(`Creating pull request for you:${r.head} into main in ${UP}`), L.ok(`https://github.com/${UP}/pull/${p.n}`), ...(/close[sd]?\s+#42|fix(es|ed)?\s+#42/i.test(p.title + p.body + tipMsg) ? [] : [L.warn("⚠ tip: add `Closes #42` to the body so the issue auto-closes on merge (gh pr edit --body \"Closes #42\")")])] };
    }
    case "edit": { if (!pr) return { out: [L.err("no pull request found")] }; pr.body = flag("--body", "-b") ?? pr.body; pr.title = flag("--title", "-t") ?? pr.title; return { out: [L.ok(`https://github.com/${UP}/pull/${pr.n}`)] }; }
    case "list": case "status": return { out: s.prs.length ? s.prs.map((p) => (p.state === "open" ? L.ok : L.dim)(`#${p.n}  ${p.title}  you:${p.head} → main  ${p.state.toUpperCase()}${p.state === "open" && s.conflict ? " · ⚠ conflicts" : ""}`)) : [L.dim(`no pull requests from you in ${UP}`)] };
    case "view": case "checks": {
      if (!pr) return { out: [L.err("no pull request found for this branch")] };
      const ok = conventional(pr.title);
      const lines = [L.ok("✓  lint      21s"), L.ok("✓  test      54s"), (ok ? L.ok : L.red)(`${ok ? "✓" : "✗"}  commitlint  title ${ok ? "follows" : "must follow"} Conventional Commits`), ...(s.conflict && pr.state === "open" ? [L.red("✗  This branch has conflicts that must be resolved (src/toggle.js)")] : [])];
      if (verb === "checks") return { out: lines };
      return { out: [L.info(`${pr.title} #${pr.n}`), L.dim(`${pr.state.toUpperCase()} · you wants to merge you:${pr.head} into ${UP}:main`), ...(pr.body ? [L.out(pr.body)] : []), ...lines] };
    }
    default: return { out: [L.info("gh pr create --title … --body \"Closes #42\" · gh pr view · gh pr checks · gh pr list")] };
  }
}

function remoteAdd(s: OssState, name: string, url: string): Line[] {
  if (!repoFor(s, url)) return [L.err(`fatal: repository '${url}' not found`)];
  s.urls[name] = url;
  return [];
}

function clone(s: OssState, url: string): { out: Line[]; fx?: Fx[] } {
  if (s.local) return { out: [L.err("fatal: destination path 'orbit' already exists and is not an empty directory.")] };
  const src = repoFor(s, url);
  if (!src) return { out: [L.err(`fatal: repository '${url}' not found`), L.dim(s.fork ? `git clone ${SSH_FORK}` : "fork it first: gh repo fork orbit-ui/orbit")] };
  const auth = sshBlock(s, url);
  if (auth) return { out: auth };
  const r = emptyRepo();
  const added = copyCommits(src, r, src.branches.main);
  r.branches.main = src.branches.main;
  r.remotes["origin/main"] = r.branches.main;
  r.upstream.main = "origin/main";
  r.index = treeOf(r, r.branches.main);
  r.work = treeOf(r, r.branches.main);
  s.local = r;
  s.urls = { origin: url };
  return {
    out: [L.out("Cloning into 'orbit'..."), L.dim(`Receiving objects: 100% (${added.length * 4}/${added.length * 4}), done.`), L.dim("(you're now inside orbit/)"), ...(src === s.up ? [L.warn(`⚠ that's the upstream repo. You can read it, but you can't push to it. Contributors clone their FORK.`)] : [])],
    fx: added.map((c) => ({ kind: "travel", from: `${keyOf(s, src)}:${c}`, to: `L:${c}`, color: "#22d3ee" })),
  };
}

export function runOss(prev: OssState, line: string): RunResult<OssState> {
  const s: OssState = structuredClone(prev);
  const toks = tokenize(line.trim());
  const [cmd, sub] = toks;
  if (!cmd) return { state: prev, out: [] };
  if (cmd === "clear") return { state: prev, out: [], clear: true };
  if (cmd === "help") return { state: prev, out: [L.info("keys   ssh-keygen -t ed25519 · cat ~/.ssh/id_ed25519.pub · gh ssh-key add … · ssh -T git@github.com"), L.info("gh     issue view 42 · repo fork orbit-ui/orbit · repo sync · pr create|view|checks|edit|list"), L.info("git    clone · remote add|-v|set-url · fetch upstream · switch -c · stash · cherry-pick · rebase · commit --amend · push [--force-with-lease] · blame"), L.info("files  ls · cat · echo '…' > file")] };
  if (cmd === "gh") return { state: s, ...gh(s, toks.slice(1)) };
  if (cmd === "ssh-keygen") {
    if (s.key) return { state: prev, out: [L.warn("~/.ssh/id_ed25519 already exists. Overwrite (y/n)? n")] };
    s.key = true;
    return { state: s, out: [L.out("Generating public/private ed25519 key pair."), L.ok("Your identification has been saved in ~/.ssh/id_ed25519"), L.ok("Your public key has been saved in ~/.ssh/id_ed25519.pub")] };
  }
  if (cmd === "ssh") {
    if (!toks.includes("git@github.com")) return { state: prev, out: [L.err("try: ssh -T git@github.com")] };
    return { state: prev, out: s.keyOnGh ? [L.ok("Hi you! You've successfully authenticated, but GitHub does not provide shell access.")] : [L.err("git@github.com: Permission denied (publickey).")] };
  }
  if ((cmd === "cat" || cmd === "ls") && toks[1]?.startsWith("~/.ssh")) {
    if (!s.key) return { state: prev, out: [L.err(`${cmd}: ${toks[1]}: No such file or directory`)] };
    if (cmd === "ls") return { state: prev, out: [L.info("id_ed25519   id_ed25519.pub" + (s.keyOnGh ? "   known_hosts" : ""))] };
    return { state: prev, out: toks[1].endsWith(".pub") ? [L.out("ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOrbitDEMOkey you@laptop")] : [L.red("-----BEGIN OPENSSH PRIVATE KEY-----"), L.red("(this one never leaves your laptop)")] };
  }
  if (cmd === "cd") return { state: prev, out: s.local ? [L.dim("already inside orbit/")] : [L.err("cd: orbit: No such file or directory")] };
  if (cmd !== "git") {
    if (!s.local) return { state: prev, out: cmd === "ls" ? [] : [L.err(`${cmd}: nothing here yet. Fork and clone first.`)] };
    const res = fileCmd(s.local.work, toks);
    return res ? { state: s, out: res } : { state: prev, out: [L.err(`${cmd}: command not found`)] };
  }
  if (sub === "clone") return { state: s, ...clone(s, toks[2] ?? "") };
  const r = s.local;
  if (!r) return { state: prev, out: [L.err("fatal: not a git repository"), L.dim(s.fork ? `git clone ${SSH_FORK}` : "gh repo fork orbit-ui/orbit")] };
  if (sub === "remote") {
    const [verb, name, url] = toks.slice(2);
    if (verb === "add") { if (s.urls[name]) return { state: prev, out: [L.err(`error: remote ${name} already exists.`)] }; return { state: s, out: remoteAdd(s, name, url ?? "") }; }
    if (verb === "set-url") { if (!s.urls[name]) return { state: prev, out: [L.err(`error: No such remote '${name}'`)] }; return { state: s, out: remoteAdd(s, name, url ?? "") }; }
    if (verb === "remove" || verb === "rm") { delete s.urls[name]; for (const k of Object.keys(r.remotes)) if (k.startsWith(name + "/")) delete r.remotes[k]; return { state: s, out: [] }; }
    return { state: prev, out: Object.entries(s.urls).flatMap(([n, u]) => [L.out(`${n.padEnd(9)} ${u} (fetch)`), L.out(`${n.padEnd(9)} ${u} (push)`)]) };
  }
  if (sub === "fetch") {
    const names = toks.includes("--all") ? Object.keys(s.urls) : [toks[2] ?? "origin"];
    const res = names.map((n) => fetchRemote(s, n));
    const out = res.flatMap((x) => x.out);
    return { state: s, out: out.length ? out : [L.dim("(nothing new)")], fx: res.flatMap((x) => x.fx) };
  }
  if (sub === "pull") {
    const pos = toks.slice(2).filter((a) => !a.startsWith("-"));
    const up = r.upstream[r.head];
    const name = pos[0] ?? up?.split("/")[0];
    if (!name) return { state: s, out: [L.err("There is no tracking information for the current branch.")] };
    const f = fetchRemote(s, name);
    if (f.out.some((l) => l.t === "err")) return { state: s, out: f.out };
    const ref = pos[0] ? `${name}/${pos[1] ?? r.head}` : up;
    if (!r.remotes[ref]) return { state: s, out: [...f.out, L.err(`fatal: couldn't find remote ref ${ref}`)] };
    return { state: s, out: [...f.out, ...doMerge(r, r.remotes[ref], ref)], fx: f.fx };
  }
  if (sub === "push") return { state: s, ...push(s, toks.slice(2)) };
  return { state: s, out: gitCmd(r, toks.slice(1)) };
}

export const ossEngine: LabEngine<OssState> = {
  init: initOss,
  run: runOss,
  prompt: (s) => (s.local ? `you@laptop:~/orbit (${s.local.head}${s.local.rebasing ? "|REBASE" : s.local.merging ? "|MERGING" : ""})$` : "you@laptop:~$"),
  scene: (s) => {
    const open = s.prs.filter((p) => p.state === "open").map((p) => ({ ...p, ci: s.conflict ? ("fail" as const) : undefined }));
    const views = [
      { repo: s.up, y: s.local ? 6.4 : 3.6, title: `GitHub · ${UP}  (upstream)`, prefix: "U", remote: true, prs: s.prs.filter((p) => p.state === "merged") },
      ...(s.fork ? [{ repo: s.fork, y: s.local ? 2.4 : -1.2, title: `GitHub · ${FORK}  (your fork)`, prefix: "F", remote: true, prs: open }] : []),
      ...(s.local ? [{ repo: s.local, y: -1.6, title: "your laptop · ~/orbit", prefix: "L" }] : []),
    ];
    const spec = gitScene(views);
    if (views.length === 3) { spec.focus = [spec.focus[0], 2.6, 0]; spec.dist += 6; }
    return spec;
  },
  words: ["ssh-keygen", "-t", "ed25519", "ssh", "-T", "git@github.com", "gh", "ssh-key", "add", "~/.ssh/id_ed25519.pub", "issue", "view", "repo", "fork", UP, "sync", "pr", "create", "--title", "--body", "checks", "edit", "git", "clone", SSH_FORK, SSH_UP, "remote", "-v", "upstream", "origin", "fetch", "pull", "push", "-u", "--force-with-lease", "--delete", "switch", "-c", "fix/aria-pressed", "stash", "pop", "list", "cherry-pick", "upstream/a11y-helpers", "rebase", "upstream/main", "--continue", "--abort", "add", "commit", "-m", "--amend", "log", "--oneline", "blame", "branch", "-D", "status", "cat", "echo", "src/toggle.js", "CONTRIBUTING.md", "help", "clear"],
};
