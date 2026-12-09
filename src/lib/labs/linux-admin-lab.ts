import { L, type Lab, type LastCmd } from "./types";
import { file, getNode, linuxEngine, type FDir, type FNode, type ShellState } from "./shell";
import { syncEtc } from "./shell-admin";

const HOME = "/home/dev";
const ran = (l: LastCmd, re: RegExp) => l.ok && re.test(l.raw.trim());
const said = (l: LastCmd, re: RegExp) => l.out.some((x) => re.test(x.s));
const own = <T extends FNode>(n: T, owner: string, group = owner): T => ({ ...n, owner, group });
const dir = (children: Record<string, FNode>, owner = "root", mode = "drwxr-xr-x"): FDir => ({ type: "dir", mode, children, owner, group: owner });

/** a small, deterministic nginx access log: one noisy scraper, a few real visitors, some 500s */
function accessLog(): string {
  const rows: [string, string, number][] = [
    ["203.0.113.7", "/login", 401], ["198.51.100.23", "/", 200], ["203.0.113.7", "/login", 401], ["192.0.2.44", "/notes", 200],
    ["203.0.113.7", "/admin", 404], ["198.51.100.23", "/notes/42", 200], ["203.0.113.7", "/login", 500], ["10.0.1.5", "/health", 200],
    ["192.0.2.44", "/notes/7", 200], ["203.0.113.7", "/wp-admin", 404], ["198.51.100.23", "/share", 500], ["203.0.113.7", "/login", 401],
    ["192.0.2.44", "/", 200], ["203.0.113.7", "/.env", 404], ["198.51.100.23", "/notes", 200], ["203.0.113.7", "/login", 500],
    ["10.0.1.5", "/health", 200], ["192.0.2.44", "/export", 200], ["203.0.113.7", "/login", 401], ["198.51.100.23", "/", 200],
  ];
  return rows.map(([ip, path, code], i) => `${ip} - - [07/Dec/2026:09:${String(10 + i).padStart(2, "0")}:0${i % 10} +0000] "GET ${path} HTTP/1.1" ${code} ${300 + i * 17}`).join("\n") + "\n";
}

export function initAdmin(): ShellState {
  const s: ShellState = {
    cwd: HOME, home: HOME, strict: true,
    env: { USER: "dev", HOME, SHELL: "/bin/bash", PATH: "/usr/local/bin:/usr/bin:/bin", HOSTNAME: "nimbus-01" },
    svc: { nginx: "active", cron: "active" },
    procs: [
      { pid: 1, user: "root", cpu: 0, mem: 0.1, cmd: "/sbin/init" },
      { pid: 388, user: "root", cpu: 0, mem: 0.2, cmd: "/usr/sbin/cron -f" },
      { pid: 412, user: "root", cpu: 0.1, mem: 0.3, cmd: "sshd: dev@pts/0" },
      { pid: 733, user: "www", cpu: 0.3, mem: 1.1, cmd: "nginx: worker process" },
      { pid: 2048, user: "dev", cpu: 0, mem: 0.1, cmd: "-bash" },
    ],
    users: { root: { uid: 0, groups: ["root"], shell: "/bin/bash" }, dev: { uid: 1000, groups: ["dev", "sudo"], shell: "/bin/bash" } },
    groups: { root: 0, sudo: 27, dev: 1000 },
    root: dir({
      etc: dir({ hostname: own(file("nimbus-01\n"), "root"), "os-release": own(file('PRETTY_NAME="Ubuntu 24.04 LTS"\n'), "root") }),
      srv: dir({}),
      var: dir({ log: dir({ nginx: dir({ "access.log": own(file(accessLog()), "root") }) }) }),
      home: dir({
        dev: dir({
          ".bashrc": own(file("alias ll='ls -la'\n"), "dev"),
          notes: dir({
            "todo.md": own(file("- onboard Priya\n- shared folder for the team\n- nightly backups\n"), "dev"),
            "ideas.md": own(file("- dark mode for Nimbus Notes\n"), "dev"),
            "runbook.md": own(file("If the site is slow: check access.log for abusive IPs first.\n"), "dev"),
          }, "dev"),
          "backup.sh": own(file('#!/bin/bash\n# nightly: archive ~/notes into ~/backups\necho "📦 tar -czf ~/backups/notes-$(date +%F).tar.gz ~/notes"\necho "✅ backup done"\n', "-rwxr-xr-x"), "dev"),
        }, "dev"),
      }),
    }),
  };
  syncEtc(s);
  return s;
}

const inGroup = (s: ShellState, u: string, g: string) => !!s.users?.[u]?.groups.includes(g);

export const linuxAdminLab: Lab<ShellState> = {
  id: "linux-admin",
  title: "Linux Sysadmin",
  kicker: "Lab 02",
  story: { title: "Root Access: onboarding day at Nimbus", tagline: "Monday, 09:00. A new engineer starts today, the logs look weird, and nothing is backed up. You have sudo." },
  blurb: "Run a real team box: users and groups, ownership and permissions, sudo, symlinks, log forensics with cut/awk/uniq, packages, archives and cron.",
  color: "#4ade80",
  icon: "linux",
  article: "linux-essentials",
  acts: ["Badge in", "Welcome Priya", "Shared space", "Log detective", "Automate"],
  narrator: { name: "Maya", role: "Platform lead", channel: "#ops-nimbus", initial: "M" },
  welcome: [
    L.dim("Welcome to Ubuntu 24.04 LTS · nimbus-01 · last login 09:00 from 10.0.1.5"),
    L.warn("⚠  3 tickets assigned to you: onboard @priya · team folder · nightly backups"),
    L.dim("type `help` for commands · admin commands need sudo · Tab completes"),
  ],
  legend: [["#a78bfa", "folder"], ["#4ade80", "team-owned folder"], ["#22d3ee", "user"], ["#fcd34d", "in a team group"], ["#f59e0b", "you"]],
  finale: "Priya has an account, a team folder she can actually write to, you found the scraper hammering /login, and backups run every night at 02:00. That's a sysadmin's first week, done in a morning.",
  engine: {
    ...linuxEngine,
    init: initAdmin,
    words: ["id", "groups", "whoami", "sudo", "useradd", "-m", "-s", "/bin/bash", "groupadd", "usermod", "-aG", "devs", "priya", "chown", "root:devs", "chmod", "770", "mkdir", "-p", "/srv/shared", "touch", "ln", "-s", "ls", "-l", "cat", "/etc/passwd", "/etc/group", "cut", "awk", "sort", "-rn", "uniq", "-c", "head", "grep", "wc", "/var/log/nginx/access.log", "apt", "update", "install", "htop", "which", "tar", "-czf", "-tzf", "crontab", "-l", "echo", "~/backups", "~/notes", "backup.sh", "tee", "help", "clear"],
  },
  missions: [
    // ACT 1 · Badge in
    {
      id: "id", act: 0, title: "Who does Linux think you are?", xp: 10,
      say: "Morning! ☕ Before you touch anything as root, know who you are. Every process runs as a user with a numeric ID and a list of groups. Check yours.",
      brief: "Print your user id, group id and groups.",
      hints: ["id"], learn: "`id` shows uid, primary gid and every group. Being in the `sudo` group is what lets you run commands as root.",
      check: (_, l) => ran(l, /^id$/),
    },
    {
      id: "passwd", act: 0, title: "The user database", xp: 10,
      say: "Accounts live in a plain text file. One line per user, fields split by colons. Have a look.",
      brief: "Print /etc/passwd.",
      hints: ["cat /etc/passwd"], learn: "/etc/passwd fields: `name:x:uid:gid:comment:home:shell`. The `x` means the password hash lives in /etc/shadow, readable only by root.",
      check: (_, l) => l.ok && /\/etc\/passwd/.test(l.raw) && /^(cat|grep|less|head|tail)\b/.test(l.raw),
    },
    {
      id: "sudo-l", act: 0, title: "Check your powers", xp: 10,
      say: "sudo means 'run this one command as root'. Ask the system what you're allowed to do with it.",
      brief: "List your sudo privileges.",
      hints: ["sudo -l"], learn: "`sudo -l` lists what you may run. `(ALL : ALL) ALL` = anything, as anyone. Treat that like a loaded tool.",
      check: (_, l) => ran(l, /^sudo\s+-l$/),
    },
    // ACT 2 · Welcome Priya
    {
      id: "denied", act: 1, title: "Try it without sudo", xp: 10,
      say: "Priya starts at 10. Try creating her account the naive way first, without sudo. I want you to see the error once, so you recognise it forever.",
      brief: "Run useradd for priya without sudo and read the error.",
      hints: ["useradd -m priya"], learn: "Changing users, packages or system files needs root. Least privilege: work as yourself, borrow root only for the one command that needs it.",
      check: (_, l) => /^useradd\b/.test(l.raw.trim()) && said(l, /Permission denied/),
    },
    {
      id: "useradd", act: 1, title: "Create the account", xp: 20,
      say: "Now properly: create priya with a home directory and bash as her shell. Watch a new folder appear under /home, with Priya's dot above it.",
      brief: "Create user priya with a home folder and /bin/bash.",
      hints: ["sudo useradd -m -s /bin/bash priya", "ls -l /home"], learn: "`useradd -m` creates /home/NAME owned by the new user; `-s` sets the login shell. Without -m there's no home folder at all.",
      check: (s) => !!s.users?.priya && getNode(s.root, "/home/priya")?.type === "dir",
    },
    {
      id: "groupadd", act: 1, title: "Start a team group", xp: 15,
      say: "Permissions scale through groups, not individuals. Create a `devs` group for the engineering team.",
      brief: "Create a group named devs.",
      hints: ["sudo groupadd devs", "cat /etc/group"], learn: "Groups live in /etc/group. Grant access to a group once, then onboarding someone = adding them to the group.",
      check: (s) => s.groups?.devs !== undefined,
    },
    {
      id: "usermod", act: 1, title: "Join the team", xp: 20,
      say: "Add Priya AND yourself to devs. Careful with the flags: `-G` alone replaces all your groups (bye bye sudo). Append with `-aG`.",
      brief: "Add priya and dev to the devs group, keeping their other groups.",
      hints: ["sudo usermod -aG devs priya", "sudo usermod -aG devs dev"], learn: "`usermod -aG GROUP USER` appends. Forgetting `-a` silently removes every other supplementary group, a classic way to lock yourself out of sudo.",
      check: (s) => inGroup(s, "priya", "devs") && inGroup(s, "dev", "devs") && inGroup(s, "dev", "sudo"),
    },
    {
      id: "idpriya", act: 1, title: "Double-check Priya", xp: 10,
      say: "Trust, but verify. What does the system think Priya is?",
      brief: "Show priya's uid and groups.",
      hints: ["id priya"], learn: "`id USER` works for anyone. New group membership applies at the user's next login (or `newgrp devs`).",
      check: (_, l) => ran(l, /^id\s+priya$/) || ran(l, /^groups\s+priya$/),
    },
    // ACT 3 · Shared space
    {
      id: "shared", act: 2, title: "A folder for the team", xp: 15,
      say: "The team needs a shared folder at /srv/shared. /srv belongs to root, so…",
      brief: "Create /srv/shared.",
      hints: ["sudo mkdir -p /srv/shared", "ls -l /srv"], learn: "/srv is the conventional home for data a server serves. Folders created with sudo are owned by root.",
      check: (s) => getNode(s.root, "/srv/shared")?.type === "dir",
    },
    {
      id: "chown", act: 2, title: "Hand it to the group", xp: 20,
      say: "Right now root owns it, group root. Make the group `devs` so permissions can target the team. The folder turns green when a team owns it.",
      brief: "Set /srv/shared's owner to root and group to devs.",
      hints: ["sudo chown root:devs /srv/shared", "ls -l /srv"], learn: "`chown USER:GROUP path` changes ownership (root only). `chgrp` changes just the group. Add `-R` to apply to everything inside.",
      check: (s) => getNode(s.root, "/srv/shared")?.group === "devs",
    },
    {
      id: "chmod", act: 2, title: "Open it to the team only", xp: 20,
      say: "Mode is still rwxr-xr-x: the group can read but not write, and everyone else can peek. Give owner and group full access, others nothing.",
      brief: "Set /srv/shared to mode 770.",
      hints: ["sudo chmod 770 /srv/shared", "ls -l /srv"], learn: "Three digits = owner, group, others. Each is r(4)+w(2)+x(1). 770 = rwx for owner and group, nothing for others. On folders, x means 'may enter'.",
      check: (s) => getNode(s.root, "/srv/shared")?.mode === "drwxrwx---",
    },
    {
      id: "asuser", act: 2, title: "Can Priya actually write?", xp: 30, boss: true,
      say: "Boss check ⚔ Don't assume, prove it. Act as Priya and create a file in the shared folder. If you skipped a step, this is where it bites.",
      brief: "As priya, create /srv/shared/hello.txt.",
      hints: ["sudo -u priya touch /srv/shared/hello.txt", "ls -l /srv/shared"], learn: "`sudo -u USER cmd` runs a command as someone else: the fastest way to test permissions from their point of view. Linux checks owner first, then group, then others.",
      check: (s) => getNode(s.root, "/srv/shared/hello.txt")?.owner === "priya",
    },
    {
      id: "symlink", act: 2, title: "A shortcut home", xp: 15,
      say: "Typing /srv/shared all day is tedious. Make a symlink in your home that points there.",
      brief: "Create a symlink ~/shared → /srv/shared.",
      hints: ["ln -s /srv/shared ~/shared", "ls -l ~", "ls ~/shared"], learn: "`ln -s TARGET NAME` makes a symbolic link: a tiny file that points to a path. `ls -l` shows it as `shared -> /srv/shared`. Delete the link and the target is untouched.",
      check: (s) => { const n = (getNode(s.root, HOME) as FDir).children.shared; return n?.type === "file" && n.link === "/srv/shared"; },
    },
    // ACT 4 · Log detective
    {
      id: "topip", act: 3, title: "Who's hammering us?", xp: 35, boss: true,
      say: "Boss fight ⚔ The site felt slow at 09:15. Find the top 3 client IPs in /var/log/nginx/access.log. The first field of each line is the IP. Chain the tools with pipes.",
      brief: "Count requests per IP and show the top 3.",
      hints: ["cut -d' ' -f1 /var/log/nginx/access.log | sort | uniq -c | sort -rn | head -3"],
      learn: "The classic pipeline: `cut` picks a column, `sort` groups equal lines, `uniq -c` counts neighbours, `sort -rn` ranks numerically, `head` trims. Learn it once, use it forever.",
      check: (_, l) => l.ok && /uniq\s+-c/.test(l.raw) && /203\.0\.113\.7/.test(l.out[0]?.s ?? ""),
    },
    {
      id: "awk", act: 3, title: "Status code census", xp: 20,
      say: "203.0.113.7 again and again. Before blocking it, look at the status codes overall. Field 9 is the HTTP status. awk is great at columns.",
      brief: "Count how many of each status code appear.",
      hints: ["awk '{print $9}' /var/log/nginx/access.log | sort | uniq -c"], learn: "awk splits each line on whitespace into $1, $2… so `{print $9}` prints the 9th field. Use `-F:` for other separators, like /etc/passwd.",
      check: (_, l) => l.ok && /^awk\b/.test(l.raw.trim()) && said(l, /\b500\b/),
    },
    {
      id: "who500", act: 3, title: "Who got the 500s?", xp: 20,
      say: "Three 500s is three people who saw an error page. Which IPs got them? awk can filter too.",
      brief: "Print the IP of every request that returned 500.",
      hints: ["awk '$9 == 500 {print $1}' /var/log/nginx/access.log"], learn: "awk programs are `condition {action}`. `$9 == 500 {print $1}` = for lines whose 9th field is 500, print the first.",
      check: (_, l) => l.ok && /^awk\b/.test(l.raw.trim()) && /\$9\s*==\s*"?500/.test(l.raw) && said(l, /198\.51\.100\.23/),
    },
    // ACT 5 · Automate
    {
      id: "apt", act: 4, title: "Install a better top", xp: 20,
      say: "Let's get htop on this box. Refresh the package index first, then install.",
      brief: "Install the htop package.",
      hints: ["sudo apt update", "sudo apt install htop"], learn: "`apt update` refreshes the list of available packages; `apt install` downloads and installs one. Both change the system, so both need sudo.",
      check: (s) => !!s.pkgs?.includes("htop"),
    },
    {
      id: "which", act: 4, title: "Where did it land?", xp: 10,
      say: "Where's the binary? Ask the shell which program it would actually run.",
      brief: "Find the path of htop.",
      hints: ["which htop"], learn: "`which` searches $PATH and prints the first match. If two versions exist, this tells you which one wins.",
      check: (_, l) => ran(l, /^which\s+htop$/) && said(l, /\/usr\/bin\/htop/),
    },
    {
      id: "tar", act: 4, title: "Pack up the notes", xp: 20,
      say: "Ticket #3: backups. Make a ~/backups folder and archive ~/notes into a compressed tarball there.",
      brief: "Create ~/backups/notes.tar.gz from ~/notes.",
      hints: ["mkdir -p ~/backups", "tar -czf ~/backups/notes.tar.gz ~/notes"], learn: "`tar -czf out.tar.gz dir`: c = create, z = gzip, f = to this file. `-x` extracts, `-t` lists. Read the flags as a sentence.",
      check: (s) => { const b = getNode(s.root, `${HOME}/backups`); return b?.type === "dir" && Object.values(b.children).some((c) => c.type === "file" && c.content.startsWith("TAR")); },
    },
    {
      id: "tartest", act: 4, title: "A backup you never tested…", xp: 15,
      say: "…is not a backup. List what's inside the archive without extracting it.",
      brief: "List the archive's contents.",
      hints: ["tar -tzf ~/backups/notes.tar.gz"], learn: "`tar -tzf` lists contents. Restore drills (actually extracting into a temp folder) are how teams find out their backups are empty BEFORE they need them.",
      check: (_, l) => l.ok && /^tar\s+-?\w*t/.test(l.raw.trim()) && said(l, /notes\//),
    },
    {
      id: "cron", act: 4, title: "Every night at 02:00", xp: 35, boss: true,
      say: "Final boss ⚔ Schedule ~/backup.sh to run every night at 02:00 with cron. No editor on this box, so pipe the line into crontab, then confirm it's installed.",
      brief: "Install a crontab entry `0 2 * * * /home/dev/backup.sh` and list it.",
      hints: ['echo "0 2 * * * /home/dev/backup.sh" | crontab -', "crontab -l"],
      learn: "Cron fields: MINUTE HOUR DAY MONTH WEEKDAY COMMAND. `0 2 * * *` = minute 0 of hour 2, every day. Always use absolute paths: cron runs with a tiny $PATH.",
      check: (s, l) => !!s.cron?.some((c) => /^0\s+2\s+\*\s+\*\s+\*\s+\S*backup\.sh/.test(c)) && ran(l, /^crontab\s+-l$/),
    },
  ],
};
