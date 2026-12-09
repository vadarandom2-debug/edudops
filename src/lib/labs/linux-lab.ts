import { L, type Lab, type LastCmd } from "./types";
import { getNode, linuxEngine, sizeOf, type FDir, type ShellState } from "./shell";
import { confValue } from "./shell-sys";

const HOME = "/home/dev";
const ran = (l: LastCmd, re: RegExp) => l.ok && re.test(l.raw.trim());
function anyFile(n: FDir, pred: (path: string, content: string) => boolean, path = ""): boolean {
  return Object.entries(n.children).some(([k, c]) => (c.type === "dir" ? anyFile(c, pred, `${path}/${k}`) : pred(`${path}/${k}`, c.content)));
}

export const linuxLab: Lab<ShellState> = {
  id: "linux",
  title: "Linux Shell",
  kicker: "Lab 01",
  story: { title: "Night Shift: Rocket Pizza is down", tagline: "Friday, 22:30. Orders are failing. You're on call, and the only way in is a terminal." },
  blurb: "An on-call incident on a live server map: read logs, kill a runaway process, free a full disk, fix config, deploy and bring the site back.",
  color: "#f59e0b",
  icon: "linux",
  article: "linux-essentials",
  acts: ["Clock in", "Set up camp", "Investigate", "Fix & ship", "Harden"],
  narrator: { name: "Maya", role: "SRE lead", channel: "#incident-rocket-pizza", initial: "M" },
  welcome: [
    L.dim("Last login: Fri Dec  6 22:29:51 from 10.0.4.17"),
    L.warn("⚠  rocket-pizza.service is DOWN since 22:17 · 412 orders failed"),
    L.dim("type `help` for commands · ↑/↓ history · Tab completes · tap a chip on mobile"),
  ],
  legend: [["#a78bfa", "folder"], ["#ece9f5", "file"], ["#4ade80", "executable"], ["#fb7185", "danger"], ["#f59e0b", "you are here"]],
  finale: "Rocket Pizza is back up, the box is hardened and tidy. That's a textbook incident: observe → diagnose → fix → verify → prevent.",
  engine: linuxEngine,
  missions: [
    // ACT 1 · Clock in
    {
      id: "pwd", act: 0, title: "Where did you land?", xp: 10,
      say: "Thanks for jumping on 🙏 Rocket Pizza's ordering site died 15 minutes ago, on a Friday night. You're SSH'd into the prod box, pizza-prod-01. First things first: where are you?",
      brief: "Print your current working directory.",
      hints: ["pwd"], learn: "`pwd` = print working directory. Your home is /home/dev, and `~` is shorthand for it.",
      check: (_, l) => ran(l, /^pwd$/),
    },
    {
      id: "ls", act: 0, title: "Look around", xp: 10,
      say: "Look around your home folder, hidden files included. Dotfiles hold config like .bashrc and your SSH keys in .ssh. Each folder is a box on the map, with its files inside.",
      brief: "List everything in ~, including hidden files, with details.",
      hints: ["ls -la"], learn: "`-a` shows hidden files (names starting with a dot). `-l` shows permissions, owner and size.",
      check: (s, l) => s.cwd === HOME && l.ok && (/^ls\s.*-\w*a/.test(l.raw) || /^ll\b/.test(l.raw)),
    },
    {
      id: "notes", act: 0, title: "Read the runbook", xp: 10,
      say: "I left you an on-call checklist in notes.txt. Give it a read. It's basically your map for tonight.",
      brief: "Print notes.txt to the terminal.",
      hints: ["cat notes.txt"], learn: "`cat` prints a file. For long files use `less`, `head` or `tail`.",
      check: (_, l) => ran(l, /^cat\s+(~\/|\.\/)?notes\.txt/),
    },
    // ACT 2 · Set up camp
    {
      id: "cd", act: 1, title: "Head to the tooling", xp: 10,
      say: "Our deploy tooling lives in ~/projects. Head over. Watch the dot fly between folders.",
      brief: "Change directory into projects.",
      hints: ["cd projects"], learn: "`cd dir` goes down, `cd ..` goes up, `cd` or `cd ~` jumps home, `cd -` jumps back.",
      check: (s) => s.cwd === `${HOME}/projects`,
    },
    {
      id: "mkdir", act: 1, title: "Open an incident folder", xp: 15,
      say: "We keep notes per incident. Create incident/logs. The parent folder doesn't exist yet, so you need one extra flag.",
      brief: "Create incident/logs in one command.",
      hints: ["mkdir -p incident/logs", "tree"], learn: "`mkdir -p` creates every missing parent, and doesn't complain if the folder already exists.",
      check: (s) => getNode(s.root, `${HOME}/projects/incident/logs`)?.type === "dir",
    },
    {
      id: "timeline", act: 1, title: "Start the timeline", xp: 15,
      say: "Golden rule of incidents: write down what you do, as you do it. Start incident/timeline.md with one line, then append a second without wiping the first.",
      brief: "Create incident/timeline.md with at least 2 lines (`>` then `>>`).",
      hints: ['echo "22:31 paged, investigating" > incident/timeline.md', 'echo "22:32 reading logs" >> incident/timeline.md', "cat incident/timeline.md"],
      learn: "`>` overwrites a file with a command's output, `>>` appends. Mixing them up is a classic way to lose data.",
      check: (s) => { const n = getNode(s.root, `${HOME}/projects/incident/timeline.md`); return n?.type === "file" && n.content.trim().split("\n").length >= 2; },
    },
    // ACT 3 · Investigate
    {
      id: "grep", act: 2, title: "Logs never lie", xp: 20,
      say: "Time to investigate. The app writes to /var/log/app.log. Pull out every ERROR line. That's where the story is.",
      brief: "Show only the ERROR lines from /var/log/app.log.",
      hints: ["grep ERROR /var/log/app.log", "grep -c ERROR /var/log/app.log"],
      learn: "`grep PATTERN file` filters lines. `-c` counts, `-i` ignores case, `-v` inverts. Pipes work too: `cat f | grep x`.",
      check: (_, l) => l.ok && /grep/.test(l.raw) && /error/i.test(l.raw) && /app\.log/.test(l.raw),
    },
    {
      id: "tail", act: 2, title: "What's happening right now?", xp: 15,
      say: "Three different errors 😬 CPU, disk, and the database. Logs grow at the bottom, so look at just the last 3 lines.",
      brief: "Show the last 3 lines of /var/log/app.log.",
      hints: ["tail -n 3 /var/log/app.log"], learn: "`tail -n N` shows the newest lines. On a real box, `tail -f` follows the log live.",
      check: (_, l) => ran(l, /^tail\b.*app\.log/),
    },
    {
      id: "ps", act: 2, title: "Find the CPU hog", xp: 15,
      say: "Something is pinning the CPU. List every running process. See that red dot pulsing above the / folder? That's your suspect.",
      brief: "List all running processes.",
      hints: ["ps aux", "top"], learn: "`ps aux` lists every process with PID, CPU and memory. `top` sorts them live by CPU.",
      check: (_, l) => ran(l, /^(ps|top)\b/),
    },
    {
      id: "kill", act: 2, title: "Stop the runaway", xp: 20,
      say: "PID 1337, pizza-oven-worker, stuck in a retry loop at 99% CPU. It's safe to stop. Kill it.",
      brief: "Kill process 1337.",
      hints: ["kill 1337", "ps aux"], learn: "`kill PID` asks a process to stop (SIGTERM). `kill -9` forces it (SIGKILL), a last resort since it can't clean up.",
      check: (s) => !s.procs.some((p) => p.pid === 1337),
    },
    {
      id: "df", act: 2, title: "Is the disk full?", xp: 15,
      say: "CPU's calm now 👍 Next: the log said 'no space left on device'. Check disk usage.",
      brief: "Show disk usage in human-readable sizes.",
      hints: ["df -h"], learn: "`df -h` shows free space per filesystem. Anything over ~90% is an emergency waiting to happen.",
      check: (_, l) => ran(l, /^df\b/),
    },
    {
      id: "du", act: 2, title: "Find the giant", xp: 25, boss: true,
      say: "95% full! Something in /var/log is massive. You can literally see it: that red skyscraper. Measure the logs with du, then empty the culprit. Pro move: truncate it with `> file` instead of deleting it, so the app keeps its file handle.",
      brief: "Find the huge file in /var/log and empty or delete it.",
      hints: ["du -sh /var/log/*", "> /var/log/debug.log", "df -h"],
      learn: "`du -sh` measures folders and files. `> file` truncates to zero bytes. Then turn down log_level so it doesn't happen again.",
      check: (s) => { const n = getNode(s.root, "/var/log/debug.log"); return !n || sizeOf(n) < 1e6; },
    },
    // ACT 4 · Fix & ship
    {
      id: "backup", act: 3, title: "Back up before you touch", xp: 15,
      say: "Found the root cause: /etc/app.conf still says env=staging, so the app can't reach the production database. Before editing any config, make a backup. Always.",
      brief: "Copy /etc/app.conf to ~/app.conf.bak.",
      hints: ["cp /etc/app.conf ~/app.conf.bak", "ls ~"], learn: "`cp src dst` copies. A .bak copy is your one-command undo when an edit goes wrong.",
      check: (s) => anyFile(s.root, (p, c) => p.startsWith(HOME) && p.endsWith(".bak") && c.includes("env=staging")),
    },
    {
      id: "sed", act: 3, title: "Fix the config", xp: 20,
      say: "Now switch env from staging to production. You could open an editor, but sed does it in one line. That's how you'd script it.",
      brief: "Make /etc/app.conf say env=production.",
      hints: ["sed -i 's/staging/production/' /etc/app.conf", "cat /etc/app.conf"],
      learn: "`sed 's/old/new/'` replaces text in a stream. `-i` edits the file in place. Add `g` to replace every match on a line.",
      check: (s) => confValue(s, "env") === "production",
    },
    {
      id: "export", act: 3, title: "Set the environment", xp: 15,
      say: "Our deploy script reads an environment variable called APP_ENV. Set it for this shell session and echo it back to be sure.",
      brief: "Export APP_ENV=production.",
      hints: ["export APP_ENV=production", "echo $APP_ENV"], learn: "`export KEY=value` sets an env var for this shell and its children. `$KEY` reads it. No spaces around `=`!",
      check: (s) => s.env.APP_ENV === "production",
    },
    {
      id: "deploy", act: 3, title: "Ship the fix", xp: 25,
      say: "Run the deploy: ~/projects/deploy.sh. Heads-up: it was copied from a laptop and lost its execute permission. You'll see.",
      brief: "Make deploy.sh executable and run it.",
      hints: ["cd ~/projects", "chmod +x deploy.sh", "./deploy.sh"],
      learn: "Files need the x bit to run. `chmod +x` adds it. `chmod 755` = rwx for you, r-x for everyone else.",
      check: (s) => s.ran === `${HOME}/projects/deploy.sh`,
    },
    {
      id: "restart", act: 3, title: "Restart the service", xp: 25,
      say: "Deployed. Now restart the service so it picks everything up. If it refuses, journalctl will tell you exactly what you missed.",
      brief: "Restart rocket-pizza and check its status.",
      hints: ["sudo systemctl restart rocket-pizza", "systemctl status rocket-pizza", "journalctl -u rocket-pizza"],
      learn: "`systemctl restart|status SERVICE` manages services. `journalctl -u SERVICE` shows their logs. That's the first place to look when one won't start.",
      check: (s) => s.svc["rocket-pizza"] === "active",
    },
    {
      id: "curl", act: 3, title: "Moment of truth", xp: 40, boss: true,
      say: "Green light on the service! 🟢 Don't trust it until you've seen it answer, though. Hit the health endpoint.",
      brief: "curl the health endpoint on localhost:8080.",
      hints: ["curl localhost:8080/health"], learn: "Always verify from the outside. `curl` talks HTTP. A health endpoint is a quick check that the app is actually alive.",
      check: (_, l) => l.ok && /^curl\b/.test(l.raw) && l.out.some((x) => x.s.includes('"status":"ok"')),
    },
    // ACT 5 · Harden
    {
      id: "key", act: 4, title: "Lock down your key", xp: 20,
      say: "🍕 Orders are flowing again! The team is cheering. Now the boring-but-vital stuff. Your SSH private key is readable by everyone on this box. Lock it to just you.",
      brief: "Set ~/.ssh/id_ed25519 to mode 600.",
      hints: ["ls -l ~/.ssh", "chmod 600 ~/.ssh/id_ed25519", "ls -l ~/.ssh"],
      learn: "600 = rw for you, nothing for anyone else. SSH refuses to use private keys that others can read.",
      check: (s) => getNode(s.root, `${HOME}/.ssh/id_ed25519`)?.mode === "-rw-------",
    },
    {
      id: "find", act: 4, title: "Hunt stray secrets", xp: 20,
      say: "Secrets love to hide in .env files. Search the whole server for any file named .env.",
      brief: "Find every .env file under /.",
      hints: ['find / -name ".env"', "find /srv -type f"], learn: "`find PATH -name PATTERN` searches recursively. Add `-type f` for files or `-type d` for folders.",
      check: (_, l) => l.ok && /^find\b/.test(l.raw) && /-name/.test(l.raw) && l.out.some((x) => x.s.includes(".env")),
    },
    {
      id: "clean", act: 4, title: "Leave it cleaner", xp: 15,
      say: "Last one: ~/tmp is full of junk and a core dump. Delete the folder. Then go eat a pizza, you earned it 🍕",
      brief: "Remove ~/tmp and everything in it.",
      hints: ["du -sh ~/tmp", "rm -r ~/tmp"], learn: "`rm -r` deletes recursively, and there's no trash bin. Read the path twice before you hit Enter.",
      check: (s) => !getNode(s.root, `${HOME}/tmp`),
    },
  ],
};
