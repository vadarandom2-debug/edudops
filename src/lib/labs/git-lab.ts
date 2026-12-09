import { L, type Lab, type LastCmd } from "./types";
import { ancestors, gitEngine, newCommit, treeOf, type GitState } from "./git";

const ran = (last: LastCmd, re: RegExp) => last.ok && re.test(last.raw.trim());

const g = (s: GitState) => s.repo;
export const gitLab: Lab<GitState> = {
  id: "git", title: "Git Time Machine", kicker: "Lab 04", icon: "git", color: "#f43f7f", article: "git-fundamentals",
  story: { title: "Git Time Machine", tagline: "Watch files travel from your folder to the staging area to permanent history." },
  acts: ["Snapshots", "Branches", "Teamwork"],
  narrator: { name: "Maya", role: "Tech lead", channel: "#learn-git", initial: "M" },
  finale: "You can snapshot, branch, merge and resolve conflicts. That's 90% of daily git.",
  blurb: "See files move from working dir → staging → commits. Branch, merge, and survive your first conflict.",
  welcome: [L.dim("~/my-app is an empty folder. Turn it into a git repository."), L.dim("type `help` for commands · ↑/↓ for history · Tab to complete")],
  legend: [["#fb7185", "untracked"], ["#f59e0b", "modified"], ["#4ade80", "staged"], ["#ece9f5", "HEAD ring"]],
  engine: gitEngine,
  missions: [
    { id: "init", act: 0, title: "Create a repository", xp: 10, brief: "Turn this folder into a git repo. Git starts tracking history in a hidden .git folder.", hints: ["git init"], learn: "`git init` creates the .git folder. Nothing is tracked until you add and commit.", check: (s) => !!g(s) },
    { id: "status", act: 0, title: "Make a file, ask git", xp: 10, brief: "Create a README, then ask git what it sees. On the map, it appears red in the working dir: untracked.", hints: ['echo "# My App" > README.md', "git status"], learn: "`git status` is your dashboard: untracked, modified and staged files at a glance.", check: (s, l) => !!g(s)?.work["README.md"] && ran(l, /^git status/) },
    { id: "add", act: 0, title: "Stage it", xp: 15, brief: "Move README.md into the staging area. Watch it slide over and turn green.", hints: ["git add README.md"], learn: "The staging area (index) is the draft of your next commit. `git add .` stages everything.", check: (s) => !!g(s)?.index["README.md"] },
    { id: "commit", act: 0, title: "First commit", xp: 20, brief: "Save a snapshot with a message. A glowing commit appears on the main line.", hints: ['git commit -m "Initial commit"'], learn: "A commit is a permanent snapshot with an id (hash), author and message. Write messages that say why.", check: (s) => Object.keys(g(s)?.commits ?? {}).length >= 1 },
    { id: "branch", act: 1, title: "Branch out", xp: 15, brief: "Create and switch to a feature branch so main stays safe.", hints: ["git switch -c feature/login"], learn: "A branch is just a movable pointer to a commit. `switch -c` creates it and moves HEAD there.", check: (s) => !!g(s) && g(s)!.head !== "main" && !!g(s)!.branches[g(s)!.head] },
    { id: "feat", act: 1, title: "Build on the branch", xp: 20, brief: "Add a file and commit it on your feature branch. A new lane splits off on the map.", hints: ['echo "<form>login</form>" > login.html', "git add .", 'git commit -m "Add login page"'], learn: "Commits on a branch don't touch main. You can experiment freely.", check: (s) => { const r = g(s); return !!r && r.head !== "main" && !!r.branches[r.head] && r.branches[r.head] !== r.branches.main; } },
    { id: "merge", act: 1, title: "Merge it home", xp: 25, brief: "Switch back to main and merge your feature in.", hints: ["git switch main", "git merge feature/login"], learn: "If main hasn't moved, git just slides the pointer forward: a fast-forward merge.", check: (s) => { const r = g(s); return !!r && r.head === "main" && [...ancestors(r, r.branches.main)].some((id) => r.commits[id].lane !== "main"); } },
    {
      id: "conflict", act: 2, title: "Boss fight: a merge conflict", xp: 40,
      brief: "Maya edited README.md on her `teammate` branch. Change it on main too and commit. Then merge `teammate`, fix the <<<<<<< markers by rewriting the file, add it and commit.",
      hints: ['echo "# My App v2" > README.md', 'git commit -am "Update README"', "git merge teammate", "cat README.md", 'echo "# My App v2 (with Maya)" > README.md', "git add README.md", 'git commit -m "Merge teammate"'],
      learn: "A conflict means both sides changed the same lines. Git marks them; you decide the final text, then add + commit.",
      setup: (s) => {
        const st = structuredClone(s);
        const r = st.repo;
        if (!r || !r.branches.main || r.branches.teammate) return { state: s };
        const prevHead = r.head;
        r.head = "teammate";
        const c = newCommit(r, "Maya: rewrite README", [r.branches.main], { ...treeOf(r, r.branches.main), "README.md": "# My App\nBuilt by Maya's team\n" }, "maya");
        r.branches.teammate = c.id;
        r.head = prevHead;
        return { state: st, out: [L.warn("📣 @maya pushed a commit to branch `teammate` that rewrites README.md")] };
      },
      check: (s) => { const r = g(s); return !!r && !r.merging && !!r.branches.teammate && r.head === "main" && ancestors(r, r.branches.main).has(r.branches.teammate); },
    },
    { id: "log", act: 2, title: "Read the story", xp: 10, brief: "Print the whole history as a graph. It should match what you see on the map.", hints: ["git log --oneline --graph"], learn: "`git log --oneline --graph` is the quickest way to understand any repo's history.", check: (_, l) => ran(l, /^git log/) },
  ],
};

