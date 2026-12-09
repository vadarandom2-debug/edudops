// "Git, I messed up": pick what happened, get the exact commands, what they do, and what to watch out for.

import { str, type Finding, type Tool } from "./types";

type Fix = { label: string; group: string; cmds: (b: string, n: string) => string; what: string; warn?: string; safe?: boolean };

const FIXES: Record<string, Fix> = {
  "undo-commit": { group: "Undo", label: "Undo my last commit, keep the changes", safe: true,
    cmds: () => "git reset --soft HEAD~1\n# your changes are back, still staged\ngit status",
    what: "Moves the branch back one commit. Your edits stay staged, ready to commit again the right way.",
    warn: "Only for commits you haven't pushed. Already pushed? Use \"Undo a commit that's already pushed\"." },
  "amend-message": { group: "Undo", label: "Fix the message of my last commit", safe: true,
    cmds: () => 'git commit --amend -m "fix: payment timeout on checkout"',
    what: "Replaces the last commit with one that has the new message. Nothing else changes.",
    warn: "Rewrites the commit. If it was pushed, you'd need git push --force-with-lease, which breaks teammates who pulled it." },
  "forgot-file": { group: "Undo", label: "Add a forgotten file to my last commit", safe: true,
    cmds: () => "git add path/to/forgotten-file\ngit commit --amend --no-edit",
    what: "Folds the file into the last commit and keeps its message.", warn: "Same as amend: fine before pushing, a force-push after." },
  "unstage": { group: "Undo", label: "Unstage a file I added by mistake", safe: true,
    cmds: () => "git restore --staged path/to/file\n# everything: git restore --staged .",
    what: "Takes the file out of the next commit. Your edits in the file are untouched." },
  "discard-file": { group: "Undo", label: "Throw away my changes to one file",
    cmds: () => "git restore path/to/file",
    what: "Puts the file back the way it was in the last commit.", warn: "The edits are gone for good: Git never saw them, so reflog can't bring them back." },
  "discard-all": { group: "Undo", label: "Throw away ALL my local changes",
    cmds: () => "git stash push -u -m \"just in case\"   # safety net\n# or, for real:\ngit restore .\ngit clean -fd       # also deletes new, untracked files",
    what: "Returns the folder to the last commit. The stash line is the safer version: you can get it back with git stash pop.",
    warn: "git clean -fd deletes untracked files permanently. Run git clean -nd first to see what would go." },
  "revert-pushed": { group: "Undo", label: "Undo a commit that's already pushed", safe: true,
    cmds: () => "git log --oneline -5        # find the bad commit\ngit revert <sha>\ngit push",
    what: "Adds a new commit that cancels the bad one. History stays intact, so nobody else's clone breaks. This is how you roll back on a shared branch like main." },
  "committed-to-main": { group: "Branches", label: "I committed to main instead of a new branch",
    cmds: (b, n) => `git branch ${n}              # keep the work on a new branch\ngit reset --hard origin/${b}   # put ${b} back where the remote is\ngit switch ${n}`,
    what: "Your commits move to {n}; {b} goes back to match the remote. Then push {n} and open a pull request.",
    warn: "Only if you haven't pushed {b}. reset --hard also drops any uncommitted changes, so commit or stash them first." },
  "move-uncommitted": { group: "Branches", label: "Move uncommitted work to another branch", safe: true,
    cmds: (_b, n) => `git switch -c ${n}\n# existing branch instead:\ngit stash\ngit switch ${n}\ngit stash pop`,
    what: "Uncommitted changes travel with you when you switch, so creating the branch is usually all it takes." },
  "update-branch": { group: "Branches", label: "Update my branch with the latest main", safe: true,
    cmds: (b) => `git fetch origin\ngit rebase origin/${b}\n# conflicts? fix the files, then:\ngit add .\ngit rebase --continue\ngit push --force-with-lease`,
    what: "Replays your commits on top of the newest {b}, for a clean, linear history.",
    warn: "Rebase rewrites your branch, so the push needs --force-with-lease. On a branch others also push to, use git merge origin/{b} instead." },
  "diverged": { group: "Branches", label: "git pull says my branch has diverged", safe: true,
    cmds: () => "git pull --rebase\n# make it the default:\ngit config --global pull.rebase true",
    what: "You and the remote both have new commits. --rebase puts yours on top of theirs instead of making a merge commit." },
  "rename-branch": { group: "Branches", label: "Rename a branch", safe: true,
    cmds: (_b, n) => `git branch -m old-name ${n}\ngit push -u origin ${n}\ngit push origin --delete old-name`,
    what: "Renames locally, pushes the new name, then removes the old one from the remote." },
  "deleted-branch": { group: "Recover", label: "Recover a deleted branch", safe: true,
    cmds: (_b, n) => `git reflog                   # find the last commit of the branch\ngit branch ${n} <sha>`,
    what: "The reflog remembers where HEAD has been for about 90 days. Point a new branch at the last commit you had." },
  "lost-commit": { group: "Recover", label: "I lost commits after a reset or rebase", safe: true,
    cmds: () => "git reflog\n# e.g. a1b2c3d HEAD@{4}: commit: add retry to payments\ngit branch rescue a1b2c3d\n# or go straight back:\ngit reset --hard HEAD@{4}",
    what: "Commits are almost never really gone. reflog lists every position HEAD had; branch off the one you want." },
  "abort-merge": { group: "Recover", label: "Get me out of this merge / rebase", safe: true,
    cmds: () => "git merge --abort\n# or, during a rebase:\ngit rebase --abort\n# or a cherry-pick:\ngit cherry-pick --abort",
    what: "Puts everything back exactly as it was before the merge or rebase started." },
  "pushed-secret": { group: "Oh no", label: "I pushed a password or key",
    cmds: () => "# 1. ROTATE THE SECRET NOW (revoke the key, change the password)\n# 2. stop tracking the file\ngit rm --cached .env\necho .env >> .gitignore\ngit commit -m \"stop tracking .env\"\n# 3. remove it from all history (needs git-filter-repo)\ngit filter-repo --path .env --invert-paths\ngit push --force --all",
    what: "Rotating comes first: bots scan GitHub for keys within minutes, and cleaning history doesn't remove copies people or bots already pulled.",
    warn: "filter-repo rewrites every commit. Tell the team: everyone must re-clone. Turn on GitHub push protection / secret scanning so it can't happen again." },
  "big-file": { group: "Oh no", label: "Push rejected: file is too large",
    cmds: () => "git rm --cached path/to/big.zip\necho \"*.zip\" >> .gitignore\ngit commit --amend --no-edit\n# if it is in older commits too:\ngit filter-repo --path path/to/big.zip --invert-paths",
    what: "Removes the file from the commit you're pushing. If you really need big files in git, use Git LFS." },
  "untrack-ignored": { group: "Oh no", label: "A file is still tracked after adding it to .gitignore", safe: true,
    cmds: () => "git rm --cached path/to/file      # folder: git rm -r --cached dir/\ngit commit -m \"stop tracking file\"",
    what: ".gitignore only affects files Git isn't tracking yet. This stops tracking it but keeps your local copy." },
  "squash": { group: "Clean up", label: "Squash my last few commits into one", safe: true,
    cmds: () => 'git reset --soft HEAD~3        # 3 = how many commits\ngit commit -m "feat: retry payments on timeout"',
    what: "Collapses the last 3 commits into one with a single, clear message.", warn: "Rewrites history: only before you push, or on your own feature branch with --force-with-lease." },
  "cherry-pick": { group: "Clean up", label: "Copy one commit to another branch", safe: true,
    cmds: (_b, n) => `git log --oneline              # copy the commit sha\ngit switch ${n}\ngit cherry-pick <sha>`,
    what: "Applies that commit's change on top of the target branch, e.g. a hotfix from main onto a release branch." },
  "who-changed": { group: "Investigate", label: "Who changed this line, and why?", safe: true,
    cmds: () => "git blame -L 40,60 src/payments.js\ngit log -S \"timeoutMs\" --oneline     # commits that added or removed this text\ngit show <sha>",
    what: "blame shows the last commit to touch each line; log -S finds when a piece of code appeared or disappeared." },
  "bisect": { group: "Investigate", label: "Find which commit broke things", safe: true,
    cmds: () => "git bisect start\ngit bisect bad                 # current version is broken\ngit bisect good v2.7.4         # last version that worked\n# test each commit Git checks out, then say:\ngit bisect good   # or: git bisect bad\n# when it names the commit:\ngit bisect reset",
    what: "A binary search through history: 1,000 commits take about 10 tests. Add git bisect run ./test.sh to let it test by itself." },
};

export const GIT_RESCUE: Tool = {
  id: "git-rescue", name: "Git Rescue: I Messed Up", cat: "devops", keywords: "undo reset revert reflog recover branch amend rebase merge conflict secret oops",
  blurb: "Pick what went wrong in Git and get the exact commands to fix it, what they do, and the warnings to read before you run them.",
  fields: [
    { id: "what", kind: "select", label: "What happened?", init: "committed-to-main", options: Object.entries(FIXES).map(([k, f]) => [k, `${f.group}: ${f.label}`]) },
    { id: "b", kind: "text", label: "Main branch name", init: "main", rows: 1, mono: true },
    { id: "n", kind: "text", label: "Other / new branch name", init: "fix/checkout-timeout", rows: 1, mono: true },
  ],
  run(v) {
    const f = FIXES[str(v, "what")] ?? FIXES["undo-commit"];
    const b = str(v, "b").trim() || "main", n = str(v, "n").trim() || "my-branch";
    const fill = (s: string) => s.replace(/\{b\}/g, b).replace(/\{n\}/g, n);
    const findings: Finding[] = [{ sev: "info", title: "What this does", why: fill(f.what), lesson: "git-branches-undo" }];
    if (f.warn) findings.push({ sev: f.safe ? "info" : "warn", title: f.safe ? "Good to know" : "Read this before running", why: fill(f.warn) });
    if (!f.safe || /reset --hard|clean -f|filter-repo|--force/.test(f.cmds(b, n))) findings.push({ sev: "info", title: "Make a safety branch first", why: "One command and you can always get back to where you are now.", fix: "git branch backup-before-fix" });
    return { stats: [["Situation", f.label]], text: f.cmds(b, n), ext: "sh", findings };
  },
};
