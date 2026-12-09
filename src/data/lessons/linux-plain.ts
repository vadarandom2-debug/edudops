import type { Article } from "@/data/curriculum";

// Plain-English Linux lessons. Running story: Rocket Pizza (Maya = DevOps, Leo = developer).

export const LINUX_ORGANISED: Article = {
  id: "linux-plain-english",
  slug: "linux-plain-english",
  title: "Linux: How a Server Is Organised",
  description: "What Linux is, how it's layered, where files live, and who's allowed to touch them: users, groups and permissions.",
  week: 4,
  readTime: 14,
  xp: 100,
  tags: ["linux", "beginner", "permissions", "plain-english"],
  content: `# Linux: How a Server Is Organised

Every Rocket Pizza order is handled by servers running **Linux**. So are most websites, almost every cloud server, every Docker container and every Android phone. If you work in DevOps, you'll spend a lot of time inside Linux, usually through a black window with a blinking cursor. Let's make that window feel like home.

## What Is Linux, and Why Does DevOps Need It?

Linux is an **operating system**, like Windows or macOS: the base software that runs a computer. A Finnish student, Linus Torvalds, started it in 1991 and shared the code for free. Thousands of people improved it, and today it runs the internet.

| Why DevOps engineers need Linux | What it means for you |
|---------------------------------|-----------------------|
| It runs most servers and clouds | The machines you manage are Linux |
| Containers are Linux | Every Docker image is a small Linux system |
| Everything is a text command | Anything you type can be put in a script and automated |
| It's free and open | No licence costs, and you can read how it works |
| Pipelines run on Linux | GitHub Actions and Azure DevOps agents are usually Ubuntu |

## The Layers

A Linux computer works like a restaurant. The **hardware** is the building and the ovens. The **kernel** is the manager who decides who uses which oven and when. The **shell** is the waiter who takes your order and passes it on. The **apps** are the dishes you actually wanted.

[[diagram:linux-layers]]

You never talk to the kernel directly. You type into the **shell** (usually **bash**), and the shell asks the kernel for you.

## Distributions: Same Engine, Different Cars

The kernel is the engine. A **distribution** (distro) is a complete car built around it, with its own tools and its own way of installing software.

| Distro | Package manager | Where you'll meet it |
|--------|-----------------|----------------------|
| Ubuntu | apt | The most common cloud and pipeline server |
| Debian | apt | Stable servers; many Docker images |
| Red Hat Enterprise Linux (RHEL) | dnf | Banks and big companies (paid support) |
| Rocky / AlmaLinux | dnf | Free RHEL look-alikes |
| Amazon Linux | dnf | AWS servers |
| Alpine | apk | Tiny Docker images (about 5 MB) |
| Fedora | dnf | Developer laptops, newest features |

Learn one well (Ubuntu is a great start). The others are 90% the same.

## The Terminal and the Prompt

Open a terminal on a Rocket Pizza server and you'll see:

\`\`\`
maya@web-01:~$
\`\`\`

| Part | Meaning |
|------|---------|
| maya | Who you are logged in as |
| web-01 | The computer's name (hostname) |
| ~ | Where you are: ~ means your home folder |
| $ | You're a normal user. A # means you're root (the all-powerful admin). Be careful! |

Keyboard shortcuts that save hours:

| Key | What it does |
|-----|--------------|
| Tab | Finish a file or command name for you. Press twice to see options |
| ↑ / ↓ | Scroll through commands you typed before |
| Ctrl+R | Search your command history |
| Ctrl+C | Stop the running command |
| Ctrl+L | Clear the screen |
| Ctrl+A / Ctrl+E | Jump to the start / end of the line |
| !! | Repeat the last command (\`sudo !!\` = "again, as admin") |

Stuck on a command? \`man ls\` opens its manual (press q to quit), and \`ls --help\` gives a short version.

## The Folder Tree

Windows has C:\\ and D:\\. Linux has **one** tree that starts at \`/\`, called "root". Everything hangs off it, even extra disks.

[[diagram:linux-fs-tree]]

| Folder | What lives there | Rocket Pizza example |
|--------|------------------|----------------------|
| /etc | Settings files | /etc/nginx/nginx.conf |
| /home | Each user's personal folder | /home/maya |
| /var | Things that change: logs, data | /var/log/nginx/access.log |
| /usr | Installed programs | /usr/bin/python3 |
| /bin, /sbin | Essential commands | /bin/ls |
| /tmp | Scratch space, cleaned on reboot | Temporary downloads |
| /opt | Extra software added by hand | /opt/rocket-api |
| /root | The root user's home folder | Admin's private files |
| /dev | Devices (disks, terminals) | /dev/sda is the first disk |
| /proc | Live info from the kernel | /proc/cpuinfo |

## Moving Around

\`\`\`bash
pwd                      # where am I?  -> /home/maya
ls                       # what's here?
ls -la                   # everything, with details and hidden files
cd /var/log              # go to a folder (absolute path: starts with /)
cd nginx                 # go into a sub-folder (relative path)
cd ..                    # up one level
cd ~                     # home (just "cd" works too)
cd -                     # back to the previous folder
\`\`\`

An **absolute path** starts at \`/\` and works from anywhere. A **relative path** starts from where you are now. Hidden files start with a dot, like \`.bashrc\`. Only \`ls -a\` shows them.

## Working with Files and Folders

\`\`\`bash
touch notes.txt                        # create an empty file
mkdir -p projects/rocket/logs          # make folders, including parents
cp nginx.conf nginx.conf.bak           # copy a file (make a backup!)
cp -r configs/ configs-backup/         # copy a whole folder
mv old-name.txt new-name.txt           # rename
mv report.txt ~/archive/               # move
rm notes.txt                           # delete a file (no recycle bin!)
rm -r old-folder/                      # delete a folder and everything in it
find /var/log -name "*.log" -mtime +7  # .log files older than 7 days
find / -size +500M 2>/dev/null         # files bigger than 500 MB
\`\`\`

**Warning:** Linux has no recycle bin. \`rm -rf\` deletes instantly and forever. Read the command twice before pressing Enter, especially as root.

## Permissions: Who Can Do What

Every file has an **owner**, a **group**, and three sets of rights. Run \`ls -l\`:

\`\`\`
-rwxr-xr-x  1 maya devops  1.2K Mar 10 09:14 deploy.sh
\`\`\`

[[diagram:linux-perms]]

- **r** (read) = look inside. **w** (write) = change it. **x** (execute) = run it as a program (for a folder: go inside it).
- The three groups of letters are for the **owner**, the **group**, and **everyone else**.
- Each letter has a number: r=4, w=2, x=1. Add them up per group.

| Number | Letters | Typical use |
|--------|---------|-------------|
| 755 | rwxr-xr-x | Scripts and folders: you change, others read and run |
| 644 | rw-r--r-- | Normal files: you change, others read |
| 600 | rw------- | Private keys and secrets: only you |
| 700 | rwx------ | Your private folder (like ~/.ssh) |
| 777 | rwxrwxrwx | Everyone can do everything. Almost always a mistake! |

Changing permissions and owners:

\`\`\`bash
chmod +x deploy.sh               # make it runnable
chmod 600 ~/.ssh/id_ed25519      # private key: owner only
chmod -R 755 /srv/menu           # a whole folder (-R = recursive)
sudo chown maya:devops app.log   # new owner and group
sudo chown -R www-data /var/www  # a whole folder
\`\`\`

Three special extras you'll see sometimes:

| Special bit | Shows as | What it does | Example |
|-------------|----------|--------------|---------|
| SUID | rw**s** for owner | Runs as the file's owner, not you | /usr/bin/passwd can update the password file |
| SGID | rw**s** for group | New files in a folder get the folder's group | A shared team folder |
| Sticky bit | rw**t** at the end | Only a file's owner can delete it | /tmp, where everyone writes |

## Users and Groups

Linux keeps its list of people in plain text files:

| File | What's in it |
|------|--------------|
| /etc/passwd | Every user: name, ID, home folder, shell (no passwords, despite the name) |
| /etc/shadow | Scrambled (hashed) passwords. Only root can read it |
| /etc/group | Every group and its members |

\`\`\`bash
sudo useradd -m -s /bin/bash leo     # new user with a home folder and bash
sudo passwd leo                      # set their password
sudo usermod -aG devops,docker leo   # add to groups (-a = append, don't replace!)
groups leo                           # which groups is leo in?
id leo                               # user ID, group IDs
sudo userdel -r olduser              # remove a user and their home folder
\`\`\`

[[diagram:linux-users]]

**root** is the all-powerful admin account. Logging in as root is risky, so instead you use **sudo** ("superuser do") for single commands. It asks for *your* password and records what you ran in a log. Who may use sudo is set in \`/etc/sudoers\`; always edit it with \`sudo visudo\`, which checks for typos that could lock everyone out.

## A Real Story: "Permission denied" at 2 a.m.

The nightly deploy fails:

\`\`\`
./deploy.sh: line 14: /var/log/rocket/deploy.log: Permission denied
\`\`\`

Maya checks who owns that folder:

\`\`\`bash
ls -ld /var/log/rocket
# drwxr-xr-x 2 root root 4096 Mar 10 /var/log/rocket
\`\`\`

The folder belongs to **root**, and the deploy runs as the user **deployer**. A junior suggests \`chmod 777\`. Maya says no: that would let *any* program on the server write there, including an attacker's. Instead she gives the right group access:

\`\`\`bash
sudo chown root:devops /var/log/rocket
sudo chmod 775 /var/log/rocket
sudo usermod -aG devops deployer
\`\`\`

The next deploy works. **Lesson:** fix permissions with the right owner or group. Never 777.

## Try It Yourself

1. Run \`pwd\`, \`whoami\`, \`hostname\` and \`uptime\`. What does each tell you?
2. Make \`devops-lab/scripts\`, \`devops-lab/configs\` and \`devops-lab/logs\` with one \`mkdir -p\` command.
3. Create \`secret.key\` and set it to 600. Check with \`ls -l\`.
4. Create \`deploy.sh\` containing \`echo "Deploying..."\`, set it to 755 and run it with \`./deploy.sh\`.
5. Read these out loud as numbers: \`-rw-r--r--\`, \`drwxr-xr-x\`, \`-rw-------\`.
6. Find every \`.conf\` file under \`/etc\` with \`find\`.

## Key Takeaways

- Linux is layered: **you → shell → kernel → hardware**.
- Everything lives in **one tree** starting at \`/\`: settings in /etc, logs in /var/log, your files in /home.
- Permissions are **r, w, x** for **owner, group, others**; 755 and 644 are the everyday numbers, 777 is a red flag.
- Use **sudo** for admin tasks and **groups** to share access safely.

**Next up**: the everyday tools for logs, processes, packages and disks in [The Linux Toolbox](/learn/linux-toolbox).`,
};
