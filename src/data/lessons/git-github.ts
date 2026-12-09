import type { Article } from "@/data/curriculum";

export const GITHUB_TEAMWORK: Article = {
  id: "github-plain-english",
  slug: "github-plain-english",
  title: "Working with GitHub: Remotes, Pull Requests & Releases",
  description: "Push, pull, SSH keys, forks, pull requests, code review, tags and team workflows, explained with one real team.",
  week: 3,
  readTime: 15,
  xp: 100,
  tags: ["github", "git", "collaboration", "plain-english"],
  content: `# Working with GitHub: Remotes, Pull Requests & Releases

Git on your laptop is your personal notebook. **GitHub** is the team's shared shelf: everyone puts their work there, reviews each other's work, and takes the latest copy home. This lesson is about working together without stepping on each other's toes.

## Connecting Your Repo to GitHub

A copy of your project that lives somewhere else is called a **remote**. By tradition, the main one is called **origin**.

\`\`\`bash
# Starting from a project on your laptop
git remote add origin git@github.com:rocketpizza/rocket-menu.git
git remote -v                  # show remotes
git push -u origin main        # first push; -u remembers the link

# Or starting from a project that's already on GitHub
git clone git@github.com:rocketpizza/rocket-menu.git
\`\`\`

| Line | What it does |
|------|--------------|
| \`remote add origin <url>\` | Gives the GitHub address a short nickname: origin |
| \`push -u origin main\` | Uploads main and remembers that main goes to origin. Next time, just \`git push\` |
| \`clone <url>\` | Downloads the whole project and all its history, and sets up origin for you |

[[diagram:git-local-remote]]

## Fetch, Pull and Push

| Command | Direction | What it does | Safe? |
|---------|-----------|--------------|-------|
| \`git fetch\` | GitHub → you | Downloads new commits but doesn't touch your files | Always safe |
| \`git pull\` | GitHub → you | fetch + merge into your current branch | Usually safe |
| \`git pull --rebase\` | GitHub → you | fetch + put your commits on top, no merge commit | Safe on your own branch |
| \`git push\` | You → GitHub | Uploads your commits | Safe |

A message you'll meet in your first week:

\`\`\`
! [rejected]   main -> main (fetch first)
error: failed to push some refs
\`\`\`

It means someone pushed while you were working, and GitHub won't let you overwrite their work. The fix is to get their commits first, then push:

\`\`\`bash
git pull --rebase
git push
\`\`\`

## Logging In with SSH Keys

Typing a password every time is slow and less safe. **SSH keys** are a pair of matching files: a **private key** that never leaves your laptop, and a **public key** you can give to anyone, including GitHub.

\`\`\`bash
ssh-keygen -t ed25519 -C "leo@rocketpizza.example"   # press Enter to accept the defaults
cat ~/.ssh/id_ed25519.pub                             # copy this whole line
# GitHub → Settings → SSH and GPG keys → New SSH key → paste
ssh -T git@github.com                                 # "Hi leo! You've successfully authenticated"
\`\`\`

Already cloned with an https:// address? Switch it: \`git remote set-url origin git@github.com:rocketpizza/rocket-menu.git\`. (Using HTTPS instead? GitHub wants a **personal access token** there, not your password.)

[[diagram:linux-ssh-keys]]

## Forks: Contributing to Someone Else's Project

You can't push to a project you don't own. Instead you **fork** it: GitHub makes your own copy, you change that, then ask the owners to take your change.

\`\`\`bash
git clone git@github.com:leo/open-recipes.git           # your fork
git remote add upstream git@github.com:openfood/open-recipes.git
git fetch upstream                                       # their latest work
git switch main && git merge upstream/main               # keep your fork up to date
\`\`\`

**origin** is your fork; **upstream** is the original project.

## Pull Requests: Asking to Merge

A **pull request** (PR) says: "I've finished this branch. Please look at it, and if you're happy, merge it into main." At Rocket Pizza, **nothing reaches main without one**.

[[diagram:git-pr-flow]]

1. Create a branch from the latest main: \`git switch -c feature/coupons\`.
2. Commit in small, clear steps.
3. Push the branch: \`git push -u origin feature/coupons\`.
4. On GitHub, click **Compare & pull request**.
5. Write a description (see below).
6. Teammates review; robots (CI) run the tests.
7. Fix what reviewers ask for. New commits appear in the PR automatically.
8. Once approved and green, click **Squash and merge**.
9. Delete the branch. GitHub shows a button for that.

A good PR description answers three questions:

\`\`\`
What:  Adds a "PIZZA10" coupon field to checkout.
Why:   Marketing campaign starts Friday (ticket #482).
Test:  Add a pizza, enter PIZZA10, total drops by 10%.
       Wrong codes show "Coupon not valid".
\`\`\`

## Good Code Review

Review is about the code, never the person. Rocket Pizza's rules:

**When you open a PR:**

- Keep it small. Under about 300 changed lines gets a real review; 3,000 lines gets a rubber stamp.
- Review your own diff first. You'll catch half the problems yourself.
- Add screenshots for anything visual.

**When you review:**

- Ask questions instead of giving orders: "What happens if the coupon is empty?"
- Say whether a comment is blocking or just a suggestion. Many teams prefix small things with "nit:".
- Praise good work. It costs nothing.
- Review within a day. A waiting PR blocks a teammate.

## Tags & Releases

A **tag** is a permanent name for one commit, like a bookmark that never moves. Teams tag every version they ship, so they can always find exactly what's running.

\`\`\`bash
git tag -a v1.4.0 -m "Summer menu and coupons"   # annotated tag (recommended)
git tag                                           # list tags
git show v1.4.0                                   # what's in it
git push origin v1.4.0                            # tags aren't pushed automatically
git push origin --tags                            # or push all of them
git switch --detach v1.4.0                        # look at the code as it was then
\`\`\`

On GitHub, a **Release** wraps a tag with notes ("what's new") and downloadable files. Many pipelines deploy to production automatically when a new tag appears.

[[diagram:git-tags-semver]]

| Change | Example | New version |
|--------|---------|-------------|
| Bug fix only | Fix the rounding on delivery fees | 1.4.0 → 1.4.1 |
| New feature, nothing breaks | Add coupons | 1.4.1 → 1.5.0 |
| Breaking change | Remove the old ordering API | 1.5.0 → 2.0.0 |

## Team Workflows

Teams agree on **how** they use branches. The two you'll meet most:

[[diagram:git-flows]]

| | GitHub Flow | GitFlow |
|--|-------------|---------|
| Branches | main + short feature branches | main, develop, feature, release, hotfix |
| Releases | Every merge to main can go live | Planned versions, e.g. every month |
| Best for | Websites and apps that deploy daily | Mobile apps, installed software, strict release cycles |
| Used at Rocket Pizza? | Yes, for the website | Yes, for the phone app |

A third style, **trunk-based development**, is GitHub Flow taken further: branches live for hours, not days, and unfinished features hide behind on/off switches called feature flags.

## Golden Rules

- **Pull before you start** and before you push.
- **Commit small and often**, with messages that explain why.
- **Never commit secrets.** Use \`.gitignore\` and a secrets manager.
- **Never force-push a shared branch.** If you truly must on your own branch, use \`git push --force-with-lease\`, which refuses if someone else pushed.
- **Protect main.** In GitHub settings, require a PR, one approval and passing checks.
- **Delete merged branches** so the list stays readable.
- **One branch, one job.** Don't mix a bug fix with a new feature.

## A Real Story: The Friday Release

Rocket Pizza's app ships version **v2.3.0** on Friday at 4 p.m. At 6 p.m., Android users can't log in. The team is already working on new features in main, so main isn't safe to ship. Maya goes back to exactly what's live:

\`\`\`bash
git switch -c hotfix/android-login v2.3.0   # a branch from the release tag
# ...one-line fix...
git commit -am "Fix token refresh on Android"
git tag -a v2.3.1 -m "Hotfix: Android login"
git push origin hotfix/android-login v2.3.1
\`\`\`

The pipeline ships v2.3.1 by 6:40 p.m. Then she opens a PR to bring the fix into main too, so it isn't lost in the next release. Tags made this a 40-minute fix instead of a night of guessing what was deployed.

## Cheat Sheet

| Task | Command |
|------|---------|
| Copy a project | \`git clone <url>\` |
| See what changed | \`git status\` then \`git diff\` |
| Save a snapshot | \`git add .\` then \`git commit -m "..."\` |
| New branch | \`git switch -c feature/name\` |
| Get the team's work | \`git pull\` |
| Share your work | \`git push\` |
| History as a picture | \`git log --oneline --graph --all\` |
| Undo a pushed commit | \`git revert <id>\` |
| Park work for later | \`git stash\` / \`git stash pop\` |
| Mark a release | \`git tag -a v1.0.0 -m "..."\` |
| Connect to GitHub | \`git remote add origin <url>\` |

## Try It Yourself

Pair up with a friend (or use two GitHub accounts):

1. **Owner** creates a repo on GitHub and adds the **Contributor** under Settings → Collaborators.
2. **Contributor** clones it, creates \`feature/hello\`, adds a file, commits and pushes.
3. **Contributor** opens a PR with a What / Why / Test description.
4. **Owner** leaves one comment asking for a change.
5. **Contributor** pushes a fix commit. Watch it appear in the PR.
6. **Owner** approves and squash-merges. Both run \`git pull\`.
7. Tag the result \`v0.1.0\` and create a GitHub Release. Then swap roles.

## Key Takeaways

- **origin** is the GitHub copy: \`push\` sends, \`fetch\` downloads, \`pull\` downloads and merges.
- Use **SSH keys** to log in without passwords.
- A **pull request** is where code gets reviewed and tested before it reaches main.
- **Tags** mark exactly what shipped; **semantic versions** say how big the change is.
- Pick a team workflow: **GitHub Flow** for daily deploys, **GitFlow** for planned releases.

Practise it hands-on in the [First Contribution lab](/labs/github-oss).`,
};
