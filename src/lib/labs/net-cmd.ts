import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import type { Fx } from "./scene";
import { HOME, here, hops, initNet, netScene, owner, resolve, subnet, tcp, upstream, type Host, type NetState, type Rule, type Tcp } from "./net";

type Ctx = { s: NetState; h: Host; root: boolean; stdin?: string };
type Out = Line[];
const ms = (base: number, i = 0) => (base + ((i * 37) % 13) / 100).toFixed(2);
const PORTS: Record<string, number> = { ssh: 22, http: 80, https: 443, postgres: 5432, "http-alt": 8080 };
const SVC: Record<number, string> = { 22: "ssh", 80: "http", 443: "https", 5432: "postgresql", 8080: "http-alt", 53: "domain" };

const abs = (p: string) => (p.startsWith("~") ? HOME + p.slice(1) : p.startsWith("/") ? p : `${HOME}/${p.replace(/^\.\//, "")}`).replace(/\/$/, "") || "/";
const writable = (p: string) => p.startsWith(HOME + "/") || p.startsWith("/tmp/");
const probe = (c: Ctx, to: string, ok: boolean, kind: "ssh" | "pkt" = "pkt") => c.s.probes.push({ from: c.h.name, to, ok, kind });

function readFile(c: Ctx, p: string): string | null {
  if (c.h.name === "web-01" && p === "/var/log/nginx/error.log") {
    const u = upstream(c.s);
    const rows = ["2026/12/07 08:41:02 [notice] 902#902: nginx/1.24.0 started"];
    if (u.code !== 200) for (const t of ["08:55:14", "09:02:40", "09:13:07"]) rows.push(`2026/12/07 ${t} [error] 903#903: *${t.slice(3, 5)}1 ${u.why}, client: 203.0.113.50, server: nimbus.app`);
    return rows.join("\n") + "\n";
  }
  if (p === `${HOME}/.ssh/known_hosts`) return c.s.known.map((k) => `${k} ssh-ed25519 AAAAC3Nza…`).join("\n") + "\n";
  return c.h.files[p] ?? null;
}

function curl(c: Ctx, args: string[], flags: string): Out {
  const url = args.find((a) => !a.startsWith("-"));
  if (!url) return [L.err("curl: try 'curl -I http://localhost'")];
  const m = url.match(/^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/);
  if (!m) return [L.err(`curl: (3) URL rejected: ${url}`)];
  const [, scheme = "http", name, p, path = "/"] = m;
  const port = Number(p ?? (scheme === "https" ? 443 : 80));
  const head = flags.includes("I"), verbose = flags.includes("v");
  const r = resolve(c.s, c.h, name);
  if (!r) { probe(c, "dns", false); return [L.red(`curl: (6) Could not resolve host: ${name}`)]; }
  const t = tcp(c.s, c.h, r.ip, port);
  const who = owner(c.s, c.h, r.ip) ?? "?";
  probe(c, who, t === "ok");
  const v: Out = verbose ? [L.dim(`*   Trying ${r.ip}:${port}...`)] : [];
  if (t === "timeout") return [...v, L.red(`curl: (28) Failed to connect to ${name} port ${port} after 10002 ms: Timeout was reached`)];
  if (t !== "ok") return [...v, L.red(`curl: (7) Failed to connect to ${name} port ${port} after 1 ms: ${t === "refused" ? "Couldn't connect to server (Connection refused)" : "No route to host"}`)];
  if (verbose) v.push(L.dim(`* Connected to ${name} (${r.ip}) port ${port}`), L.dim(`> ${head ? "HEAD" : "GET"} ${path} HTTP/1.1`), L.dim(`> Host: ${name}`));
  let code = 200, body = "", server = "nginx/1.24.0", type = "text/html";
  if (who === "internet") { server = "ECS (nyd/D179)"; body = "<!doctype html><title>Example Domain</title>"; }
  else if (port === 80 && who === "web-01") { const u = upstream(c.s); code = u.code; c.s.web = code; body = code === 200 ? "<h1>Nimbus Notes</h1> · 12 notes synced" : `<html><center><h1>${code} ${code === 504 ? "Gateway Time-out" : "Bad Gateway"}</h1></center><hr><center>nginx/1.24.0</center></html>`; }
  else if (port === 8080 && who === "api-01") { server = "nimbus-api/2.4.1"; type = "application/json"; body = path.startsWith("/health") ? '{"status":"ok","db":"ok","version":"2.4.1"}' : '{"notes":12}'; }
  else return [...v, L.red(`curl: (52) Empty reply from server (port ${port} isn't speaking HTTP)`)];
  const reason = code === 200 ? "OK" : code === 504 ? "Gateway Time-out" : "Bad Gateway";
  const status = (code === 200 ? L.ok : L.red)(`HTTP/1.1 ${code} ${reason}`);
  const hdrs = [L.out(`Server: ${server}`), L.out(`Content-Type: ${type}`), L.out(`Content-Length: ${body.length}`)];
  if (head || verbose) return [...v, status, ...hdrs, ...(head ? [] : [L.out(""), L.out(body)])];
  return [L.out(body)];
}

function ssh(c: Ctx, args: string[]): Out {
  const target = args.find((a) => !a.startsWith("-"))?.replace(/^\w+@/, "");
  if (!target) return [L.err("usage: ssh [user@]host")];
  const r = resolve(c.s, c.h, target);
  if (!r) return [L.err(`ssh: Could not resolve hostname ${target}: Name or service not known`)];
  const who = owner(c.s, c.h, r.ip);
  if (!who || !c.s.hosts[who]) return [L.red(`ssh: connect to host ${target} port 22: ${who ? "Connection refused" : "No route to host"}`)];
  if (who === c.h.name) return [L.warn(`you're already on ${who} 🙂`)];
  const t = tcp(c.s, c.h, r.ip, 22);
  if (t !== "ok") { probe(c, who, false, "ssh"); return [L.red(`ssh: connect to host ${target} port 22: Connection ${t === "timeout" ? "timed out" : "refused"}`)]; }
  const out: Out = [];
  if (c.h.name !== "bastion" || !c.s.key || !c.s.authorized.includes(who)) {
    probe(c, who, false, "ssh");
    out.push(L.err(`dev@${target}: Permission denied (publickey).`));
    if (c.h.name !== "bastion") out.push(L.dim("hint: your private key lives on the bastion. `exit` back there and hop from it."));
    else if (!c.s.key) out.push(L.dim("hint: password logins are disabled here. Make a key first → ssh-keygen -t ed25519"));
    else out.push(L.dim(`hint: ${who} doesn't know your key yet → ssh-copy-id ${target}`));
    return out;
  }
  if (!c.s.known.includes(who)) {
    out.push(L.dim(`The authenticity of host '${target} (${r.ip})' can't be established.`), L.dim("ED25519 key fingerprint is SHA256:" + btoa(who + "nimbus").slice(0, 22) + "."), L.dim("Are you sure you want to continue connecting (yes/no)? yes"), L.warn(`Warning: Permanently added '${target}' (ED25519) to the list of known hosts.`));
    c.s.known.push(who);
  }
  probe(c, who, true, "ssh");
  c.s.at.push(who);
  return [...out, L.ok(`Welcome to Ubuntu 24.04 LTS (${who} · ${r.ip})`), L.dim("Last login: Mon Dec  7 08:30:12 2026 from 10.0.1.5")];
}

function ufw(c: Ctx, args: string[]): Out {
  if (!c.root) return [L.err("ERROR: You need to be root to run this script"), L.dim("hint: sudo ufw " + args.join(" "))];
  const h = c.h, [sub, ...rest] = args;
  const show = (r: Rule) => `${String(r.port).padEnd(22)}ALLOW IN    ${r.from ?? "Anywhere"}`;
  if (!sub || sub === "status") {
    if (!h.ufw.on) return [L.out("Status: inactive")];
    return [L.out("Status: active"), ...(rest[0] === "verbose" ? [L.out("Default: deny (incoming), allow (outgoing)")] : []), L.out(""), L.out("To                    Action      From"), L.out("--                    ------      ----"), ...h.ufw.rules.map((r, i) => L.out((rest[0] === "numbered" ? `[${i + 1}] ` : "") + show(r)))];
  }
  if (sub === "enable") { h.ufw.on = true; return [L.ok("Firewall is active and enabled on system startup")]; }
  if (sub === "disable") { h.ufw.on = false; return [L.out("Firewall stopped and disabled on system startup"), L.warn("⚠ every port on this box is now reachable. Prefer one precise `ufw allow` rule.")]; }
  const del = sub === "delete";
  const words = del ? rest.slice(1) : rest;
  if ((del ? rest[0] : sub) !== "allow") return [L.err("usage: ufw allow PORT[/tcp] | ufw allow from CIDR to any port PORT | ufw delete allow PORT | ufw status")];
  let rule: Rule | null = null;
  if (words[0] === "from") {
    const pi = words.indexOf("port");
    const port = Number(words[pi + 1]);
    if (pi < 0 || !port) return [L.err("ERROR: Wrong number of arguments (try: ufw allow from 10.0.1.0/24 to any port 8080)")];
    rule = { port, from: words[1] === "any" ? undefined : words[1] };
  } else {
    const port = PORTS[words[0]] ?? Number((words[0] ?? "").split("/")[0]);
    if (!port) return [L.err(`ERROR: Bad port '${words[0] ?? ""}'`)];
    rule = { port };
  }
  const same = (r: Rule) => r.port === rule!.port && r.from === rule!.from;
  if (del) { h.ufw.rules = h.ufw.rules.filter((r) => !same(r)); return [L.out("Rule deleted")]; }
  if (h.ufw.rules.some(same)) return [L.dim("Skipping adding existing rule")];
  h.ufw.rules.push(rule);
  return [L.ok(`Rule added`), ...(rule.from ? [] : [L.dim(`note: port ${rule.port} is now open to ANY source. \`ufw allow from <cidr> to any port ${rule.port}\` is tighter.`)])];
}

function tcpdump(c: Ctx, args: string[]): Out {
  if (!c.root) return [L.err("tcpdump: eth0: You don't have permission to perform this capture on that device"), L.dim("hint: sudo tcpdump -i eth0 -c 6 port 8080")];
  const pi = args.indexOf("port"), port = pi >= 0 ? Number(args[pi + 1]) : 0;
  const ci = args.indexOf("-c"), max = ci >= 0 ? Number(args[ci + 1]) || 6 : 6;
  const out: Out = [L.dim("tcpdump: verbose output suppressed, use -v for full protocol decode"), L.dim("listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes")];
  const web = c.s.hosts["web-01"], api = c.s.hosts["api-01"];
  const onPath = c.h.name === "web-01" || c.h.name === "api-01";
  const u = upstream(c.s);
  const pk: string[] = [];
  if (onPath && (!port || port === 8080) && u.tcp) {
    const a = `${web.ip}.48122`, b = `${api.ip}.8080`;
    {
      if (u.tcp === "timeout") pk.push(`${a} > ${b}: Flags [S], seq 1804289383, win 64240, length 0`, `${a} > ${b}: Flags [S], seq 1804289383, win 64240, length 0   (retransmit)`, `${a} > ${b}: Flags [S], seq 1804289383, win 64240, length 0   (retransmit)`);
      else if (u.tcp === "refused") pk.push(`${a} > ${b}: Flags [S], seq 1804289383, win 64240, length 0`, `${b} > ${a}: Flags [R.], seq 0, ack 1804289384, win 0, length 0`);
      else pk.push(`${a} > ${b}: Flags [S], seq 1804289383, win 64240, length 0`, `${b} > ${a}: Flags [S.], seq 846930886, ack 1804289384, win 65160, length 0`, `${a} > ${b}: Flags [.], ack 1, win 502, length 0`, `${a} > ${b}: Flags [P.], seq 1:78, ack 1: HTTP: GET /health HTTP/1.1`, `${b} > ${a}: Flags [P.], seq 1:156, ack 78: HTTP: HTTP/1.1 200 OK`, `${a} > ${b}: Flags [F.], seq 78, ack 156, length 0`);
    }
  } else if (!port || port === 22) pk.push(`10.0.1.5.51022 > ${c.h.ip}.22: Flags [P.], seq 1:37, ack 1, length 36`, `${c.h.ip}.22 > 10.0.1.5.51022: Flags [P.], seq 1:69, ack 37, length 68`);
  const got = pk.slice(0, max);
  got.forEach((p, i) => out.push((/\[S\.\]|200 OK/.test(p) ? L.ok : /\[R\.\]|retransmit/.test(p) ? L.red : L.out)(`09:41:07.${String(120456 + i * 311).padStart(6, "0")} IP ${p}`)));
  out.push(L.dim(`${got.length} packets captured`));
  if (!got.length) out.push(L.dim(u.tcp ? "nothing matched that filter here" : "no packets: nginx can't even resolve api.internal, so it never sends a SYN"));
  if (got.length && u.tcp) probe(c, c.h.name === "api-01" ? "web-01" : "api-01", u.tcp === "ok");
  return out;
}

function exec(c: Ctx, argv: string[]): Out {
  const [cmd, ...rest] = argv;
  const flags = rest.filter((a) => /^-[a-zA-Z]+$/.test(a)).map((a) => a.slice(1)).join("");
  const args = rest.filter((a) => !/^-[a-zA-Z]+$/.test(a));
  const h = c.h, s = c.s;
  switch (cmd) {
    case "sudo": return rest.length ? exec({ ...c, root: true }, rest) : [L.err("usage: sudo COMMAND")];
    case "help": return [L.info("network:  ip addr | ip route | ip neigh | hostname -I | ping -c 3 HOST | traceroute HOST"), L.info("names:    cat /etc/hosts | cat /etc/resolv.conf | dig NAME | nslookup NAME | getent hosts NAME"), L.info("ports:    curl -I URL | nc -zv HOST PORT | ss -tulpn | sudo tcpdump -i eth0 port N"), L.info("access:   ssh-keygen | ssh-copy-id HOST | ssh HOST | exit | scp HOST:PATH DEST"), L.info("fix:      sudo ufw status | sudo ufw allow … | sudo sed -i 's/a/b/' FILE | sudo systemctl restart SVC"), L.info("files:    ls | cat | grep | head | tail | echo … | sudo tee -a FILE")];
    case "whoami": return [L.out(c.root ? "root" : "dev")];
    case "hostname": return [L.out(flags.includes("I") ? h.ip : h.name)];
    case "cd": return [L.dim("(this lab keeps you in ~. Use full paths: cat /etc/hosts)")];
    case "ip": {
      const sub = (args[0] ?? "addr")[0];
      if (sub === "a") return [L.out("1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN"), L.dim("    inet 127.0.0.1/8 scope host lo"), L.out("2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP"), L.dim(`    link/ether ${h.mac} brd ff:ff:ff:ff:ff:ff`), L.info(`    inet ${h.ip}/24 brd ${subnet(h.ip)}.255 scope global eth0`)];
      if (sub === "r") return [L.info(`default via ${h.gw} dev eth0 proto dhcp`), L.out(`${subnet(h.ip)}.0/24 dev eth0 proto kernel scope link src ${h.ip}`)];
      if (sub === "n") return [L.out(`${h.gw} dev eth0 lladdr 02:42:0a:00:${h.gw.split(".")[2].padStart(2, "0")}:01 REACHABLE`), ...Object.values(s.hosts).filter((x) => x !== h && subnet(x.ip) === subnet(h.ip)).map((x) => L.out(`${x.ip} dev eth0 lladdr ${x.mac} STALE`))];
      if (sub === "l") return [L.out("1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN"), L.out("2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP"), L.dim(`    link/ether ${h.mac}`)];
      return [L.err(`Object "${args[0]}" is unknown, try "ip addr", "ip route", "ip neigh" or "ip link".`)];
    }
    case "ping": {
      const name = args.find((a) => !/^\d+$/.test(a));
      if (!name) return [L.err("ping: usage error: Destination address required")];
      const n = flags.includes("c") ? Math.min(Number(args.find((a) => /^\d+$/.test(a))) || 3, 6) : 4;
      const r = resolve(s, h, name);
      if (!r) { probe(c, "dns", false); return [L.err(`ping: ${name}: Name or service not known`)]; }
      const who = owner(s, h, r.ip);
      const out: Out = [L.out(`PING ${r.name} (${r.ip}) 56(84) bytes of data.`)];
      if (!who) { probe(c, "router", false); return [...out, L.red(`From ${h.gw} icmp_seq=1 Destination Host Unreachable`), L.out(`--- ${r.name} ping statistics ---`), L.red(`${n} packets transmitted, 0 received, +${n} errors, 100% packet loss`)]; }
      const hopsN = hops(s, h, r.ip).length, base = who === "internet" ? 11.8 : who === h.name ? 0.03 : 0.3 * hopsN;
      for (let i = 1; i <= n; i++) out.push(L.out(`64 bytes from ${r.ip}: icmp_seq=${i} ttl=${64 - hopsN + 1} time=${ms(base, i)} ms`));
      probe(c, who, true);
      return [...out, L.out(`--- ${r.name} ping statistics ---`), L.ok(`${n} packets transmitted, ${n} received, 0% packet loss`), ...(flags.includes("c") ? [] : [L.dim("(real ping runs until Ctrl-C. Use -c 3 to stop after 3)")])];
    }
    case "traceroute": case "tracepath": case "mtr": {
      const r = args[0] ? resolve(s, h, args[0]) : null;
      if (!r) return [L.err(`traceroute: ${args[0] ?? "?"}: Name or service not known`)];
      const list = hops(s, h, r.ip);
      probe(c, owner(s, h, r.ip) ?? "router", true);
      return [L.out(`traceroute to ${r.name} (${r.ip}), 30 hops max, 60 byte packets`), ...list.map((x, i) => (x.name === "router" ? L.info : L.out)(` ${i + 1}  ${x.ip} (${x.name})  ${ms(0.2 + i * (r.ip.startsWith("10.") ? 0.2 : 3.6), i)} ms`))];
    }
    case "dig": case "nslookup": case "host": {
      const name = args.find((a) => !a.startsWith("+") && !a.startsWith("@"));
      if (!name) return [L.err(`usage: ${cmd} NAME`)];
      const r = resolve(s, h, name, false, cmd !== "dig");
      probe(c, "dns", !!r);
      const short = args.includes("+short");
      if (cmd === "dig") return short ? (r ? [L.out(r.ip)] : []) : [L.dim(`; <<>> DiG 9.18.24 <<>> ${name}`), (r ? L.out : L.red)(`;; ->>HEADER<<- opcode: QUERY, status: ${r ? "NOERROR" : "NXDOMAIN"}`), ...(r ? [L.dim(";; ANSWER SECTION:"), L.ok(`${r.name}.\t\t300\tIN\tA\t${r.ip}`)] : [L.dim(";; AUTHORITY SECTION:"), L.dim("internal.\t\t300\tIN\tSOA\tns1.internal. hostmaster.internal.")]), L.dim(";; SERVER: 10.0.0.2#53(10.0.0.2) (UDP)"), ...(!r && !name.includes(".") ? [L.dim("hint: dig doesn't use the `search internal` line. Try the full name: " + name + ".internal")] : [])];
      if (cmd === "host") return [r ? L.out(`${r.name} has address ${r.ip}`) : L.red(`Host ${name} not found: 3(NXDOMAIN)`)];
      return [L.out("Server:\t\t10.0.0.2"), L.out("Address:\t10.0.0.2#53"), L.out(""), ...(r ? [L.out(`Name:\t${r.name}`), L.ok(`Address: ${r.ip}`)] : [L.red(`** server can't find ${name}: NXDOMAIN`)])];
    }
    case "getent": {
      if (args[0] !== "hosts" || !args[1]) return [L.err("usage: getent hosts NAME")];
      const r = resolve(s, h, args[1]);
      return r ? [L.out(`${r.ip.padEnd(15)} ${args[1]}`), L.dim(`(answered by ${r.via === "hosts" ? "/etc/hosts" : "DNS 10.0.0.2"})`)] : [];
    }
    case "curl": return curl(c, rest, flags);
    case "nc": case "telnet": {
      const [name, p] = args;
      const port = Number(p);
      if (!name || !port) return [L.err(`usage: ${cmd === "nc" ? "nc -zv HOST PORT" : "telnet HOST PORT"}`)];
      const r = resolve(s, h, name);
      if (!r) return [L.red(`nc: getaddrinfo for host "${name}" port ${port}: Name or service not known`)];
      const t: Tcp = tcp(s, h, r.ip, port);
      probe(c, owner(s, h, r.ip) ?? "router", t === "ok");
      const svc = SVC[port] ?? "*";
      if (t === "ok") return [L.ok(`Connection to ${name} (${r.ip}) ${port} port [tcp/${svc}] succeeded!`)];
      return [L.red(`nc: connect to ${name} (${r.ip}) port ${port} (tcp) ${t === "timeout" ? "timed out: Operation now in progress" : t === "refused" ? "failed: Connection refused" : "failed: No route to host"}`), L.dim(t === "timeout" ? "(silence = a firewall DROPped the SYN somewhere)" : t === "refused" ? "(an instant 'refused' = the host answered, but nothing listens on that address:port)" : "")].filter((l) => l.s);
    }
    case "ss": case "netstat": {
      const out: Out = [L.out("Netid State  Recv-Q Send-Q  Local Address:Port   Peer Address:Port  Process")];
      for (const l of h.listen) out.push((l.addr.startsWith("127.") ? L.warn : L.out)(`tcp   LISTEN 0      511     ${(l.addr + ":" + l.port).padEnd(21)}0.0.0.0:*          ${c.root ? `users:(("${l.proc}",pid=${l.pid},fd=6))` : ""}`));
      if (!c.root && flags.includes("p")) out.push(L.dim("(process names hidden: run with sudo to see them)"));
      return out;
    }
    case "ssh": return ssh(c, rest);
    case "exit": case "logout": {
      if (s.at.length === 1) return [L.dim("(this is the bastion, your home base. Nothing to exit to.)")];
      const from = s.at.pop()!;
      probe({ ...c, h: s.hosts[from] }, here(s).name, true, "ssh");
      return [L.dim("logout"), L.dim(`Connection to ${from} closed.`)];
    }
    case "ssh-keygen": {
      if (h.name !== "bastion") return [L.warn("keep your keypair in one place: generate it on the bastion.")];
      if (s.key) return [L.warn(`${HOME}/.ssh/id_ed25519 already exists. Overwrite (y/n)? n`)];
      s.key = true;
      h.files[`${HOME}/.ssh/id_ed25519`] = "-----BEGIN OPENSSH PRIVATE KEY-----\n(never share this file)\n-----END OPENSSH PRIVATE KEY-----\n";
      h.files[`${HOME}/.ssh/id_ed25519.pub`] = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK7nimbusDEMOkey dev@bastion\n";
      return [L.out("Generating public/private ed25519 key pair."), L.dim("Enter passphrase (empty for no passphrase): (skipped in the lab)"), L.ok(`Your identification has been saved in ${HOME}/.ssh/id_ed25519`), L.ok(`Your public key has been saved in ${HOME}/.ssh/id_ed25519.pub`), L.dim("The key fingerprint is: SHA256:9fQx2rN1mBvL0nimbusK3y dev@bastion")];
    }
    case "ssh-copy-id": {
      const name = args[0]?.replace(/^\w+@/, "");
      if (!name) return [L.err("usage: ssh-copy-id HOST")];
      if (h.name !== "bastion" || !s.key) return [L.err("/usr/bin/ssh-copy-id: ERROR: No identities found"), L.dim(h.name !== "bastion" ? "hint: your key is on the bastion. `exit` first." : "hint: ssh-keygen -t ed25519")];
      const r = resolve(s, h, name), who = r && owner(s, h, r.ip);
      if (!who || !s.hosts[who]) return [L.err(`ssh: Could not resolve hostname ${name}`)];
      if (s.authorized.includes(who)) return [L.dim("/usr/bin/ssh-copy-id: WARNING: All keys were skipped because they already exist on the remote system.")];
      s.authorized.push(who);
      probe(c, who, true, "ssh");
      return [L.dim("/usr/bin/ssh-copy-id: INFO: 1 key(s) remain to be installed"), L.dim(`dev@${name}'s password: (one-time onboarding password, accepted)`), L.ok("Number of key(s) added: 1"), L.out(`Now try logging into the machine with: "ssh ${name}"`)];
    }
    case "scp": {
      const [src, dst] = args;
      const m = src?.match(/^(?:\w+@)?([\w.-]+):(.+)$/);
      if (!m || !dst) return [L.err("usage: scp HOST:/remote/path LOCAL_PATH")];
      const r = resolve(s, h, m[1]), who = r && owner(s, h, r.ip);
      if (!who || !s.hosts[who]) return [L.err(`ssh: Could not resolve hostname ${m[1]}`)];
      if (h.name !== "bastion" || !s.authorized.includes(who)) return [L.err(`dev@${m[1]}: Permission denied (publickey).`), L.dim("scp rides on ssh: same keys, same rules.")];
      const content = s.hosts[who].files[m[2]];
      if (content === undefined) return [L.err(`scp: ${m[2]}: No such file or directory`)];
      const fname = m[2].split("/").pop()!;
      let to = abs(dst);
      if (dst.endsWith("/") || dst === "." || dst === "~" || Object.keys(h.files).some((f) => f.startsWith(to + "/"))) to = `${to === "/" ? "" : to}/${fname}`;
      if (!writable(to)) return [L.err(`scp: ${to}: Permission denied`)];
      h.files[to] = content;
      probe({ ...c, h: s.hosts[who] }, h.name, true);
      return [L.out(`${fname.padEnd(30)}100%  ${content.length}B   ${(content.length / 1024).toFixed(1)}KB/s   00:00`)];
    }
    case "ufw": return ufw(c, rest);
    case "tcpdump": return tcpdump(c, rest);
    case "systemctl": case "service": {
      const [a, b] = cmd === "service" ? [args[1], args[0]] : args;
      const svc = (b ?? "").replace(/\.service$/, "");
      const l = h.listen.find((x) => x.proc === svc || (svc === "postgresql" && x.proc === "postgres") || (svc === "ssh" && x.proc === "sshd"));
      if (!l) return [L.err(`Unit ${svc || "?"}.service could not be found.`)];
      if (a === "status") return [L.ok(`● ${svc}.service - ${svc}`), L.ok("     Active: active (running) since Mon 2026-12-07 08:52:10 UTC"), L.out(`   Main PID: ${l.pid} (${l.proc})`), L.dim(`     Listen: ${l.addr}:${l.port}`)];
      if (!["restart", "reload", "start", "stop"].includes(a)) return [L.err("usage: systemctl status|restart SERVICE")];
      if (!c.root) return [L.err(`Failed to ${a} ${svc}.service: Interactive authentication required.`), L.dim(`hint: sudo systemctl ${a} ${svc}`)];
      if (a === "stop") return [L.warn(`not stopping ${svc} during an incident 🙂 use restart`)];
      if (svc === "api") {
        const m = (h.files["/etc/api/api.conf"] ?? "").match(/^listen\s*=\s*([\d.]+):(\d+)/m);
        if (!m) return [L.err("Job for api.service failed: bad `listen =` line in /etc/api/api.conf")];
        Object.assign(l, { addr: m[1], port: Number(m[2]), pid: l.pid + 1 });
        h.files["/var/log/api/api.log"] += `09:4${s.probes.length % 10}:00 INFO  listening on ${m[1]}:${m[2]}\n`;
        return [L.dim(`(api now listening on ${m[1]}:${m[2]})`)];
      }
      return [];
    }
    case "journalctl": return [L.dim(`-- Logs for ${args.join(" ")} --`), ...(h.files["/var/log/api/api.log"] && /api/.test(args.join(" ")) ? h.files["/var/log/api/api.log"].trim().split("\n").map(L.out) : [L.dim("-- No entries --")])];
    case "ls": {
      const dir = abs(args[0] ?? "~");
      const names = new Set<string>();
      for (const f of Object.keys(h.files)) if (f.startsWith(dir + "/")) { const rest = f.slice(dir.length + 1).split("/"); if (flags.includes("a") || !rest[0].startsWith(".")) names.add(rest[0] + (rest.length > 1 ? "/" : "")); }
      if (h.files[dir] !== undefined) return [L.out(args[0])];
      return names.size ? [L.out([...names].sort().join("  "))] : [L.err(`ls: cannot access '${args[0] ?? "~"}': No such file or directory`)];
    }
    case "cat": case "less": case "head": case "tail": {
      const files = rest.filter((a) => !a.startsWith("-") && !/^\d+$/.test(a));
      const n = Number(rest.find((a) => /^-?\d+$/.test(a))?.replace("-", "")) || 10;
      const text = files.length ? files.map((f) => readFile(c, abs(f))) : [c.stdin ?? ""];
      const bad = files.find((_, i) => text[i] === null);
      if (bad) return [L.err(`${cmd}: ${bad}: ${bad.includes(".ssh/id_") && !bad.endsWith(".pub") ? "Permission denied" : "No such file or directory"}`)];
      let rows = text.join("").replace(/\n$/, "").split("\n");
      if (cmd === "head") rows = rows.slice(0, n);
      if (cmd === "tail") rows = rows.slice(-n);
      return rows.map(L.out);
    }
    case "grep": {
      const [pat, f] = args;
      if (!pat) return [L.err("usage: grep PATTERN [FILE]")];
      const text = f ? readFile(c, abs(f)) : c.stdin ?? "";
      if (text === null) return [L.err(`grep: ${f}: No such file or directory`)];
      return text.split("\n").filter((r) => (flags.includes("i") ? r.toLowerCase().includes(pat.toLowerCase()) : r.includes(pat))).map(L.out);
    }
    case "echo": return [L.out(rest.join(" "))];
    case "tee": {
      const f = args[0];
      if (!f) return [L.err("usage: … | sudo tee -a FILE")];
      const p = abs(f);
      if (!c.root && !writable(p)) return [L.err(`tee: ${p}: Permission denied`), L.dim("hint: put sudo on tee, the command that actually writes: … | sudo tee -a " + f)];
      const add = (c.stdin ?? "").replace(/\n?$/, "\n");
      h.files[p] = flags.includes("a") ? (h.files[p] ?? "") + add : add;
      return add.trimEnd().split("\n").map(L.out);
    }
    case "sed": {
      const [expr, f] = args;
      const m = expr?.match(/^s(.)(.*?)\1(.*?)\1(g?)$/);
      if (!flags.includes("i") || !m || !f) return [L.err("usage: sudo sed -i 's/OLD/NEW/' FILE")];
      const p = abs(f);
      if (h.files[p] === undefined) return [L.err(`sed: can't read ${f}: No such file or directory`)];
      if (!c.root && !writable(p)) return [L.err(`sed: couldn't open temporary file ${p.replace(/[^/]+$/, "")}sedX4f2: Permission denied`), L.dim(`hint: sudo sed -i '${expr}' ${f}`)];
      const before = h.files[p];
      h.files[p] = m[4] ? before.split(m[2]).join(m[3]) : before.replace(m[2], () => m[3]);
      return before === h.files[p] ? [L.dim(`(no line in ${f} matched '${m[2]}')`)] : [];
    }
    case "clear": return [];
    default: return [L.err(`${cmd}: command not found`), L.dim("type `help` to see what this box has")];
  }
}

export function runNet(prev: NetState, line: string): RunResult<NetState> {
  const s = structuredClone(prev);
  s.probes = [];
  const raw = line.trim();
  if (!raw) return { state: s, out: [] };
  if (raw === "clear") return { state: s, out: [], clear: true };
  const toks = tokenize(raw);
  const segs: string[][] = [[]];
  let redirect: { op: string; file: string } | null = null;
  for (let i = 0; i < toks.length; i++) {
    if (toks[i] === "|") segs.push([]);
    else if (toks[i] === ">" || toks[i] === ">>") { redirect = { op: toks[i], file: toks[i + 1] ?? "" }; break; }
    else segs[segs.length - 1].push(toks[i]);
  }
  let out: Out = [];
  let stdin: string | undefined;
  for (const seg of segs) {
    if (!seg.length) return { state: s, out: [L.err("bash: syntax error near unexpected token `|'")] };
    out = exec({ s, h: here(s), root: false, stdin }, seg);
    if (out.some((l) => l.t === "err")) break;
    stdin = out.filter((l) => l.t !== "dim").map((l) => l.s).join("\n");
  }
  if (redirect && !out.some((l) => l.t === "err")) {
    const p = abs(redirect.file);
    if (!writable(p)) return { state: s, out: [L.err(`bash: ${p}: Permission denied`), L.dim(`sudo can't help a redirect: your shell opens the file, as you. Use:  … | sudo tee -a ${redirect.file}`)] };
    const h = here(s), text = (stdin ?? "") + "\n";
    h.files[p] = redirect.op === ">>" ? (h.files[p] ?? "") + text : text;
    out = [];
  }
  return { state: s, out };
}

const SUBNET_OF = (s: NetState, n: string) => (s.hosts[n] ? subnet(s.hosts[n].ip) : n);
export const netEngine: LabEngine<NetState> = {
  init: initNet,
  run: (prev, line) => {
    const res = runNet(prev, line);
    const fx: Fx[] = [];
    for (const p of res.state.probes) {
      const color = p.kind === "ssh" ? "#f59e0b" : p.ok ? "#22d3ee" : "#fb7185";
      if (p.from === p.to) { fx.push({ kind: "burst", at: `h:${p.to}`, color }); continue; }
      const direct = SUBNET_OF(res.state, p.from) === SUBNET_OF(res.state, p.to);
      if (direct) fx.push({ kind: "travel", from: `h:${p.from}`, to: `h:${p.to}`, color });
      else fx.push({ kind: "travel", from: `h:${p.from}`, to: "h:router", color }, { kind: "travel", from: "h:router", to: `h:${p.to}`, color });
      if (!p.ok) fx.push({ kind: "burst", at: `h:${p.to}`, color: "#fb7185" });
    }
    if (prev.web !== 200 && res.state.web === 200) fx.push({ kind: "burst", at: "h:web-01", color: "#4ade80" });
    return { ...res, fx };
  },
  prompt: (s) => `dev@${here(s).name}:~$`,
  scene: netScene,
  words: ["ip", "addr", "route", "neigh", "link", "hostname", "-I", "ping", "-c", "traceroute", "dig", "nslookup", "host", "getent", "hosts", "curl", "-I", "-v", "nc", "-zv", "ss", "-tulpn", "netstat", "ssh", "ssh-keygen", "-t", "ed25519", "ssh-copy-id", "scp", "exit", "sudo", "ufw", "status", "allow", "from", "to", "any", "port", "tcpdump", "-i", "eth0", "systemctl", "restart", "status", "sed", "-i", "tee", "-a", "cat", "grep", "echo", "/etc/hosts", "/etc/resolv.conf", "/etc/api/api.conf", "/var/log/nginx/error.log", "web-01", "api-01", "db-01", "api.internal", "web-01.internal", "http://localhost", "8080", "help", "clear"],
};
