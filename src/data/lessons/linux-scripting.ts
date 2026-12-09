import type { Article } from "@/data/curriculum";

export const LINUX_SCRIPTING: Article = {
  id: "linux-bash-scripting",
  slug: "linux-bash-scripting",
  title: "Bash Scripting, Cron & Remote Servers",
  description: "Environment variables, your first scripts, a real health-check script, scheduling with cron, watching performance, and SSH.",
  week: 4,
  readTime: 18,
  xp: 125,
  tags: ["linux", "bash", "automation", "ssh", "plain-english"],
  content: `# Bash Scripting, Cron & Remote Servers

Typing the same ten commands every morning gets boring, and bored humans make mistakes. A **script** is those commands written down in a file, so the computer can run them for you, the same way every time. Add **cron** and it runs them while you sleep. This is where Linux turns into automation, and automation is the heart of DevOps.

## Environment Variables: the Shell's Sticky Notes

An **environment variable** is a named value the shell and programs can read, like a sticky note on the fridge that everyone in the house can see.

\`\`\`bash
echo $HOME          # /home/maya
echo $USER          # maya
echo $PATH          # where the shell looks for commands
env                 # show all of them
export APP_ENV=production    # set one for this session (and programs you start)
\`\`\`

The most important one is **PATH**: the list of folders the shell searches when you type a command.

[[diagram:linux-path]]

Variables set with \`export\` disappear when you close the terminal. To keep them, put them in a config file:

| File | When it's read | Use it for |
|------|---------------|------------|
| ~/.bashrc | Every new terminal window | Aliases, your PATH, prompt colours |
| ~/.bash_profile | When you log in | Login-only settings (often just loads .bashrc) |
| /etc/environment | For every user, at login | System-wide values |

\`\`\`bash
echo 'export PATH="$PATH:$HOME/bin"' >> ~/.bashrc
echo "alias k='kubectl'" >> ~/.bashrc
source ~/.bashrc     # reload without logging out
\`\`\`

**Never put real passwords in .bashrc.** Anyone who can read the file can read the secret.

## Your First Script

\`\`\`bash
#!/bin/bash
# hello.sh: say hello and show the date
set -euo pipefail

NAME="Rocket Pizza"
echo "Hello from $NAME!"
echo "Today is $(date +%A)."
\`\`\`

\`\`\`bash
chmod +x hello.sh     # allow it to run
./hello.sh
\`\`\`

| Line | What it means |
|------|---------------|
| #!/bin/bash | The "shebang": run this file with bash |
| # ... | A comment. Bash ignores it; humans love it |
| set -euo pipefail | Safety switches: stop on any error, on unset variables, and on failures inside pipes |
| NAME="Rocket Pizza" | Make a variable. No spaces around = |
| $NAME | Use the variable |
| $(date +%A) | Run a command and use its output |

**Always add \`set -euo pipefail\`.** Without it, a script happily carries on after a failed step, which is how "deploy" scripts end up deploying half a website.

## Variables and Inputs

\`\`\`bash
#!/bin/bash
set -euo pipefail
SERVICE=$1                       # first thing typed after the script name
echo "Script name: $0"
echo "You gave me $# arguments: $@"
read -p "Restart $SERVICE? (y/n) " ANSWER
\`\`\`

| Special variable | Means |
|------------------|-------|
| $0 | The script's own name |
| $1, $2 ... | The first, second ... argument |
| $# | How many arguments |
| $@ | All the arguments |
| $? | Exit code of the last command (0 = success) |
| $$ | This script's process ID |

Wrap variables in double quotes: \`"$FILE"\`. Without quotes, a file name with a space in it becomes two words, and things break in confusing ways.

## Making Decisions: if and case

\`\`\`bash
if [ -f /etc/nginx/nginx.conf ]; then
  echo "nginx is configured"
elif [ -d /etc/nginx ]; then
  echo "folder exists but config is missing"
else
  echo "nginx is not installed"
fi
\`\`\`

| Test | True when |
|------|-----------|
| -f file | The file exists |
| -d folder | The folder exists |
| -z "$VAR" | The variable is empty |
| "$A" = "$B" | Two texts are equal |
| $X -eq 5 | Number equals 5 (also -ne, -gt, -lt, -ge, -le) |

**case** is neat when one variable can have several values:

\`\`\`bash
case "$1" in
  start)   sudo systemctl start rocket-api ;;
  stop)    sudo systemctl stop rocket-api ;;
  restart) sudo systemctl restart rocket-api ;;
  *)       echo "Usage: $0 {start|stop|restart}"; exit 1 ;;
esac
\`\`\`

## Loops: Do It for Every One

\`\`\`bash
# for each item in a list
for SERVER in web-01 web-02 web-03; do
  ssh "$SERVER" "uptime"
done

# for each file
for LOG in /var/log/rocket/*.log; do
  gzip "$LOG"
done

# count up
for i in {1..5}; do echo "Attempt $i"; done

# read a file line by line
while read -r LINE; do
  echo "Checking $LINE"
done < servers.txt

# keep trying until it works (max 10 times)
TRIES=0
until curl -sf http://localhost:8080/health; do
  TRIES=$((TRIES + 1))
  [ "$TRIES" -ge 10 ] && { echo "Gave up"; exit 1; }
  sleep 3
done
\`\`\`

## Functions and Exit Codes

Every command finishes with an **exit code**: **0 means success**, anything else means a problem. Scripts should follow the same rule, because pipelines and cron read that number.

\`\`\`bash
log() {
  echo "[$(date '+%F %T')] $1" | tee -a /var/log/rocket/deploy.log
}

cleanup() {
  rm -f /tmp/deploy.lock
}
trap cleanup EXIT              # always run cleanup, even if the script fails

log "Deploy started"
make test && log "Tests passed" || { log "Tests FAILED"; exit 1; }
\`\`\`

| Pattern | Means |
|---------|-------|
| a && b | Run b only if a worked |
| a, two pipe signs, b | Run b only if a failed (the "Tests FAILED" part above) |
| exit 0 / exit 1 | Finish with success / failure |
| trap cleanup EXIT | Run cleanup no matter how the script ends |

## A Complete Script: the Health Check

Maya wants every Rocket Pizza server to check itself every 5 minutes. Here's the plan:

[[diagram:linux-script-flow]]

And the script:

\`\`\`bash
#!/bin/bash
# /opt/rocket/healthcheck.sh: check disk and nginx, fix or alert
set -euo pipefail

LOG=/var/log/rocket/healthcheck.log
WEBHOOK="https://hooks.example.com/rocket-alerts"
LIMIT=80

log()   { echo "[$(date '+%F %T')] $1" >> "$LOG"; }
alert() { log "ALERT: $1"; curl -s -X POST -d "text=$(hostname): $1" "$WEBHOOK" > /dev/null; }

# 1. Disk: how full is / ?
USED=$(df / | awk 'NR==2 {print $5}' | tr -d '%')
if [ "$USED" -gt "$LIMIT" ]; then
  alert "Disk is $USED% full"
  exit 1
fi

# 2. Is nginx running? If not, try to restart it once.
if ! systemctl is-active --quiet nginx; then
  sudo systemctl restart nginx
  alert "nginx was down and has been restarted"
fi

log "All good (disk $USED%)"
exit 0
\`\`\`

| Part | What it means |
|------|------------------|
| LOG, WEBHOOK, LIMIT | Settings at the top, so they're easy to change |
| log() and alert() | Small helper functions, written once, used everywhere |
| df / with awk and tr | Read the "Use%" column for the main disk and strip the % sign |
| -gt "$LIMIT" | Is the number greater than 80? |
| systemctl is-active --quiet | Ask quietly; the exit code says yes (0) or no |
| exit 1 / exit 0 | Tell cron (and any monitoring) whether things are OK |

## Cron: Run It on a Schedule

**cron** is Linux's alarm clock. Each user has a list of jobs called a **crontab**:

\`\`\`bash
crontab -e     # edit your jobs
crontab -l     # list them
\`\`\`

Each line is five time fields, then the command:

[[diagram:linux-cron]]

Common schedules:

\`\`\`
*/5 * * * *   /opt/rocket/healthcheck.sh        # every 5 minutes
0 2 * * *     /opt/rocket/backup.sh             # every day at 02:00
30 2 * * 1    /opt/rocket/weekly-report.sh      # Mondays at 02:30
0 9 * * 1-5   /opt/rocket/standup-reminder.sh   # weekdays at 09:00
0 0 1 * *     /opt/rocket/monthly-cleanup.sh    # 1st of every month, midnight
@reboot       /opt/rocket/start-workers.sh      # once, when the server starts
\`\`\`

Not sure your line is right? Paste it into [crontab.guru](https://crontab.guru), which translates it into everyday words.

Two cron gotchas that catch everyone:

- **Cron has a tiny PATH.** A command that works in your terminal may be "not found" in cron. Use full paths like \`/usr/bin/pg_dump\`.
- **Cron is silent.** Send output to a log file so you can see what happened: \`/opt/rocket/backup.sh >> /var/log/rocket/backup.log 2>&1\`.

## Watching the System

When someone says "the server is slow", don't guess. Check four things:

[[diagram:linux-slow-server]]

\`\`\`bash
uptime                       # load average for the last 1, 5, 15 minutes
nproc                        # how many CPU cores (load above this = queueing)
top                          # live CPU and memory per process
free -h                      # memory: look at the "available" column
vmstat 1 5                   # CPU, memory, swap every second, 5 times
iostat -xz 1                 # disk busyness (from the sysstat package)
df -h                        # disk space
journalctl -p err --since "1 hour ago"   # recent errors from every service
dmesg -T | tail              # kernel messages (out of memory, disk errors)
\`\`\`

| You see | It probably means |
|---------|-------------------|
| Load average far above the core count | CPU is overloaded; find the busy process in top |
| "available" memory near zero, swap in use | Out of memory; something is leaking or too big |
| Out of memory: Killed process in dmesg | The kernel stopped a process to save the server |
| Disk at 100% or %util near 100 in iostat | Full disk, or a disk that can't keep up |

## SSH: Working on Remote Servers

You'll rarely sit in front of a server. You'll **SSH** into it: a secure, encrypted connection to its terminal.

\`\`\`bash
ssh maya@203.0.113.20                     # log in
ssh -i ~/.ssh/rocket.pem maya@203.0.113.20   # with a specific key file
ssh-keygen -t ed25519                     # make a key pair (once)
ssh-copy-id maya@203.0.113.20             # install your public key on the server
scp backup.tar.gz maya@203.0.113.20:/tmp/ # copy a file to the server
rsync -avz ./site/ maya@203.0.113.20:/var/www/site/   # sync a folder (only changes)
\`\`\`

[[diagram:linux-ssh-keys]]

Save typing with \`~/.ssh/config\`:

\`\`\`
Host web1
  HostName 203.0.113.20
  User maya
  IdentityFile ~/.ssh/id_ed25519
\`\`\`

Now \`ssh web1\` is enough. To lock a server down, Maya sets these in \`/etc/ssh/sshd_config\`, then runs \`sudo systemctl reload ssh\`, keeping her current session open in case of a mistake:

\`\`\`
PasswordAuthentication no    # keys only: password guessing becomes useless
PermitRootLogin no           # log in as yourself, then use sudo
\`\`\`

## A Real Story: The Backup That Never Ran

Rocket Pizza's database backup ran "every night" by cron. One day the database disk failed, and Maya went to restore last night's backup. The newest file was **three months old**.

What went wrong:

1. The script called \`pg_dump\` without its full path. It worked when tested by hand, but cron's tiny PATH couldn't find it.
2. The cron line ended with \`> /dev/null 2>&1\`, which threw away the error message.
3. The script had no \`set -e\` and no alert, so nobody noticed for three months.

Luckily, a copy existed on another server. Maya fixed the script with full paths, \`set -euo pipefail\`, a log file, an alert on failure, and a weekly **test restore**. **Lesson:** a backup you've never restored is just a hope.

## Linux Cheat Sheet

| Task | Command |
|------|---------|
| Where am I / what's here | \`pwd\`, \`ls -la\` |
| Make a runnable script | \`chmod +x script.sh\` |
| Follow a log live | \`tail -f file.log\` |
| Is a service running? | \`systemctl status nginx\` |
| Service logs | \`journalctl -u nginx -f\` |
| Size of each log folder | \`du -sh /var/log/*\` |
| Free disk / memory | \`df -h\`, \`free -h\` |
| Find text in files | \`grep -rn "word" /path\` |
| Stop a process | \`kill PID\` |
| Install software | \`sudo apt install name\` |
| Make an archive | \`tar -czvf out.tar.gz folder/\` |
| Edit scheduled jobs | \`crontab -e\` |
| Log in to a server | \`ssh user@host\` |
| Copy to a server | \`scp file user@host:/path\` |

## Try It Yourself

Write \`backup.sh\` that:

1. Starts with \`#!/bin/bash\` and \`set -euo pipefail\`.
2. Takes a folder name as \`$1\`, and exits with an error message if it's missing or doesn't exist.
3. Creates \`/tmp/backups/<folder>-<date>.tar.gz\` (hint: \`$(date +%F)\`).
4. Deletes backups older than 7 days with \`find ... -mtime +7 -delete\`.
5. Prints "Backup created" with the file's size (\`du -h\`).
6. Runs every night at 01:00 via cron, logging to a file. Check the log the next day!

## Key Takeaways

- A script is commands written down. Start every one with \`#!/bin/bash\` and \`set -euo pipefail\`.
- Exit code **0 means success**. Scripts, cron and pipelines all depend on it.
- Cron runs jobs on a schedule, but it has a **tiny PATH** and stays **silent** unless you log.
- Check CPU, memory, disk and logs before guessing why a server is slow.
- Use **SSH keys**, not passwords, and turn password logins off.

Practise these skills in the [Root Access lab](/labs/linux-admin).`,
};
