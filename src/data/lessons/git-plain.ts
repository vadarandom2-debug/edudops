import type { Article } from "@/data/curriculum";

// Plain-English Git lessons. Running story: Rocket Pizza (Maya = DevOps, Leo = developer).

export const GIT_SAVE_POINTS: Article = {
  id: "git-plain-english",
  slug: "git-plain-english",
  title: "Git: Save Points for Your Code",
  description: "Version control explained like video-game save points: the three areas, your first commits, and how to look back in time.",
  week: 3,
  readTime: 12,
  xp: 75,
  tags: ["git", "beginner", "plain-english"],
  content: `# Git: Save Points for Your Code

Have you ever played a video game with **save points**? You save before the boss fight. If it goes badly, you load the save and try again. Git gives your code save points. That's really all it is, plus a few clever extras.

## The Problem Git Solves

Before Leo learned Git, his Rocket Pizza folder looked like this:

\`\`\`
menu.html
menu_v2.html
menu_FINAL.html
menu_FINAL_really.html
menu_FINAL_really_LEO_EDIT.html
\`\`\`

Sound familiar? This causes four real problems:

- **Which one is current?** Nobody knows for sure.
- **Two people edit the same file.** One person's work silently disappears.
- **Something breaks.** You can't tell which change caused it.
- **Nobody knows why.** The reason for a change is lost forever.

A **version control system** fixes all four. It records every change: what changed, who changed it, when, and why. Any old version can come back in seconds.

## Three Kinds of Version Control

| Type | How it works | Example | The catch |
|------|-------------|---------|-----------|
| Local | History lives in one folder on one computer | RCS | No teamwork, no backup |
| Centralized | One central server, everyone connects to it | SVN | Server down means everyone is stuck |
| Distributed | Every person has the full history | Git | None worth worrying about. This is why Git won |

[[diagram:git-vcs-types]]

## What Is Git, Really?

Git was written in 2005 by Linus Torvalds, the creator of Linux, to manage the Linux kernel's code. Today almost every software team on earth uses it.

Three ideas make Git special:

- **Snapshots, not edit lists.** Each save (a **commit**) is a photo of your whole project at that moment.
- **Every commit gets a unique ID**, like \`9d02f6e\`. That ID is made from the content itself, so history can't be secretly changed.
- **Everything is local.** Your laptop has the full history, so Git is fast and works offline.

[[diagram:git-commit-chain]]

## Git vs GitHub

People mix these up all the time. They're different things.

| | Git | GitHub |
|--|-----|--------|
| What it is | A program on your computer | A website that stores Git projects |
| Works offline? | Yes | No |
| Made by | Linus Torvalds (open source) | GitHub, owned by Microsoft |
| Main job | Track changes | Share code, review it, run automation |
| Like... | A camera that takes the photos | The shared photo album |

GitHub has cousins that do the same job: **GitLab**, **Bitbucket** and **Azure Repos**. If you know one, you know them all.

## Setting Up Git (Once Per Computer)

Install it:

\`\`\`bash
sudo apt install git        # Ubuntu / Debian
brew install git            # macOS
winget install Git.Git      # Windows
git --version               # check it worked
\`\`\`

Then tell Git who you are. Every commit is signed with this:

\`\`\`bash
git config --global user.name "Leo Rossi"
git config --global user.email "leo@rocketpizza.example"
git config --global init.defaultBranch main
git config --global core.editor "nano"
git config --list
\`\`\`

| Line | What it does |
|------|--------------|
| user.name | The name shown on your commits |
| user.email | The email shown on your commits (use the one on your GitHub account) |
| init.defaultBranch main | New projects start on a branch called main |
| core.editor | Which editor opens when Git needs you to type a message |
| --list | Shows all your settings, so you can double-check |

## The Three Areas: the Most Important Idea in Git

Think about taking a group photo at the pizza shop:

1. **Arranging people** is your **working folder**. You move things around freely.
2. **Deciding who's in the frame** is the **staging area**. You choose exactly what goes in the picture.
3. **Pressing the button** is a **commit**. The photo is saved forever.

[[diagram:git-three-areas]]

Why have a staging area at all? Because you often change five files but only want to save two of them together, with one clear message. Staging lets you pick.

## Your First Repository, Step by Step

Leo starts tracking the Rocket Pizza menu page:

\`\`\`bash
mkdir rocket-menu && cd rocket-menu
git init
echo "# Rocket Pizza Menu" > menu.md
git status
\`\`\`

\`\`\`
On branch main
Untracked files:
  menu.md
\`\`\`

"Untracked" means Git sees the file but isn't watching it yet. Put it on the staging tray, then save:

\`\`\`bash
git add menu.md
git status
git commit -m "Add the menu page"
git log --oneline
\`\`\`

\`\`\`
a1f3c09 Add the menu page
\`\`\`

That's your first save point. Every file is always in one of four states:

| State | Meaning | How it gets there |
|-------|---------|-------------------|
| Untracked | New file Git isn't watching | You create a file |
| Modified | Changed since the last commit | You edit a tracked file |
| Staged | On the tray, ready for the next commit | \`git add\` |
| Committed | Safely saved in history | \`git commit\` |

Handy shortcuts: \`git add .\` stages everything in the folder, and \`git add -p\` lets you pick pieces of a file one by one.

## Writing Good Commit Messages

Your commit message is a note to your future self. Write it like an instruction: "Add", "Fix", "Remove".

| Bad | Good |
|-----|------|
| stuff | Add delivery fee to checkout |
| fixed it | Fix price rounding on large orders |
| asdfgh | Remove unused coupon code |
| update | Update menu with summer pizzas |

## Looking Back: History and Differences

\`\`\`bash
git log                          # full history, newest first
git log --oneline                # one line per commit
git log --oneline --graph --all  # draw the branches too
git log --author="Leo"           # only Leo's commits
git log --since="2 weeks ago"    # only recent ones
git show a1f3c09                 # everything about one commit
git diff                         # edits NOT yet staged
git diff --staged                # edits staged for the next commit
git blame menu.md                # who last changed each line
\`\`\`

| You want to know... | Use |
|---------------------|-----|
| What did I change since my last save? | \`git diff\` |
| What exactly am I about to commit? | \`git diff --staged\` |
| What happened in one commit? | \`git show <id>\` |
| Who wrote this line, and when? | \`git blame <file>\` |

## A Real Story: "Who Changed the Price?"

Monday morning. Customers are being charged **0.99** for a large Margherita instead of **9.99**. Maya doesn't guess. She asks Git:

\`\`\`bash
git log --oneline -S "0.99" -- menu.yml
\`\`\`

\`\`\`
4be7a21 Tidy up menu formatting
\`\`\`

\`-S\` searches history for when that text appeared. A "tidy up" commit from Friday accidentally deleted a 9. Maya runs \`git show 4be7a21\` to see the exact line, then undoes it safely (you'll learn how in the next lesson). Total time: four minutes. Without Git, it would have been an afternoon of detective work.

## Try It Yourself

1. Make a folder called \`my-devops-journey\` and run \`git init\` inside it.
2. Create \`README.md\` with your name and three things you want to learn.
3. Run \`git status\`, then \`git add README.md\`, then \`git status\` again. Notice the change.
4. Commit it with a clear message.
5. Edit the file, run \`git diff\`, then commit again.
6. Run \`git log --oneline\`. You should see two save points.

## Key Takeaways

- Git gives your code **save points** (commits) you can always go back to.
- Changes move through **three areas**: working folder → staging area → repository.
- **Git** is the tool on your laptop; **GitHub** is the website where teams share it.
- Good messages and small commits make history useful when something breaks.

**Next up**: branches, merges and the undo button in [Branches, Merges & Undo](/learn/git-branches-undo).`,
};

export const GIT_BRANCHES_UNDO: Article = {
  id: "git-branches-undo",
  slug: "git-branches-undo",
  title: "Branches, Merges & Undo: Git's Safety Net",
  description: "Work on new ideas without breaking main, fix merge conflicts calmly, and undo almost any mistake.",
  week: 3,
  readTime: 14,
  xp: 100,
  tags: ["git", "branching", "plain-english"],
  content: `# Branches, Merges & Undo: Git's Safety Net

Rocket Pizza has a **test kitchen**. New recipes are tried there first, so the real kitchen keeps serving customers. If the new recipe is great, it goes on the menu. If it's a disaster, nobody outside ever knows.

A Git **branch** is a test kitchen for your code.

## Branches Are Parallel Worlds

- **main** is the real kitchen. It should always work.
- A **feature branch** is a copy where you try something new.
- A branch is cheap: Git just adds a small label. Making one takes a fraction of a second.
- **HEAD** is a "you are here" marker. It points at the branch you're currently on.

## Branch Commands

| Command | What it does |
|---------|--------------|
| \`git branch\` | List your branches (the star marks where you are) |
| \`git switch -c feature/x\` | Create a new branch and move to it |
| \`git switch main\` | Move to an existing branch |
| \`git checkout -b feature/x\` | The older way to create and switch (still everywhere online) |
| \`git branch -m new-name\` | Rename the current branch |
| \`git branch -d feature/x\` | Delete a branch that's already merged |
| \`git branch -D feature/x\` | Force-delete, even if not merged (careful!) |
| \`git branch -a\` | Show local and remote branches |

Name branches so others can guess what's inside: \`feature/track-order\`, \`fix/checkout-timeout\`, \`docs/readme\`.

## A Complete Example: Leo Adds Order Tracking

\`\`\`bash
git switch main
git pull                              # start from the latest main
git switch -c feature/track-order     # new test kitchen
# ...edit tracking.js...
git add tracking.js
git commit -m "Add driver location API call"
# ...more edits...
git commit -am "Show driver on the map"
git switch main                       # back to the real kitchen
git merge feature/track-order         # bring the feature in
git branch -d feature/track-order     # clean up
\`\`\`

[[diagram:git-branch-merge]]

## Two Kinds of Merge

When you merge, Git does one of two things:

- **Fast-forward**: main hasn't changed since you branched. Git simply moves the main label forward. No extra commit.
- **Three-way merge**: both main and your branch have new commits. Git combines them and creates a **merge commit** with two parents.

[[diagram:git-ff-vs-3way]]

On GitHub you'll also see two other ways to bring a branch in:

| Strategy | What history looks like | When teams use it |
|----------|------------------------|-------------------|
| Merge commit | Every commit kept, plus a merge commit | When the full story matters |
| Squash and merge | The whole branch becomes one commit | Most teams: tidy, one commit per feature |
| Rebase | Your commits replayed on top of main, in a straight line | When you want no merge commits at all |

**Golden rule of rebase:** never rebase a branch that other people are also using. Rebasing rewrites commit IDs, and their copies stop matching yours.

## Merge Conflicts, Step by Step

A conflict sounds scary. It just means **two people changed the same line**, and Git won't guess who's right.

Maya changed the Margherita price to 9.99 on main. Leo changed it to 10.49 on his branch. When Leo merges:

\`\`\`
Auto-merging menu.yml
CONFLICT (content): Merge conflict in menu.yml
Automatic merge failed; fix conflicts and then commit the result.
\`\`\`

[[diagram:git-conflict]]

How to fix it calmly:

1. Run \`git status\`. It lists the files "both modified".
2. Open the file. Find the \`<<<<<<<\`, \`=======\` and \`>>>>>>>\` markers.
3. Talk to the other person if you're unsure. (Leo asks Maya: 10.49 is the new price.)
4. Edit the file so it's correct, and **delete all three marker lines**.
5. \`git add menu.yml\`
6. \`git commit\` (Git suggests a message for you).

Panicking? \`git merge --abort\` puts everything back exactly as it was before the merge.

**Tip:** conflicts stay small when branches are short. Merge often, and pull main into your branch every day.

## Undoing Things Safely

Everyone makes mistakes. Git has an undo for almost all of them. The trick is picking the right one.

[[diagram:git-undo-ladder]]

| I want to... | Command |
|--------------|---------|
| Throw away edits to a file I haven't staged | \`git restore menu.yml\` |
| Take a file off the staging tray (keep my edits) | \`git restore --staged menu.yml\` |
| Fix the message or add a forgotten file to my last commit | \`git commit --amend\` |
| Undo a commit that's already pushed and shared | \`git revert <id>\` |
| Undo my last commit but keep the changes | \`git reset --soft HEAD~1\` |
| Undo my last commit and unstage the changes | \`git reset HEAD~1\` |
| Delete my last commit and its changes completely | \`git reset --hard HEAD~1\` |
| Put unfinished work aside to switch branches | \`git stash\` |

The two you'll use most:

\`\`\`bash
# Safe undo for shared history: adds a NEW commit that cancels the old one
git revert 4be7a21

# Park unfinished work in a drawer, do something else, then take it back out
git stash push -m "half-done coupon code"
git switch main
# ...fix something urgent...
git switch feature/coupons
git stash list
git stash pop
\`\`\`

**Rule of thumb:** before you push, you can rewrite your own history (amend, reset). After you push, only use \`revert\`, because other people already have your commits.

## The Secret Rescue Button: git reflog

Ran \`git reset --hard\` and lost a commit? Don't panic yet. Git keeps a private diary of everywhere HEAD has been for about 90 days:

\`\`\`bash
git reflog
\`\`\`

\`\`\`
1c3e9a2 HEAD@{0}: reset: moving to HEAD~1
7f81d04 HEAD@{1}: commit: Add coupon page   <- the "lost" commit
\`\`\`

\`\`\`bash
git reset --hard 7f81d04    # and it's back
\`\`\`

## Ignoring Files with .gitignore

Some files should never be saved in Git: passwords, downloaded libraries, build output, log files. List them in a file called \`.gitignore\` in your project's top folder:

\`\`\`
# libraries anyone can re-download
node_modules/

# secrets: never commit these
.env
*.pem

# build output and logs
dist/
*.log

# junk from your computer
.DS_Store
\`\`\`

| Pattern | Ignores |
|---------|---------|
| \`node_modules/\` | That whole folder |
| \`.env\` | Any file named exactly .env |
| \`!keep.log\` | An exception: do NOT ignore this file |
| \`build/output.txt\` | One specific file |

Already committed a file by accident? Adding it to \`.gitignore\` isn't enough. Untrack it too: \`git rm --cached .env\`.

## A Real Story: The Leaked .env File

Leo commits and pushes a \`.env\` file containing the real database password. Ten minutes later, Maya spots it. What she does, in order:

1. **Change the password first.** Once a secret is pushed, assume someone copied it. Deleting the file doesn't un-leak it, because it's still in the history.
2. Untrack the file and ignore it from now on:

\`\`\`bash
git rm --cached .env
echo ".env" >> .gitignore
git commit -m "Stop tracking .env and ignore it"
git push
\`\`\`

3. Turn on **secret scanning** in GitHub so it blocks the next push that contains a password.

Lesson: \`.gitignore\` goes in on day one, before the first commit.

## Try It Yourself

1. In your \`my-devops-journey\` repo, run \`git switch -c feature/notes\`.
2. Add a file \`git-cheatsheet.md\` with five commands. Make three small commits.
3. Switch back to main and change \`README.md\`. Commit.
4. Merge \`feature/notes\` into main. Was it a fast-forward or a merge commit? Why?
5. Run \`git log --oneline --graph --all\` and find the branch in the drawing.
6. Make a conflict on purpose: change the same line on two branches, merge, and fix it.

## Key Takeaways

- A branch is a **test kitchen**: experiment freely, main stays safe.
- A conflict just means two changes touched the same line. Pick the right version, remove the markers, add, commit.
- Before pushing, you can rewrite your history. After pushing, use \`git revert\`.
- \`git reflog\` can rescue "lost" commits. \`.gitignore\` keeps secrets out from day one.

**Next up**: sharing work with your team in [Working with GitHub](/learn/github-plain-english).`,
};
