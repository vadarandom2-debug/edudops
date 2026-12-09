import { L, type Lab, type LastCmd } from "./types";
import { ancestors, newCommit, treeOf } from "./git";
import { githubEngine, URL, type HubState } from "./github";

const ran = (l: LastCmd, re: RegExp) => l.ok && re.test(l.raw.trim());
const loc = (s: HubState) => s.local;
const featureTip = (s: HubState) => {
  const r = loc(s);
  return r && r.head !== "main" && r.branches[r.head] && r.branches[r.head] !== r.branches.main ? r.branches[r.head] : undefined;
};

export const githubLab: Lab<HubState> = {
  id: "github",
  title: "GitHub Flow",
  kicker: "Lab 05",
  story: { title: "Ship It: your first week on the team", tagline: "New job at Rocket Pizza. One issue with your name on it, a team watching, and a release on Friday." },
  blurb: "Two worlds side by side, your laptop and GitHub. Pick up an issue, keep secrets out, survive a red CI, get reviewed, merge, and cut a release.",
  color: "#a78bfa",
  icon: "github",
  article: "github-for-devops",
  acts: ["Join the team", "Pick up an issue", "Pull request", "Stay in sync", "Release day"],
  narrator: { name: "Maya", role: "Tech lead", channel: "#team-web", initial: "M" },
  welcome: [
    L.dim(`Team repo: ${URL}`),
    L.dim("git 2.47 and the gh CLI are installed and logged in · type `help`"),
  ],
  legend: [["#a78bfa", "GitHub (top)"], ["#f59e0b", "laptop / push"], ["#22d3ee", "pull / clone"], ["#f43f7f", "open PR"], ["#fcd34d", "release tag"]],
  finale: "Issue closed, PR merged through CI and review, a conflict-free sync, and a tagged release that deployed itself. That's the GitHub flow real teams run every day.",
  engine: githubEngine,
  missions: [
    // ACT 1 · Join the team
    {
      id: "clone", act: 0, title: "Get the code", xp: 15,
      say: "Welcome to the web team! 🎉 Our code lives on GitHub, up in the purple cloud. Clone it to your laptop and watch the commits rain down.",
      brief: "Clone the rocket-pizza repository.",
      hints: [`git clone ${URL}`], learn: "`git clone` copies the entire history and sets up a remote called origin pointing at GitHub.",
      check: (s) => !!loc(s),
    },
    {
      id: "remote", act: 0, title: "Meet origin", xp: 10,
      say: "That GitHub copy is called origin. Check where you'll push to and pull from.",
      brief: "Show the remote URLs.",
      hints: ["git remote -v"], learn: "`origin` is just a nickname for the GitHub URL. `origin/main` is your last-known copy of GitHub's main.",
      check: (_, l) => ran(l, /^git remote/),
    },
    {
      id: "history", act: 0, title: "Read the history", xp: 10,
      say: "Skim the history so you know who built what. Arjun shipped the menu endpoint last week.",
      brief: "Show the commit log, one line per commit.",
      hints: ["git log --oneline"], learn: "`git log --oneline` is a quick read of history. Add `--graph` to see branches and merges.",
      check: (_, l) => ran(l, /^git log/),
    },
    // ACT 2 · Pick up an issue
    {
      id: "issues", act: 1, title: "What needs doing?", xp: 10,
      say: "We track all work as GitHub issues. See what's open. There's one assigned to you 👀",
      brief: "List the open issues.",
      hints: ["gh issue list"], learn: "Issues are the to-do list of a repo: bugs, features, docs. Labels like `good first issue` help newcomers find a starting point.",
      check: (_, l) => ran(l, /^gh issue list/),
    },
    {
      id: "issue7", act: 1, title: "Read your issue", xp: 10,
      say: "#7 is yours. Read it carefully, and the comments too. Reviewers love it when you read the comments.",
      brief: "Open issue #7.",
      hints: ["gh issue view 7"], learn: "Read the whole issue, comments included, before you write code. Half of all review feedback is already in there.",
      check: (_, l) => ran(l, /^gh issue view #?7\b/),
    },
    {
      id: "secret", act: 1, title: "Keep the secret secret", xp: 25, boss: true,
      say: "To run the app locally you need the payments sandbox key. I just dropped it into .env for you. Whatever you do, it must NEVER reach GitHub. Make git ignore it, then check git status.",
      brief: "Add .env to .gitignore so git stops seeing it, then run git status.",
      hints: ["git status", 'echo ".env" >> .gitignore', "git status"],
      learn: "`.gitignore` lists files git should never track. Secrets, build output and `node_modules/` belong there. Leaked keys get scraped by bots within minutes.",
      setup: (s) => {
        const st = structuredClone(s);
        if (st.local) st.local.work[".env"] = "PAYMENTS_KEY=demo-sandbox-not-real\n";
        return { state: st, out: [L.warn("📎 @maya shared a file: .env (payments sandbox key)")] };
      },
      check: (s, l) => { const r = loc(s); return !!r && /(^|\n)\.env\s*(\n|$)/.test(r.work[".gitignore"] ?? "") && !(".env" in r.index) && ran(l, /^git status/); },
    },
    {
      id: "branch", act: 1, title: "Branch off", xp: 10,
      say: "Never commit straight to main. Teams protect it. Create a branch named after the work.",
      brief: "Create and switch to a branch like docs/deploy-guide.",
      hints: ["git switch -c docs/deploy-guide"], learn: "Branch names like `docs/…`, `fix/…`, `feat/…` tell reviewers what's inside before they open it.",
      check: (s) => !!loc(s) && loc(s)!.head !== "main",
    },
    {
      id: "commit", act: 1, title: "Write the docs", xp: 20,
      say: "Add a Deploy section to the README, then commit it, along with the .gitignore. Put 'fixes #7' in the message: GitHub will close the issue automatically when this merges.",
      brief: "Commit a README change whose message contains 'fixes #7'. .env must not be committed.",
      hints: ['echo "## Deploy: run ./deploy.sh" >> README.md', "git add .", 'git commit -m "Add deploy guide, fixes #7"'],
      learn: "Keywords like `fixes #7`, `closes #7` or `resolves #7` in a commit or PR link it to the issue and close it on merge.",
      check: (s) => { const r = loc(s); const t = featureTip(s); return !!r && !!t && /(fix|close|resolve)\w*\s+#7/i.test(r.commits[t].msg) && !(".env" in r.commits[t].files); },
    },
    {
      id: "push", act: 1, title: "Push it up", xp: 15,
      say: "Push your branch to GitHub. The first push of a new branch needs -u to link it to origin.",
      brief: "Push your branch and set its upstream.",
      hints: ["git push -u origin docs/deploy-guide"], learn: "`push -u` sets the upstream once. After that, plain `git push` and `git pull` just work.",
      check: (s) => { const r = loc(s); return !!r && r.head !== "main" && s.remote.branches[r.head] === r.branches[r.head]; },
    },
    // ACT 3 · Pull request
    {
      id: "pr", act: 2, title: "Open a pull request", xp: 20,
      say: "Now ask the team to merge your branch. A pull request is where the review and CI happen.",
      brief: "Create a PR into main.",
      hints: ['gh pr create --title "Add deploy guide" --body "Fixes #7"'], learn: "A PR is a conversation around a diff: description, CI checks, review comments, then merge.",
      check: (s) => s.prs.length > 0,
    },
    {
      id: "ci", act: 2, title: "CI went red", xp: 30, boss: true,
      say: "CI just ran on your PR… and it's red ❌. Read the failing check, fix it on your branch, commit, push, and check again. Pushing to the same branch updates the PR.",
      brief: "Get all CI checks passing on your PR.",
      hints: ["gh pr checks", 'echo "To roll back: ./deploy.sh --rollback" >> README.md', 'git commit -am "Add rollback steps"', "git push", "gh pr checks"],
      learn: "CI runs the same checks on every push. Red CI blocks merge. You fix it with more commits on the same branch, not a new PR.",
      check: (s) => s.prs.some((p) => p.state === "open" && p.ci === "pass"),
    },
    {
      id: "review", act: 2, title: "Get approved", xp: 15,
      say: "Green! ✅ I'll review it now. (In this sandbox you trigger my review yourself. On real GitHub you can't approve your own PR.)",
      brief: "Get an approving review.",
      hints: ["gh pr review --approve"], learn: "Branch protection usually requires green CI and at least one approval. Reviews catch bugs and spread knowledge.",
      check: (s) => s.prs.some((p) => p.approved),
    },
    {
      id: "merge", act: 2, title: "Merge it", xp: 25,
      say: "Approved 🍕 Squash-merge it so main gets one clean commit, and delete the branch. Watch issue #7 close itself.",
      brief: "Squash-merge the PR and delete the branch.",
      hints: ["gh pr merge --squash --delete-branch"],
      learn: "Squash merge turns all your branch commits into one on main. A merge commit keeps them all. Teams pick one style and stick to it.",
      check: (s) => s.prs.some((p) => p.state === "merged") && s.issues.find((i) => i.n === 7)?.state === "closed",
    },
    // ACT 4 · Stay in sync
    {
      id: "sync", act: 3, title: "Sync your laptop", xp: 15,
      say: "GitHub's main moved, but your laptop doesn't know yet. Switch to main and pull.",
      brief: "Bring your local main up to date with GitHub.",
      hints: ["git switch main", "git pull"], learn: "`git pull` = `git fetch` + `git merge`. Pull before starting new work so you build on the latest code.",
      check: (s) => { const r = loc(s); return !!r && r.head === "main" && r.branches.main === s.remote.branches.main; },
    },
    {
      id: "rejected", act: 3, title: "Rejected!", xp: 40, boss: true,
      say: "Quick one: bump the version to 1.0.0 in a VERSION file and push straight to main (I unlocked it for release prep). Heads-up: Arjun is pushing a hotfix right now…",
      brief: "Commit VERSION on main and get it onto GitHub, even though someone pushed first.",
      hints: ['echo "1.0.0" > VERSION', "git add VERSION", 'git commit -m "Bump version to 1.0.0"', "git push", "git pull", "git push"],
      learn: "A rejected push means GitHub has commits you don't. Pull (merge them in), then push. Never force-push a shared branch.",
      setup: (s) => {
        const st = structuredClone(s);
        const R = st.remote;
        const prev = R.branches.main;
        if (!prev) return { state: s };
        R.head = "main";
        const c = newCommit(R, "Hotfix: pepperoni emoji renders once", [prev], { ...treeOf(R, prev), "menu.json": '["margherita","pepperoni 🍕"]\n' }, "arjun");
        R.branches.main = c.id;
        const i = st.issues.find((x) => x.n === 8);
        if (i) i.state = "closed";
        return { state: st, out: [L.warn("📣 @arjun pushed a hotfix to main on GitHub (closes #8)")] };
      },
      check: (s) => {
        const R = s.remote, t = R.commits[R.branches.main];
        return !!t && "VERSION" in t.files && [...ancestors(R, t.id)].some((id) => R.commits[id].msg.startsWith("Hotfix")) && loc(s)?.branches.main === t.id;
      },
    },
    // ACT 5 · Release day
    {
      id: "tag", act: 4, title: "Tag the release", xp: 20,
      say: "It's release day 🚀 Tag the current commit as v1.0.0 and push the tag to GitHub. A tag is a permanent name for one exact commit.",
      brief: "Create tag v1.0.0 and push it.",
      hints: ["git tag v1.0.0", "git push origin v1.0.0"], learn: "Tags mark releases (`v1.0.0`). Unlike branches they never move. Push them explicitly, or all at once with `--tags`.",
      check: (s) => !!s.remote.tags?.["v1.0.0"],
    },
    {
      id: "release", act: 4, title: "Ship 1.0", xp: 40, boss: true,
      say: "Last step: publish the GitHub release. Our Actions workflow deploys to production whenever a release is published. Hit the button 🎉",
      brief: "Create the v1.0.0 release, then check the workflow runs.",
      hints: ['gh release create v1.0.0 --notes "First stable release 🍕"', "gh run list"],
      learn: "Releases package a tag with notes, and can trigger GitHub Actions deploys. Tag → release → deploy is continuous delivery.",
      check: (s) => s.releases.includes("v1.0.0"),
    },
  ],
};
