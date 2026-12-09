import { L, type Lab, type LastCmd } from "./types";
import { netEngine } from "./net-cmd";
import { allowed, here, resolve, type NetState } from "./net";

const ran = (l: LastCmd, re: RegExp) => re.test(l.raw.trim());
const said = (l: LastCmd, re: RegExp) => l.out.some((x) => re.test(x.s));
const on = (s: NetState, h: string) => here(s).name === h;
const api = (s: NetState) => s.hosts["api-01"];

export const netLab: Lab<NetState> = {
  id: "linux-net",
  title: "Linux Networking",
  kicker: "Lab 03",
  story: { title: "Packet Hunt: the 502 at 09:00", tagline: "nimbus.app is down. Somewhere between nginx and the API a packet is getting lost. Follow it." },
  blurb: "Debug a real outage across a tiny VPC: IPs and routes, DNS vs /etc/hosts, SSH keys and jump hosts, ports, sockets, firewalls and a live tcpdump of the TCP handshake.",
  color: "#22d3ee",
  icon: "bash",
  article: "linux-essentials",
  acts: ["Where am I?", "Names", "Keys", "The 502", "Inside api-01", "Proof"],
  narrator: { name: "Maya", role: "Incident commander", channel: "#inc-4711-nimbus-502", initial: "M" },
  welcome: [
    L.dim("bastion · 10.0.1.5 · the only box with SSH open to the world"),
    L.red("🚨 PagerDuty: P1 · nimbus.app → 502 Bad Gateway · started 08:55"),
    L.dim("type `help` for commands · `cat ticket-4711.txt` for the ticket · Tab completes"),
  ],
  legend: [["#f59e0b", "you / ssh hop"], ["#22d3ee", "packet that arrived"], ["#fb7185", "packet lost / broken"], ["#4ade80", "healthy / port open"], ["#fcd34d", "router"]],
  finale: "Root cause: a 'DNS cleanup' deleted api.internal, and the same deploy rebound the API to localhost behind a firewall that only allowed SSH. Three faults, one symptom. You found them layer by layer: name → route → port → firewall → socket.",
  engine: netEngine,
  missions: [
    // ACT 1 · Where am I?
    {
      id: "ipaddr", act: 0, title: "Your address", xp: 10,
      say: "Hi, I'm running this incident. Before chasing packets, know where you're standing. What IP does this bastion have?",
      brief: "Show this machine's network interfaces and IP address.",
      hints: ["ip addr"], learn: "`ip addr` lists interfaces. `lo` is loopback (127.0.0.1, this machine only). `eth0` has the real address: 10.0.1.5/24, where /24 means the first 3 numbers are the network.",
      check: (_, l) => l.ok && ran(l, /^ip\s+a(ddr)?\b/),
    },
    {
      id: "route", act: 0, title: "The way out", xp: 10,
      say: "Packets for your own /24 go straight out eth0. Everything else goes to the default gateway. Find it.",
      brief: "Show the routing table.",
      hints: ["ip route"], learn: "`default via 10.0.1.1` is the router. Anything not on 10.0.1.0/24 (the other subnet, the internet) is handed to it. No default route = no internet.",
      check: (_, l) => l.ok && ran(l, /^ip\s+r(oute)?\b/),
    },
    {
      id: "ping", act: 0, title: "Is web-01 alive?", xp: 10,
      say: "Is the web server even up? Send it 3 pings. Watch the packets fly in the scene.",
      brief: "Ping web-01 exactly 3 times.",
      hints: ["ping -c 3 web-01"], learn: "ping sends ICMP echo requests. Replies = the host is up and routable. `ttl` drops by 1 per router hop. ping does NOT tell you whether a service port works.",
      check: (_, l) => l.ok && ran(l, /^ping\b.*-c/) && said(l, /0% packet loss/) && /web-01|10\.0\.1\.10/.test(l.raw),
    },
    // ACT 2 · Names
    {
      id: "resolv", act: 1, title: "Who answers names?", xp: 10,
      say: "The ticket says 'DNS cleanup'. Suspicious. Which DNS server does this box ask?",
      brief: "Show the resolver config.",
      hints: ["cat /etc/resolv.conf"], learn: "`nameserver` = which DNS server to ask. `search internal` lets you type `web-01` instead of `web-01.internal`.",
      check: (_, l) => l.ok && ran(l, /resolv\.conf/),
    },
    {
      id: "dig", act: 1, title: "Ask DNS directly", xp: 15,
      say: "dig talks straight to the DNS server and shows the raw answer. Look up web-01's full name.",
      brief: "Look up web-01.internal with dig.",
      hints: ["dig web-01.internal"], learn: "The ANSWER SECTION is the record: name, TTL in seconds, class IN, type A (IPv4), address. dig ignores /etc/hosts and the search list. It shows what DNS itself says.",
      check: (_, l) => l.ok && ran(l, /^dig\b/) && said(l, /NOERROR/),
    },
    {
      id: "nxdomain", act: 1, title: "The missing record", xp: 20,
      say: "nginx on web-01 proxies to `api.internal`. Ask DNS about that one.",
      brief: "Look up api.internal.",
      hints: ["dig api.internal"], learn: "NXDOMAIN = 'this name does not exist'. The cleanup deleted the API's record. Every client that uses the name is now broken, even though the server itself is fine.",
      check: (_, l) => ran(l, /^(dig|nslookup|host)\b.*api\.internal/) && said(l, /NXDOMAIN/),
    },
    // ACT 3 · Keys
    {
      id: "keygen", act: 2, title: "Make a key", xp: 15,
      say: "We need to get onto web-01. Password logins are disabled everywhere (good!). Generate an SSH keypair on the bastion.",
      brief: "Generate an ed25519 SSH keypair.",
      hints: ["ssh-keygen -t ed25519", "ls -a ~/.ssh"], learn: "A keypair = a private key (stays here, never shared) and a public key (.pub, safe to hand out). Servers that have your public key let in whoever holds the private one.",
      check: (s) => !!s.key,
    },
    {
      id: "copyid", act: 2, title: "Hand over the public key", xp: 15,
      say: "Now install your PUBLIC key on web-01. There's a command made for exactly this.",
      brief: "Copy your public key to web-01.",
      hints: ["ssh-copy-id web-01"], learn: "`ssh-copy-id` appends your .pub to ~/.ssh/authorized_keys on the server. From then on, login is by key. The private key never leaves the bastion.",
      check: (s) => s.authorized.includes("web-01"),
    },
    {
      id: "sshweb", act: 2, title: "Hop in", xp: 15,
      say: "SSH into web-01. First contact asks you to trust the host's fingerprint. That's SSH protecting YOU from impostor servers.",
      brief: "SSH into web-01.",
      hints: ["ssh web-01"], learn: "known_hosts remembers each server's fingerprint. If it ever changes unexpectedly, ssh screams. Take that warning seriously: it can mean a man-in-the-middle.",
      check: (s) => on(s, "web-01"),
    },
    // ACT 4 · The 502
    {
      id: "curl502", act: 3, title: "Reproduce it", xp: 15,
      say: "You're on the web server. Reproduce the bug locally, headers only.",
      brief: "Fetch http://localhost on web-01 and see the status code.",
      hints: ["curl -I http://localhost"], learn: "`curl -I` sends a HEAD request and prints only the status and headers. 502 Bad Gateway = nginx itself is fine, but the upstream it proxies to failed.",
      check: (s, l) => on(s, "web-01") && ran(l, /^curl\b/) && said(l, /HTTP\/1\.1 50[24]/),
    },
    {
      id: "errlog", act: 3, title: "Read nginx's mind", xp: 15,
      say: "nginx always says WHY in its error log. Read the last lines.",
      brief: "Read /var/log/nginx/error.log on web-01.",
      hints: ["tail /var/log/nginx/error.log"], learn: "Status codes tell you THAT something broke; logs tell you WHY. For nginx that's /var/log/nginx/error.log; for systemd services, `journalctl -u NAME`.",
      check: (s, l) => on(s, "web-01") && l.ok && ran(l, /error\.log/),
    },
    {
      id: "hosts", act: 3, title: "Patch the name", xp: 30, boss: true,
      say: "Boss ⚔ The DNS team will restore the record 'by Friday'. Unblock prod now: pin api.internal to 10.0.2.20 in web-01's /etc/hosts. Careful: `sudo echo … >> /etc/hosts` does NOT work. Find out why.",
      brief: "Make api.internal resolve to 10.0.2.20 on web-01.",
      hints: ['echo "10.0.2.20 api.internal" | sudo tee -a /etc/hosts', "getent hosts api.internal"],
      learn: "/etc/hosts is checked BEFORE DNS. The redirect `>>` is done by YOUR shell, before sudo even runs, so it fails. `| sudo tee -a FILE` makes a root process do the writing. Use `getent hosts` (not dig) to test what apps will really see.",
      check: (s) => resolve(s, s.hosts["web-01"], "api.internal")?.ip === "10.0.2.20",
    },
    {
      id: "nc", act: 3, title: "Knock on the port", xp: 20,
      say: "Name fixed. curl again… now it's a 504. The name resolves, so: can we even open a TCP connection to port 8080?",
      brief: "Test whether api.internal:8080 accepts TCP connections.",
      hints: ["nc -zv api.internal 8080"], learn: "`nc -zv HOST PORT` just tries the TCP handshake. Timed out = something silently DROPs packets (usually a firewall). Refused = the host answered, but nothing listens there.",
      check: (_, l) => ran(l, /^(nc|telnet)\b.*8080/) && said(l, /timed out|refused/),
    },
    {
      id: "trace", act: 3, title: "Follow the hops", xp: 15,
      say: "web-01 and api-01 live on different subnets. Show me the path a packet takes.",
      brief: "Trace the route to api.internal.",
      hints: ["traceroute api.internal"], learn: "Each line is one router hop. Different subnet = through the router (10.0.1.1), then the target. Since the path works, the problem is ON api-01 itself.",
      check: (_, l) => l.ok && ran(l, /^(traceroute|tracepath|mtr)\b/) && said(l, /router/),
    },
    // ACT 5 · Inside api-01
    {
      id: "sshapi", act: 4, title: "Jump to api-01", xp: 20,
      say: "We need eyes on api-01. Your key lives on the bastion, so hop back, install it on api-01, then go in.",
      brief: "Get a shell on api-01.",
      hints: ["exit", "ssh-copy-id api-01", "ssh api-01"], learn: "This is the bastion (jump host) pattern: only one box faces the internet; you reach private hosts through it. `ssh -J bastion api-01` does the hop in one go.",
      check: (s) => on(s, "api-01"),
    },
    {
      id: "ss", act: 4, title: "What's listening?", xp: 20,
      say: "Which sockets are open on this machine, and on which address?",
      brief: "List listening TCP/UDP sockets with their processes.",
      hints: ["sudo ss -tulpn"], learn: "`ss -tulpn` = tcp, udp, listening, process, numeric. `0.0.0.0:8080` = every interface. `127.0.0.1:8080` = only this machine can connect. 'Works on the box, fails from outside' is almost always this.",
      check: (s, l) => on(s, "api-01") && l.ok && ran(l, /^(sudo\s+)?(ss|netstat)\b/) && said(l, /:8080/),
    },
    {
      id: "ufwstat", act: 4, title: "Check the firewall", xp: 15,
      say: "The timeout said 'firewall'. Ask this box's firewall what it allows.",
      brief: "Show ufw's status and rules.",
      hints: ["sudo ufw status"], learn: "ufw (uncomplicated firewall) wraps iptables/nftables. Default: deny incoming, allow outgoing. Only listed ports get in, here only 22.",
      check: (s, l) => on(s, "api-01") && l.ok && ran(l, /ufw\s+status/),
    },
    {
      id: "bind", act: 4, title: "Listen on the network", xp: 30, boss: true,
      say: "Boss ⚔ Two faults on this box. First: the API listens on 127.0.0.1. Change it to 0.0.0.0 in /etc/api/api.conf and restart the service.",
      brief: "Make the API listen on 0.0.0.0:8080.",
      hints: ["sudo sed -i 's/127.0.0.1/0.0.0.0/' /etc/api/api.conf", "sudo systemctl restart api", "ss -tln"],
      learn: "Config changes do nothing until the service re-reads them: restart (or reload). `sed -i 's/old/new/' file` edits in place. Always `cat` the file afterwards.",
      check: (s) => api(s).listen.some((l) => l.port === 8080 && l.addr === "0.0.0.0"),
    },
    {
      id: "allow", act: 4, title: "Open exactly one door", xp: 30, boss: true,
      say: "Second fault: the firewall. Allow 8080, but ONLY from the public subnet where web-01 lives (10.0.1.0/24). Not from the whole world.",
      brief: "Allow TCP 8080 into api-01 from 10.0.1.0/24.",
      hints: ["sudo ufw allow from 10.0.1.0/24 to any port 8080", "sudo ufw status"],
      learn: "Least privilege for networks: open the port only to the sources that need it. `ufw disable` would 'fix' it too, by opening every port to everyone.",
      check: (s) => api(s).ufw.on && allowed(api(s), 8080, "10.0.1.10") && !allowed(api(s), 8080, "203.0.113.9"),
    },
    // ACT 6 · Proof
    {
      id: "tcpdump", act: 5, title: "Watch the handshake", xp: 25,
      say: "Prove it at the packet level. nginx health-checks the API every few seconds. Capture those packets on port 8080.",
      brief: "Capture traffic on port 8080 and spot the SYN, SYN-ACK, ACK.",
      hints: ["sudo tcpdump -i eth0 -c 6 port 8080"], learn: "TCP starts with a 3-way handshake: [S] SYN → [S.] SYN-ACK → [.] ACK. Only SYNs = dropped. SYN then [R.] = refused. Full handshake = the network is fine.",
      check: (_, l) => ran(l, /tcpdump/) && said(l, /Flags \[S\.\]/),
    },
    {
      id: "green", act: 5, title: "Close the incident", xp: 40, boss: true,
      say: "Final boss ⚔ Go back to web-01 and show me a 200 from nginx. Then I can resolve the page.",
      brief: "From web-01, get HTTP 200 from http://localhost.",
      hints: ["exit", "ssh web-01", "curl -I http://localhost"],
      learn: "Verify at the user's edge, not just the component you fixed. Debug order to remember: name (DNS) → route (ip/traceroute) → port (nc) → firewall (ufw) → socket (ss) → app (logs).",
      check: (s, l) => on(s, "web-01") && ran(l, /^curl\b/) && said(l, /200 OK/),
    },
    {
      id: "scp", act: 5, title: "Evidence for the postmortem", xp: 20,
      say: "Nice work. 🎉 Last thing: grab api-01's log onto the bastion for the postmortem doc.",
      brief: "Copy /var/log/api/api.log from api-01 to your home on the bastion.",
      hints: ["exit", "scp api-01:/var/log/api/api.log ~/"], learn: "scp copies files over SSH, same keys and same rules. `HOST:/path` = remote. For big folders, `rsync -avz` resumes and only sends changes.",
      check: (s) => !!s.hosts.bastion.files["/home/dev/api.log"],
    },
  ],
};
