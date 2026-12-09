import type { Article } from "@/data/curriculum";

export const LINUX_TOOLBOX: Article = {
  id: "linux-toolbox",
  slug: "linux-toolbox",
  title: "The Linux Toolbox: Logs, Processes, Packages & Disks",
  description: "The everyday commands for reading logs, managing running programs, installing software, checking disks, compressing files and slicing text.",
  week: 4,
  readTime: 16,
  xp: 100,
  tags: ["linux", "processes", "text-processing", "plain-english"],
  content: `# The Linux Toolbox: Logs, Processes, Packages & Disks

A plumber carries a toolbox: a wrench for this, tape for that. A DevOps engineer's toolbox is a set of small Linux commands. Each one does **one** job well, and you combine them to solve real problems. This lesson fills your toolbox, one drawer at a time.

## Drawer 1 · Reading Files and Logs

\`\`\`bash
cat menu.yml                         # print a whole (short) file
less /var/log/syslog                 # scroll a long file (q to quit)
head -n 20 access.log                # first 20 lines
tail -n 50 access.log                # last 50 lines
tail -f /var/log/nginx/error.log     # follow: new lines appear live (Ctrl+C to stop)
wc -l access.log                     # how many lines?
\`\`\`

\`tail -f\` is the one you'll use most. During a deploy, Maya keeps it open in one window and watches errors appear as they happen.

Inside \`less\`: **Space** goes down a page, **/word** searches, **n** finds the next match, **G** jumps to the end.

## Drawer 2 · Editing Files: nano and vim

**nano** is the friendly one. Its shortcuts are printed at the bottom of the screen:

| Key | Does |
|-----|------|
| Ctrl+O | Save |
| Ctrl+X | Exit |
| Ctrl+W | Search |
| Ctrl+K | Cut a line |

**vim** is on every server, even tiny ones, so learn just enough to survive. It has **modes**: you open it in "command mode", where keys are commands, not letters.

| Key | Does |
|-----|------|
| i | Start typing (insert mode) |
| Esc | Stop typing, back to command mode |
| :wq | Save and quit |
| :q! | Quit without saving (the famous escape hatch) |
| /word | Search |
| dd | Delete a line |
| u | Undo |

## Drawer 3 · Processes: Programs That Are Running

Every running program is a **process** with a number called a **PID**.

\`\`\`bash
ps aux                       # every process, with CPU and memory use
ps aux --sort=-%mem | head   # the biggest memory users
pgrep -a nginx               # find processes by name
top                          # live view (press q to quit, M to sort by memory)
htop                         # a friendlier top, if installed
\`\`\`

[[diagram:linux-process-life]]

Stopping a process:

| Command | Signal | Meaning |
|---------|--------|---------|
| \`kill 4123\` | TERM (15) | "Please finish up and stop." Always try this first |
| \`kill -9 4123\` | KILL (9) | "Stop right now." No cleanup, so files may be left half-written |
| \`kill -HUP 4123\` | HUP (1) | Many servers reload their settings on this |
| \`pkill node\` | TERM | Stop every process with that name |

Running things in the background:

\`\`\`bash
./long-job.sh &          # run in the background
jobs                     # list background jobs
fg %1                    # bring job 1 back to the front
nohup ./long-job.sh &    # keep running even after you log out
\`\`\`

## Drawer 4 · Services with systemctl

A **service** is a program that runs all the time in the background, like the nginx web server or the database. **systemd** looks after services, and you talk to it with \`systemctl\`:

\`\`\`bash
systemctl status nginx          # is it running? recent log lines too
sudo systemctl restart nginx    # stop + start
sudo systemctl reload nginx     # re-read settings without dropping visitors
sudo systemctl enable nginx     # start automatically after a reboot
sudo systemctl disable nginx    # don't start after a reboot
systemctl is-active nginx       # just "active" or "inactive" (great in scripts)
journalctl -u nginx -f          # follow the service's logs
journalctl -u nginx --since "1 hour ago"
\`\`\`

**restart vs reload:** restart drops connections for a moment. reload swaps the settings in quietly. Prefer reload when the service supports it.

## Drawer 5 · Installing Software

On Ubuntu and Debian, software comes from **apt**, which works like an app store:

\`\`\`bash
sudo apt update                  # refresh the list of available software
sudo apt upgrade                 # upgrade everything installed
sudo apt install nginx           # install (dependencies come automatically)
sudo apt remove nginx            # uninstall, keep settings
sudo apt purge nginx             # uninstall and delete settings
apt search redis                 # find a package
apt show nginx                   # details about a package
\`\`\`

[[diagram:linux-pkg]]

| Distro family | Install command |
|---------------|-----------------|
| Ubuntu, Debian | \`sudo apt install nginx\` |
| RHEL, Rocky, Fedora, Amazon Linux | \`sudo dnf install nginx\` (older: \`yum\`) |
| Alpine (Docker images) | \`apk add nginx\` |
| macOS | \`brew install nginx\` |

**Always run \`apt update\` first.** Most "package not found" errors on a fresh server are because the list is out of date.

## Drawer 6 · Disks and Storage

\`\`\`bash
df -h                           # free space on each disk (-h = human sizes)
du -sh /var/log                 # size of one folder
du -sh /var/* | sort -h         # which folder is biggest?
lsblk                           # disks and partitions as a tree
sudo mount /dev/sdb1 /data      # attach a disk at /data
\`\`\`

[[diagram:linux-disk]]

To mount a disk automatically after every reboot, add a line to \`/etc/fstab\`. Test it with \`sudo mount -a\` before rebooting: a typo in fstab can stop a server from starting.

## Drawer 7 · Network Commands

| Question | Command |
|----------|---------|
| What's my IP address? | \`ip a\` (or \`hostname -I\`) |
| Where does traffic go out? | \`ip route\` |
| Can I reach that machine? | \`ping -c 4 10.0.1.20\` |
| What does that name resolve to? | \`dig +short api.rocketpizza.com\` |
| Does the website answer? | \`curl -I https://rocketpizza.com\` |
| Download a file | \`curl -O <url>\` or \`wget <url>\` |
| Which programs listen on which ports? | \`sudo ss -tlnp\` |
| Where does the path break? | \`traceroute rocketpizza.com\` |

These are covered with a full story in [How a Pizza Order Travels the Internet](/learn/networking-plain-english).

## Drawer 8 · Archives and Compression

**tar** bundles many files into one; **gzip** squeezes it smaller. Together they make a \`.tar.gz\`:

\`\`\`bash
tar -czvf logs-2026-03.tar.gz /var/log/rocket/   # create
tar -tzvf logs-2026-03.tar.gz                    # list what's inside
tar -xzvf logs-2026-03.tar.gz -C /tmp/restore    # extract into a folder
gzip big.log                                     # big.log -> big.log.gz
gunzip big.log.gz                                # and back
zip -r site.zip site/ && unzip site.zip          # zip files, for Windows friends
\`\`\`

| Letter | Means |
|--------|-------|
| c | create |
| x | extract |
| t | list (table of contents) |
| z | use gzip |
| v | show each file (verbose) |
| f | the archive file name comes next |

Memory trick: **c**reate **z**ipped **v**erbose **f**ile, e**x**tract **z**ipped **v**erbose **f**ile.

## Drawer 9 · Text Power Tools: grep, awk, sed

Logs are just text, so these three tools are a DevOps superpower.

**grep** finds lines:

\`\`\`bash
grep "ERROR" app.log            # lines containing ERROR
grep -i "timeout" app.log       # ignore upper/lower case
grep -c " 500 " access.log      # count matching lines
grep -v "health" access.log     # lines that do NOT match
grep -rn "DB_HOST" /etc/rocket/ # search a whole folder, show line numbers
grep -E "ERROR|FATAL" app.log   # either word
\`\`\`

**awk** works with columns. In a web log, column 1 is the visitor's IP and column 9 is the status code:

\`\`\`bash
awk '{print $1}' access.log               # just the IPs
awk '$9 == 500' access.log                # only rows where status is 500
awk -F: '{print $1, $6}' /etc/passwd      # use : as the separator; user and home
\`\`\`

**sed** finds and replaces:

\`\`\`bash
sed 's/staging/production/g' app.conf       # print with every staging replaced
sed -i 's/port=8080/port=9090/' app.conf    # change the file itself (-i)
sed -n '100,120p' big.log                   # print only lines 100 to 120
\`\`\`

## Pipes: Small Tools, Big Answers

The **pipe** symbol \`|\` sends one command's output into the next. This is the heart of Linux: many tiny tools, joined together.

[[diagram:linux-pipes]]

\`\`\`bash
cat access.log | grep " 500 " | awk '{print $1}' | sort | uniq -c | sort -rn | head -3
\`\`\`

\`\`\`
     41 203.0.113.7
     12 198.51.100.4
      3 192.0.2.88
\`\`\`

Sending output to files instead of the screen:

| Symbol | Means | Example |
|--------|-------|---------|
| > | Write to a file (replace it) | \`ls > files.txt\` |
| >> | Add to the end of a file | \`echo "done" >> deploy.log\` |
| 2> | Send errors to a file | \`find / -name x 2> errors.txt\` |
| 2>&1 | Errors go wherever normal output goes | \`./job.sh > job.log 2>&1\` |
| tee | Show on screen AND save to a file | See below |

\`\`\`bash
./deploy.sh 2>&1 | tee deploy.log    # watch the deploy live, keep a copy
\`\`\`

## A Real Story: The Disk That Filled Up

Saturday, 8 p.m., peak pizza time. Orders start failing with:

\`\`\`
OSError: [Errno 28] No space left on device
\`\`\`

Maya opens her toolbox:

\`\`\`bash
df -h /
# /dev/sda1   50G   50G   0   100% /

sudo du -sh /var/* | sort -h | tail -3
# 1.1G  /var/lib
# 39G   /var/log

sudo du -sh /var/log/rocket/* | sort -h | tail -1
# 38G   /var/log/rocket/debug.log
\`\`\`

Someone had left **debug logging** switched on in production, and one log file grew to 38 GB. Maya empties it without deleting it (the app still has it open), and orders flow again within minutes:

\`\`\`bash
sudo truncate -s 0 /var/log/rocket/debug.log
\`\`\`

Then she prevents a repeat: debug logging off, **logrotate** set up to compress and delete old logs every day, and an alert when any disk passes 80%. **Lesson:** a full disk is one of the most common outages, and one of the easiest to prevent.

## Try It Yourself

1. Run \`tail -f /var/log/syslog\` (or \`journalctl -f\`) in one terminal, and do things in another. Watch lines appear.
2. Find your three biggest processes by memory with \`ps aux --sort=-%mem | head -4\`.
3. Install a small tool (\`sudo apt install tree\`), run \`tree ~\`, then remove it.
4. Which folder in /var is biggest? Use \`du\` and \`sort\`.
5. Make a \`.tar.gz\` of a folder, list its contents, then extract it somewhere else.
6. Use \`awk -F:\` to print every username and home folder from \`/etc/passwd\`.

## Key Takeaways

- **tail -f** and **journalctl** are how you watch a system live.
- Stop processes politely with \`kill\` before reaching for \`kill -9\`; manage services with \`systemctl\`.
- \`apt update\` before \`apt install\`; \`df -h\` and \`du -sh\` find full disks fast.
- **grep, awk, sed** and **pipes** turn huge logs into answers in one line.

**Next up**: automate all of this in [Bash Scripting, Cron & Remote Servers](/learn/linux-bash-scripting).`,
};
