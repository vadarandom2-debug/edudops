import { L, type Lab, type LastCmd } from "./types";
import { ancestors, newCommit, tip, treeOf } from "./git";
import { CONTRIB_V2, TOGGLE, ossEngine, type OssState } from "./oss";

const ran = (l: LastCmd, re: RegExp) => re.test(l.raw.trim());
const said = (l: LastCmd, re: RegExp) => l.out.some((x) => re.test(x.s));
const BR = "fix/aria-pressed";
const RESOLVED = TOGGLE("Theme", true).trim();
const tipFile = (s: OssState, f: string) => { const r = s.local; const t = r && tip(r); return t ? r.commits[t].files[f] ?? "" : ""; };
const conventional = (m = "") => /^(fix|feat)(\([\w-]+\))?!?: .{6,}/.test(m);

/** an upstream maintainer lands a commit on main */
function upstreamCommit(s: OssState, msg: string, files: Record<string, string>, author: string) {
  const r = s.up;
  r.head = "main";
  const c = newCommit(r, msg, [r.branches.main], { ...treeOf(r, r.branches.main), ...files }, author);
  r.branches.main = c.id;
  return c;
}

export const ossLab: Lab<OssState> = {
  id: "github-oss",
  title: "Open Source",
  kicker: "Lab 06",
  story: { title: "First Contribution: your name in orbit's history", tagline: "A real-world open-source flow: SSH keys, fork, upstream, stash, cherry-pick, rebase, force-with-lease, and the cleanup nobody teaches." },
  blurb: "Contribute to a project you don't own: SSH keys, forks and two remotes, stash, cherry-pick, Conventional Commits with --amend, rebasing through a conflict, --force-with-lease, syncing your fork and blame.",
  color: "#f472b6",
  icon: "github",
  article: "github-for-devops",
  acts: ["Keys", "Fork", "The fix", "Ship it", "Review", "Merged"],
  narrator: { name: "Maya", role: "Your OSS mentor", channel: "#oss-mentoring", initial: "M" },
  welcome: [
    L.dim("you@laptop · github.com/you · 0 contributions to orbit-ui/orbit (so far)"),
    L.info("🪐 orbit-ui/orbit · ⭐ 4.2k · issue #42 is labelled 'good first issue'"),
    L.dim("type `help` for commands · Tab completes"),
  ],
  legend: [["#a78bfa", "upstream (orbit-ui)"], ["#f472b6", "PR"], ["#f59e0b", "you pushed"], ["#22d3ee", "you fetched"], ["#ece9f5", "HEAD"]],
  finale: "Merged! 🎉 Your commit is in orbit's main, `git blame` shows your name, #42 is closed, and your fork is in sync. Keys → fork → branch → rebase → PR → cleanup: that's the whole open-source loop.",
  engine: ossEngine,
  missions: [
    // ACT 1 · Keys
    {
      id: "keygen", act: 0, title: "An identity for your laptop", xp: 10,
      say: "Welcome! GitHub stopped accepting passwords for git years ago. You'll use an SSH key. Make one.",
      brief: "Generate an ed25519 SSH key.",
      hints: ['ssh-keygen -t ed25519 -C "you@example.com"'], learn: "ed25519 is the modern default: short, fast, secure. `-C` is just a label (usually your email). You get id_ed25519 (private, stays here) and id_ed25519.pub (public).",
      check: (s) => !!s.key,
    },
    {
      id: "addkey", act: 0, title: "Tell GitHub about it", xp: 15,
      say: "Give GitHub your PUBLIC key. The gh CLI can upload it. Be very sure which file you hand over.",
      brief: "Add your public key to your GitHub account.",
      hints: ["cat ~/.ssh/id_ed25519.pub", "gh ssh-key add ~/.ssh/id_ed25519.pub --title laptop"], learn: "The .pub file is safe to share: it can only VERIFY you. The private file proves you ARE you, so it never leaves your machine. Same as Settings → SSH keys on github.com.",
      check: (s) => !!s.keyOnGh,
    },
    {
      id: "sshT", act: 0, title: "Test the handshake", xp: 10,
      say: "Test it before anything else. Saves a lot of confusion later.",
      brief: "Test your SSH connection to GitHub.",
      hints: ["ssh -T git@github.com"], learn: "`ssh -T git@github.com` authenticates without opening a shell. 'Hi you!' = key works. 'Permission denied (publickey)' = the key isn't on your account, or isn't loaded.",
      check: (_, l) => ran(l, /^ssh\b/) && said(l, /successfully authenticated/),
    },
    // ACT 2 · Fork
    {
      id: "issue", act: 1, title: "Read the issue", xp: 10,
      say: "Always read the issue first. Maintainers often leave hints on how they want it done.",
      brief: "View issue #42 on orbit-ui/orbit.",
      hints: ["gh issue view 42"], learn: "'good first issue' labels are invitations. Comment before starting on bigger issues, so two people don't fix the same thing.",
      check: (_, l) => ran(l, /^gh\s+issue\s+view\s+#?42/),
    },
    {
      id: "fork", act: 1, title: "Fork it", xp: 15,
      say: "You can't push to orbit-ui/orbit. Nobody outside the team can. So make your own copy on GitHub: a fork.",
      brief: "Fork orbit-ui/orbit to your account.",
      hints: ["gh repo fork orbit-ui/orbit"], learn: "A fork is a server-side copy under your account (you/orbit) that you CAN push to. Pull requests go from your fork's branch to the original's main.",
      check: (s) => !!s.fork,
    },
    {
      id: "clone", act: 1, title: "Clone YOUR fork", xp: 15,
      say: "Now clone your fork (not the original!) using the SSH URL.",
      brief: "Clone git@github.com:you/orbit.git.",
      hints: ["git clone git@github.com:you/orbit.git"], learn: "SSH URLs look like git@github.com:OWNER/REPO.git and use your key. HTTPS URLs work for reading, but pushing needs a token. `origin` now points at your fork.",
      check: (s) => !!s.local && /you\/orbit/.test(s.urls.origin ?? ""),
    },
    {
      id: "remote", act: 1, title: "Add the upstream remote", xp: 15,
      say: "Your fork will fall behind the original. Add a second remote called `upstream` pointing at orbit-ui/orbit so you can pull their changes.",
      brief: "Add a remote named upstream for orbit-ui/orbit.",
      hints: ["git remote add upstream git@github.com:orbit-ui/orbit.git", "git remote -v"], learn: "Convention: `origin` = your fork (you push here), `upstream` = the original (you fetch from here). One repo, two remotes.",
      check: (s) => /orbit-ui\/orbit/.test(s.urls.upstream ?? ""),
    },
    {
      id: "fetch", act: 1, title: "See upstream's branches", xp: 10,
      say: "Your fork only copied main. Fetch upstream to see everything, including @omar's a11y-helpers branch.",
      brief: "Fetch from upstream.",
      hints: ["git fetch upstream", "git branch -a"], learn: "fetch downloads commits and moves remote-tracking refs like upstream/main. It never touches your own branches or files, so it's always safe.",
      check: (s) => !!s.local?.remotes["upstream/a11y-helpers"],
    },
    // ACT 3 · The fix
    {
      id: "branch", act: 2, title: "Branch for the fix", xp: 10,
      say: "Never work on main, not even in a fork. One branch per fix.",
      brief: `Create and switch to a branch named ${BR}.`,
      hints: [`git switch -c ${BR}`], learn: "Branch names like fix/…, feat/…, docs/… tell reviewers what to expect. Your fork's main stays a clean mirror of upstream.",
      check: (s) => s.local?.head === BR,
    },
    {
      id: "cherry", act: 2, title: "Borrow one commit", xp: 20,
      say: "The issue says to build on @omar's helper, but his branch isn't merged. Copy just that one commit onto your branch.",
      brief: "Cherry-pick the tip of upstream/a11y-helpers.",
      hints: ["git cherry-pick upstream/a11y-helpers", "git log --oneline"], learn: "cherry-pick copies a commit's CHANGE onto your branch as a new commit (new id, same author). Great for one commit; for many, rebase or merge instead.",
      check: (s) => !!s.local && s.local.head === BR && !!tipFile(s, "src/a11y.js"),
    },
    {
      id: "edit", act: 2, title: "Write the fix", xp: 15,
      say: "Now the actual fix: the toggle needs `ariaPressed: true`. Rewrite src/toggle.js.",
      brief: "Add ariaPressed: true to the toggle in src/toggle.js.",
      hints: [`echo '${TOGGLE("Dark mode", true).trim()}' > src/toggle.js`, "git diff"], learn: "`git diff` shows unstaged changes line by line. Look at it before every commit: it's your cheapest code review.",
      check: (s) => /ariaPressed/.test(s.local?.work["src/toggle.js"] ?? ""),
    },
    {
      id: "stash", act: 2, title: "Park your work", xp: 20,
      say: "Ping from @lena: 'I just changed CONTRIBUTING on main: rebase on upstream/main before you commit.' Rebase refuses to run with uncommitted changes. Put your work aside for a moment.",
      setup: (s) => { upstreamCommit(s, "docs: require Conventional Commits and rebasing", { "CONTRIBUTING.md": CONTRIB_V2 }, "lena"); return { state: s, out: [L.info("📣 @lena pushed to orbit-ui/orbit main: docs: require Conventional Commits and rebasing")] }; },
      brief: "Stash your uncommitted change.",
      hints: ["git stash", "git stash list"], learn: "`git stash` saves uncommitted changes on a stack and gives you a clean tree. `stash list` shows the stack, `stash pop` brings the newest back.",
      check: (s) => (s.local?.stash?.length ?? 0) > 0 && !/ariaPressed/.test(s.local?.work["src/toggle.js"] ?? ""),
    },
    {
      id: "rebase1", act: 2, title: "Catch up with upstream", xp: 20,
      say: "Clean tree. Now download lena's change and replay your branch on top of it.",
      brief: "Fetch upstream and rebase your branch onto upstream/main.",
      hints: ["git fetch upstream", "git rebase upstream/main"], learn: "Rebase lifts your commits off, moves the branch to the new base, and replays them: linear history, no merge bubbles. That's why many projects ask for it.",
      check: (s) => !!s.local && !s.local.rebasing && ancestors(s.local, tip(s.local)).has(s.up.branches.main) && s.local.head === BR,
    },
    {
      id: "pop", act: 2, title: "Unpark it", xp: 15,
      say: "Bring your work back.",
      brief: "Restore your stashed change.",
      hints: ["git stash pop", "git status"], learn: "`pop` = apply + drop. `apply` keeps it on the stack. If the stash conflicts with new code, you resolve it like a merge conflict.",
      check: (s) => (s.local?.popped ?? 0) > 0 && /ariaPressed/.test(s.local?.work["src/toggle.js"] ?? ""),
    },
    {
      id: "commit", act: 2, title: "Commit it", xp: 10,
      say: "Stage and commit the fix. Any message is fine for now.",
      brief: "Commit your change to src/toggle.js.",
      hints: ["git add src/toggle.js", 'git commit -m "fixed toggle"'], learn: "Small, focused commits are easier to review and to revert.",
      check: (s) => /ariaPressed/.test(tipFile(s, "src/toggle.js")) && !s.local?.rebasing,
    },
    {
      id: "amend", act: 2, title: "Say it the project's way", xp: 20,
      say: "Read CONTRIBUTING.md. 'fixed toggle' will fail their commitlint check. Rewrite your last commit's message. No new commit.",
      brief: "Amend the last commit with a Conventional Commits message.",
      hints: ["cat CONTRIBUTING.md", 'git commit --amend -m "fix(toggle): announce state with aria-pressed"'],
      learn: "Conventional Commits = `type(scope): summary`, e.g. fix:, feat:, docs:. Tools generate changelogs and version bumps from them. `--amend` replaces the last commit: only do it before pushing (or be ready to force-push).",
      check: (s) => !!s.local && conventional(s.local.commits[tip(s.local)!]?.msg) && /ariaPressed/.test(tipFile(s, "src/toggle.js")),
    },
    // ACT 4 · Ship it
    {
      id: "deny", act: 3, title: "The wrong door", xp: 10,
      say: "Quick experiment, so you recognise this error forever: try pushing your branch to upstream.",
      brief: "Push your branch to upstream and read the error.",
      hints: [`git push upstream ${BR}`], learn: "403 = authenticated fine, but not allowed. You don't have write access to other people's repos. That's what forks and PRs are for.",
      check: (_, l) => ran(l, /^git\s+push\s+upstream/) && said(l, /403|denied/),
    },
    {
      id: "push", act: 3, title: "Push to your fork", xp: 15,
      say: "Now the right door: your fork. Set the upstream tracking with -u so plain `git push` works later.",
      brief: `Push ${BR} to origin with tracking.`,
      hints: [`git push -u origin ${BR}`], learn: "`-u` links your local branch to origin/BRANCH. From now on `git push` and `git pull` know where to go.",
      check: (s) => !!s.local && s.fork?.branches[BR] === s.local.branches[BR],
    },
    {
      id: "pr", act: 3, title: "Open the pull request", xp: 25,
      say: "Open a PR from your fork's branch into orbit-ui:main. Title = your commit message, body links the issue.",
      brief: "Create a PR that closes #42.",
      hints: ['gh pr create --title "fix(toggle): announce state with aria-pressed" --body "Closes #42"', "gh pr checks"],
      learn: "`Closes #42` in the PR body auto-closes the issue on merge. A good PR body says what changed, why, and how you tested it.",
      check: (s) => s.prs.some((p) => p.state === "open" && p.head === BR),
    },
    // ACT 5 · Review
    {
      id: "rebase2", act: 4, title: "Resolve the conflict", xp: 40, boss: true,
      say: "Boss ⚔ While you waited, @lena merged #55 which renames the label to 'Theme', on the same line you changed. Your PR now shows conflicts. Rebase onto the new upstream/main and keep BOTH changes.",
      setup: (s) => { upstreamCommit(s, "refactor(toggle): rename label to Theme (#55)", { "src/toggle.js": TOGGLE("Theme") }, "lena"); s.conflict = s.prs.some((p) => p.state === "open"); return { state: s, out: [L.red("📣 @lena merged #55 into main. ⚠ PR #58: This branch has conflicts that must be resolved")] }; },
      brief: "Rebase onto upstream/main, resolve src/toggle.js keeping label Theme AND ariaPressed, and finish the rebase.",
      hints: ["git fetch upstream", "git rebase upstream/main", "cat src/toggle.js", `echo '${RESOLVED}' > src/toggle.js`, "git add src/toggle.js", "git rebase --continue"],
      learn: "In a rebase conflict, HEAD (ours) is the NEW base, and the other side is YOUR commit being replayed. That's the reverse of a merge, and it trips everyone up once. Fix the file, `git add`, then `--continue`.",
      check: (s) => !!s.local && !s.local.rebasing && ancestors(s.local, tip(s.local)).has(s.up.branches.main) && /Theme/.test(tipFile(s, "src/toggle.js")) && /ariaPressed/.test(tipFile(s, "src/toggle.js")) && !/<<<<<<<|>>>>>>>/.test(tipFile(s, "src/toggle.js")),
    },
    {
      id: "lease", act: 4, title: "Force, politely", xp: 30, boss: true,
      say: "Rebase rewrote your commits (new ids), so a plain push gets rejected. Overwrite your fork's branch, but safely.",
      brief: "Update your fork's branch with --force-with-lease.",
      hints: ["git push", "git push --force-with-lease"],
      learn: "`--force` overwrites blindly. `--force-with-lease` only overwrites if the remote is still where you last saw it, so you never wipe a co-author's push. Never force-push shared branches like main.",
      check: (s) => !!s.local && s.fork?.branches[BR] === s.local.branches[BR] && !s.conflict,
    },
    // ACT 6 · Merged
    {
      id: "sync", act: 5, title: "Sync your fork", xp: 35, boss: true,
      say: "🎉 @lena: 'LGTM, thanks!' and squash-merged your PR. Your fork's main and your laptop's main are now behind. Bring both up to date from upstream.",
      setup: (s) => {
        const pr = s.prs.find((p) => p.state === "open");
        if (pr && s.fork?.branches[pr.head]) {
          upstreamCommit(s, `${pr.title} (#${pr.n})`, treeOf(s.fork, s.fork.branches[pr.head]), "you");
          pr.state = "merged";
          const i = s.issues.find((x) => x.n === 42); if (i) i.state = "closed";
        }
        return { state: s, out: [L.ok("📣 @lena squash-merged PR #58 into orbit-ui/orbit main · ✓ closed #42")] };
      },
      brief: "Update your laptop's main from upstream, then push it to your fork.",
      hints: ["git switch main", "git pull upstream main", "git push origin main"],
      learn: "Fork sync loop: `git switch main`, `git pull upstream main`, `git push origin main`. (`gh repo sync` does the GitHub half in one command.) Then start every new branch from a fresh main.",
      check: (s) => !!s.local && s.fork?.branches.main === s.up.branches.main && s.local.branches.main === s.up.branches.main,
    },
    {
      id: "blame", act: 5, title: "See your name", xp: 15,
      say: "Look who wrote the toggle line now. 😎",
      brief: "Show line-by-line authorship of src/toggle.js on main.",
      hints: ["git blame src/toggle.js"], learn: "`git blame` shows who last changed each line and in which commit. Use it to find context (`git show <id>`), not to blame people.",
      check: (s, l) => ran(l, /^git\s+blame/) && said(l, /\(you/) && s.local?.head === "main",
    },
    {
      id: "cleanup", act: 5, title: "Clean up after yourself", xp: 20,
      say: "Delete the branch locally and on your fork. Heads-up: `-d` will refuse. A squash merge creates a NEW commit, so git can't tell your branch was merged.",
      brief: `Delete ${BR} locally and from origin.`,
      hints: [`git branch -d ${BR}`, `git branch -D ${BR}`, `git push origin --delete ${BR}`],
      learn: "`-d` only deletes branches already merged into HEAD; squash merges hide that, so use `-D` once you've confirmed the PR is merged. `git push origin --delete BRANCH` removes it from GitHub.",
      check: (s) => !!s.local && !s.local.branches[BR] && !!s.fork && !s.fork.branches[BR],
    },
  ],
};
