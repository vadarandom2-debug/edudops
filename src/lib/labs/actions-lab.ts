import { L, type Lab, type LastCmd } from "./types";
import { newCommit, treeOf } from "./git";
import { WF, actionsEngine, trigger, type ActState } from "./actions";

const ran = (l: LastCmd, re: RegExp) => re.test(l.raw.trim());
const said = (l: LastCmd, re: RegExp) => l.out.some((x) => re.test(x.s));
const last = (s: ActState, wf: string, ref?: string) => [...s.runs].reverse().find((x) => x.wf === wf && (!ref || x.ref === ref));
const mainGreen = (s: ActState) => { const x = last(s, "CI", "main"); return !!x && x.ok && x.sha === s.remote.branches.main; };

export const actionsLab: Lab<ActState> = {
  id: "github-actions",
  title: "GitHub Actions",
  kicker: "Lab 07",
  story: { title: "Robots at Work: CI/CD for pizza-tracker", tagline: "CI has been red for a week and everyone learned to ignore it. Today you make the robots trustworthy again." },
  blurb: "Read real workflow YAML, debug failing runs from their logs, ship a tag-triggered deploy with an encrypted secret, protect main with required checks, run jobs by hand, and revert a breaking change through a PR.",
  color: "#60a5fa",
  icon: "github-actions",
  article: "cicd-fundamentals",
  acts: ["Meet the robots", "Red to green", "Release", "Guard main", "On demand", "Robots catch humans"],
  narrator: { name: "Maya", role: "Release captain", channel: "#pizza-tracker-ci", initial: "M" },
  welcome: [
    L.dim("you@laptop · ~/pizza-tracker is already cloned · remote: github.com/edudops/pizza-tracker"),
    L.red("✗ CI on main: failing for 7 days · 2 failed runs nobody looked at"),
    L.dim("type `help` for commands · Tab completes"),
  ],
  legend: [["#4ade80", "step passed"], ["#fb7185", "step failed"], ["#5b566b", "step skipped"], ["#fcd34d", "secrets vault"], ["#f59e0b", "your push"]],
  finale: "CI is green and required, deploys ship on tags with a masked secret, nightly e2e runs on a schedule or by hand, and when someone broke main you fixed it with a revert PR in minutes. That's a team that trusts its robots.",
  engine: actionsEngine,
  missions: [
    // ACT 1 · Meet the robots
    {
      id: "ls", act: 0, title: "Where robots live", xp: 10,
      say: "Hey! Every GitHub Actions workflow is just a YAML file in one special folder. Look inside.",
      brief: "List the workflow files.",
      hints: ["ls .github/workflows"], learn: "Any .yml file in .github/workflows/ is a workflow. GitHub reads it from the commit that triggered the run: change the file, change the robot.",
      check: (_, l) => l.ok && ran(l, /^ls\s+\.github\/workflows/),
    },
    {
      id: "yaml", act: 0, title: "Read the recipe", xp: 15,
      say: "Open ci.yml. Find three things: WHEN it runs (on:), WHERE (runs-on:), and WHAT (steps:).",
      brief: "Print .github/workflows/ci.yml.",
      hints: ["cat .github/workflows/ci.yml"], learn: "`on:` = triggers (push, pull_request, schedule, workflow_dispatch). `jobs:` run on fresh VMs (`runs-on`). `uses:` pulls a reusable action, `run:` executes a shell command.",
      check: (_, l) => l.ok && ran(l, /^cat\s+\.github\/workflows\/ci\.ya?ml/),
    },
    {
      id: "list", act: 0, title: "The wall of red", xp: 10,
      say: "Now the history. How long has main been failing?",
      brief: "List recent workflow runs.",
      hints: ["gh run list"], learn: "Every run records the workflow, the branch or tag, the event that triggered it, and its result. A CI that's always red is worse than none: people stop looking.",
      check: (_, l) => l.ok && ran(l, /^gh\s+run\s+list/),
    },
    // ACT 2 · Red to green
    {
      id: "log", act: 1, title: "Read the failure", xp: 20,
      say: "Don't guess. Open the failed run's log. Just the failing step.",
      brief: "Show the log of the failed step.",
      hints: ["gh run view --log-failed"], learn: "`gh run view ID --log-failed` prints only the failing step's output. Read the LAST error line first: that's usually the real one.",
      check: (_, l) => ran(l, /^gh\s+run\s+view/) && said(l, /EBADENGINE|Unsupported engine/),
    },
    {
      id: "sed", act: 1, title: "Fix the recipe", xp: 20,
      say: "package.json says Node ≥ 18, the workflow installs Node 14. Bump it to 20 in ci.yml.",
      brief: "Change node-version from 14 to 20 in ci.yml.",
      hints: ["sed -i 's/node-version: 14/node-version: 20/' .github/workflows/ci.yml", "git diff"], learn: "Keep CI's runtime in sync with what you run in production. Many teams read it from one place (`node-version-file: .nvmrc`) so it can't drift again.",
      check: (s) => Number(/node-version:\s*(\d+)/.exec(s.local.work[WF + "ci.yml"] ?? "")?.[1]) >= 18,
    },
    {
      id: "green", act: 1, title: "Make main green", xp: 35, boss: true,
      say: "Boss ⚔ Commit the fix, push it, and watch the run go green. Pushing is all it takes: the push IS the trigger.",
      brief: "Commit and push the workflow fix, then watch CI pass on main.",
      hints: ["git add .github/workflows/ci.yml", 'git commit -m "ci: run on Node 20"', "git push", "gh run watch"],
      learn: "`on: push: branches: [main]` means every push to main starts a run on that exact commit. `gh run watch` follows it live. Green main = you can trust what's on it.",
      check: (s) => mainGreen(s),
    },
    // ACT 3 · Release
    {
      id: "tag", act: 2, title: "Tag a release", xp: 20,
      say: "deploy.yml runs on tags that start with v. Tag this commit v1.0.0 and push the tag.",
      brief: "Create tag v1.0.0 and push it to GitHub.",
      hints: ["cat .github/workflows/deploy.yml", "git tag v1.0.0", "git push origin v1.0.0"], learn: "`on: push: tags: [\"v*\"]` turns a tag into a deploy button. Tags are pushed separately from branches: `git push origin v1.0.0` (or `--tags`).",
      check: (s) => !!last(s, "Deploy"),
    },
    {
      id: "why401", act: 2, title: "Why 401?", xp: 15,
      say: "Deploy failed. Read the log. Look at what DEPLOY_TOKEN was set to.",
      brief: "Show the failed deploy's log.",
      hints: ["gh run view --log-failed"], learn: "`$" + "{{ secrets.DEPLOY_TOKEN }}` reads an encrypted repo secret. A secret that doesn't exist silently becomes an EMPTY string, so the deploy tried with no token at all.",
      check: (_, l) => ran(l, /^gh\s+run\s+view/) && said(l, /401/),
    },
    {
      id: "secret", act: 2, title: "Hand the robot a key", xp: 35, boss: true,
      say: "Boss ⚔ Store DEPLOY_TOKEN as an Actions secret (NEVER in the YAML or the repo), then re-run only the failed job.",
      brief: "Set the DEPLOY_TOKEN secret and re-run the failed deploy until it succeeds.",
      hints: ["gh secret set DEPLOY_TOKEN", "gh run rerun --failed", "gh run watch"],
      learn: "Secrets are encrypted, shown as *** in logs, and not passed to workflows from forks. `gh run rerun --failed` re-runs the same commit with today's secrets: no new commit needed.",
      check: (s) => !!last(s, "Deploy")?.ok,
    },
    // ACT 4 · Guard main
    {
      id: "gh006", act: 3, title: "Main is protected now", xp: 15,
      say: "I just turned on branch protection: main needs a PR with green CI. Try the old habit anyway: add a CI badge line to README.md, commit and push straight to main.",
      setup: (s) => { s.protect = true; return { state: s, out: [L.warn("🛡 @maya enabled branch protection on main: require a pull request · require status check 'CI / test'")] }; },
      brief: "Commit a README change on main and try to push it.",
      hints: ['echo "![CI](https://github.com/edudops/pizza-tracker/actions/workflows/ci.yml/badge.svg)" >> README.md', 'git commit -am "docs: add CI badge"', "git push"],
      learn: "GH006 = a branch protection rule said no. Protection turns 'please use PRs' from a team habit into a guarantee, for everyone including admins (if you tick that box).",
      check: (_, l) => said(l, /GH006/),
    },
    {
      id: "pr", act: 3, title: "Take the PR road", xp: 25,
      say: "Your commit is stuck on local main. Move it to a branch (the commit comes along), push that, and open a PR. CI runs on PRs too.",
      brief: "Put the commit on a branch, push it and open a PR.",
      hints: ["git switch -c docs/ci-badge", "git push -u origin docs/ci-badge", "gh pr create --fill"],
      learn: "`git switch -c NAME` creates a branch at your current commit. `on: pull_request` runs CI on the PR's code before it reaches main. `--fill` uses the commit message as the title.",
      check: (s) => s.prs.some((p) => p.state === "open" && s.runs.some((x) => x.event === "pull_request" && x.ref === p.head)),
    },
    {
      id: "merge", act: 3, title: "Merge on green", xp: 20,
      say: "Check the PR's status, then squash-merge it and delete the branch.",
      brief: "Squash-merge the PR once its checks pass.",
      hints: ["gh pr checks", "gh pr merge --squash --delete-branch"], learn: "Required checks gate the merge button. Squash merge turns the PR into one tidy commit on main, and that commit triggers CI on main again.",
      check: (s) => s.prs.some((p) => p.state === "merged"),
    },
    {
      id: "reset", act: 3, title: "Untangle local main", xp: 25,
      say: "Your local main still has the original badge commit, but GitHub has the squashed version. Don't merge them: point local main at GitHub's main.",
      brief: "Make local main exactly match origin/main.",
      hints: ["git switch main", "git fetch", "git reset --hard origin/main", "git log --oneline"],
      learn: "`git reset --hard origin/main` moves your branch to GitHub's commit and discards local differences. Safe here because the change already landed via the PR. Always fetch first.",
      check: (s) => s.local.head === "main" && s.local.branches.main === s.remote.branches.main,
    },
    // ACT 5 · On demand
    {
      id: "dispatch", act: 4, title: "Push the button", xp: 20,
      say: "nightly.yml runs at 03:00 UTC, but QA wants an e2e run NOW. Check its triggers, then start it by hand.",
      brief: "Manually trigger the Nightly workflow.",
      hints: ["cat .github/workflows/nightly.yml", "gh workflow run nightly.yml"], learn: "`schedule: - cron: \"0 3 * * *\"` = 03:00 UTC daily (same 5 fields as Linux cron). `workflow_dispatch:` adds a 'Run workflow' button, and `gh workflow run` presses it.",
      check: (s) => !!last(s, "Nightly"),
    },
    // ACT 6 · Robots catch humans
    {
      id: "culprit", act: 5, title: "Who broke main?", xp: 20,
      say: "🚨 @arjun (admin) bypassed protection and pushed straight to main 10 minutes ago. CI is red. Pull, and find out what broke.",
      setup: (s) => {
        const R = s.remote;
        R.head = "main";
        const tree = treeOf(R, R.branches.main);
        tree[WF + "ci.yml"] = tree[WF + "ci.yml"].replace("- run: npm test", "- run: npm run tset");
        const c = newCommit(R, "ci: speed up tests", [R.branches.main], tree, "arjun");
        R.branches.main = c.id;
        trigger(s, "push", "main", c.id);
        return { state: s, out: [L.red("📣 @arjun pushed to main (bypassing branch protection): ci: speed up tests · ✗ CI failed")] };
      },
      brief: "Pull the new commit and read the failing log.",
      hints: ["git pull", "gh run view --log-failed"], learn: "The run's log plus `git log` tells you which commit broke what. Note who it was only so you can ask them; the fix matters more than the blame.",
      check: (_, l) => ran(l, /^gh\s+run\s+view/) && said(l, /Missing script/),
    },
    {
      id: "revert", act: 5, title: "Revert through a PR", xp: 45, boss: true,
      say: "Final boss ⚔ Don't hand-edit under pressure. Revert @arjun's commit on a branch, PR it, let CI prove it, merge. Main must end green.",
      brief: "Revert the bad commit via a PR and get CI green on main.",
      hints: ["git switch -c fix/revert-ci", "git revert HEAD", "git push -u origin fix/revert-ci", "gh pr create --fill", "gh pr merge --squash --delete-branch", "gh run list"],
      learn: "`git revert` makes a NEW commit that undoes an old one: safe on shared branches, history intact. With protection, even the fix goes through CI. That's the point: the robots check everyone, including you at 2 a.m.",
      check: (s) => mainGreen(s) && !/tset/.test(s.remote.commits[s.remote.branches.main].files[WF + "ci.yml"] ?? ""),
    },
  ],
};
