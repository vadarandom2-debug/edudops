import { PALETTE, type SceneSpec, type SNode, type SEdge, type STag, type SPlane } from "./scene";

/** Packet Hunt: a tiny VPC. Four Linux hosts on two subnets, a router, a DNS server and the internet. */
export type Rule = { port: number; from?: string };
export type Listen = { addr: string; port: number; proc: string; pid: number };
export type Host = {
  name: string; ip: string; gw: string; mac: string;
  files: Record<string, string>;
  listen: Listen[];
  ufw: { on: boolean; rules: Rule[] };
};
export type Probe = { from: string; to: string; ok: boolean; kind?: "ssh" | "pkt" };
export type NetState = {
  hosts: Record<string, Host>;
  /** ssh hop stack: the last entry is the machine you're typing on */
  at: string[];
  dns: Record<string, string>;
  /** an ed25519 keypair exists on the bastion */
  key?: boolean;
  /** hosts whose authorized_keys hold your public key */
  authorized: string[];
  known: string[];
  probes: Probe[];
  /** the last HTTP status web-01 served, for the scene */
  web?: number;
};

export const HOME = "/home/dev";
export const here = (s: NetState) => s.hosts[s.at[s.at.length - 1]];

const etcHosts = (name: string) => `127.0.0.1   localhost\n127.0.1.1   ${name}\n`;
const base = (name: string): Record<string, string> => ({
  "/etc/hostname": name + "\n",
  "/etc/hosts": etcHosts(name),
  "/etc/resolv.conf": "# managed by systemd-resolved\nnameserver 10.0.0.2\nsearch internal\n",
});
const host = (name: string, ip: string, files: Record<string, string>, listen: Listen[], rules: Rule[]): Host => ({
  name, ip, gw: ip.replace(/\.\d+$/, ".1"), mac: "02:42:" + ip.split(".").map((n) => Number(n).toString(16).padStart(2, "0")).join(":"),
  files: { ...base(name), ...files }, listen: [{ addr: "0.0.0.0", port: 22, proc: "sshd", pid: 611 }, ...listen], ufw: { on: true, rules: [{ port: 22 }, ...rules] },
});

export function initNet(): NetState {
  return {
    at: ["bastion"],
    authorized: [], known: [], probes: [],
    dns: {
      "bastion.internal": "10.0.1.5", "web-01.internal": "10.0.1.10", "api-01.internal": "10.0.2.20", "db-01.internal": "10.0.2.30",
      "db.internal": "10.0.2.30", "web.internal": "10.0.1.10",
      "example.com": "93.184.215.14", "github.com": "140.82.121.3", "deb.debian.org": "151.101.2.132",
    },
    hosts: {
      bastion: host("bastion", "10.0.1.5", {
        [`${HOME}/README.txt`]: "bastion: the only box with a public SSH port.\nHop from here to everything else.\n",
        [`${HOME}/ticket-4711.txt`]: "P1 · nimbus.app returns 502 since the 'internal DNS cleanup' at 08:55.\nPath: web-01 (nginx) → api.internal:8080 (api-01) → db.internal:5432 (db-01)\n",
      }, [], []),
      "web-01": host("web-01", "10.0.1.10", {
        "/etc/nginx/sites-enabled/nimbus": "server {\n  listen 80;\n  server_name nimbus.app;\n  location / {\n    proxy_pass http://api.internal:8080;\n  }\n}\n",
        "/var/www/html/index.html": "<h1>Nimbus Notes</h1>\n",
      }, [{ addr: "0.0.0.0", port: 80, proc: "nginx", pid: 902 }], [{ port: 80 }]),
      "api-01": host("api-01", "10.0.2.20", {
        "/etc/api/api.conf": "# Nimbus API\nlisten = 127.0.0.1:8080\ndatabase = db.internal:5432\nworkers = 4\n",
        "/var/log/api/api.log": "08:52:10 INFO  api v2.4.1 starting\n08:52:10 INFO  connected to db.internal:5432\n08:52:11 INFO  listening on 127.0.0.1:8080\n08:55:03 WARN  config reloaded by deploy bot (listen changed)\n",
      }, [{ addr: "127.0.0.1", port: 8080, proc: "api", pid: 1337 }], []),
      "db-01": host("db-01", "10.0.2.30", {
        "/etc/postgresql/16/main/postgresql.conf": "listen_addresses = '*'\nport = 5432\n",
      }, [{ addr: "0.0.0.0", port: 5432, proc: "postgres", pid: 840 }], [{ port: 5432, from: "10.0.2.0/24" }]),
    },
  };
}

const isIp = (x: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(x);
const toNum = (ip: string) => ip.split(".").reduce((a, b) => a * 256 + Number(b), 0);
export function inCidr(ip: string, cidr?: string) {
  if (!cidr || cidr === "any") return true;
  const [net, bits = "32"] = cidr.split("/");
  const mask = 2 ** (32 - Number(bits));
  return Math.floor(toNum(ip) / mask) === Math.floor(toNum(net) / mask);
}
export const subnet = (ip: string) => ip.split(".").slice(0, 3).join(".");

export type Resolved = { ip: string; name: string; via: "literal" | "hosts" | "dns" };
/** getaddrinfo order: literal IP, /etc/hosts, then DNS with the `search internal` suffix */
export function resolve(s: NetState, from: Host, name: string, useHosts = true, search = true): Resolved | null {
  if (isIp(name)) return { ip: name, name, via: "literal" };
  if (name === "localhost") return { ip: "127.0.0.1", name, via: "hosts" };
  if (useHosts) for (const row of (from.files["/etc/hosts"] ?? "").split("\n")) {
    const [ip, ...names] = row.split("#")[0].trim().split(/\s+/);
    if (ip && names.includes(name)) return { ip: ip === "127.0.1.1" ? from.ip : ip, name, via: "hosts" };
  }
  const fq = name.replace(/\.$/, "");
  if (s.dns[fq]) return { ip: s.dns[fq], name: fq, via: "dns" };
  if (search && !fq.includes(".") && s.dns[fq + ".internal"]) return { ip: s.dns[fq + ".internal"], name: fq + ".internal", via: "dns" };
  return null;
}

/** which node in the world owns an IP: a host name, or router / dns / internet */
export function owner(s: NetState, from: Host, ip: string): string | null {
  if (ip.startsWith("127.") || ip === from.ip) return from.name;
  const h = Object.values(s.hosts).find((x) => x.ip === ip);
  if (h) return h.name;
  if (ip === "10.0.0.2") return "dns";
  if (/^10\.0\.\d\.1$/.test(ip)) return "router";
  if (ip.startsWith("10.")) return null;
  return "internet";
}

export const allowed = (h: Host, port: number, fromIp: string) => !h.ufw.on || h.ufw.rules.some((r) => r.port === port && inCidr(fromIp, r.from));

export type Tcp = "ok" | "refused" | "timeout" | "unreachable";
export function tcp(s: NetState, from: Host, ip: string, port: number): Tcp {
  const o = owner(s, from, ip);
  if (!o) return "unreachable";
  if (o === "internet") return port === 80 || port === 443 ? "ok" : "timeout";
  if (o === "dns") return port === 53 ? "ok" : "refused";
  if (o === "router") return "refused";
  const t = s.hosts[o];
  const local = t.name === from.name;
  if (!local && !allowed(t, port, from.ip)) return "timeout";
  return t.listen.some((l) => l.port === port && (l.addr === "0.0.0.0" || l.addr === t.ip || (local && l.addr.startsWith("127.")))) ? "ok" : "refused";
}

export function hops(s: NetState, from: Host, ip: string): { ip: string; name: string }[] {
  const o = owner(s, from, ip) ?? ip;
  if (o === from.name) return [{ ip, name: o }];
  if (o === "internet") return [{ ip: from.gw, name: "router" }, { ip: "100.64.0.1", name: "nat-gw" }, { ip: "72.14.215.85", name: "isp-core" }, { ip, name: ip }];
  if (subnet(ip) === subnet(from.ip)) return [{ ip, name: o }];
  return [{ ip: from.gw, name: "router" }, { ip, name: o }];
}

/** what nginx on web-01 gets when it proxies to api.internal:8080 */
export function upstream(s: NetState): { code: number; why: string; tcp?: Tcp } {
  const web = s.hosts["web-01"];
  const r = resolve(s, web, "api.internal");
  if (!r) return { code: 502, why: 'api.internal could not be resolved (3: Host not found), upstream: "http://api.internal:8080/"' };
  const t = tcp(s, web, r.ip, 8080);
  if (t === "timeout") return { code: 504, why: "upstream timed out (110: Connection timed out) while connecting to upstream, upstream: \"http://10.0.2.20:8080/\"", tcp: t };
  if (t !== "ok") return { code: 502, why: "connect() failed (111: Connection refused) while connecting to upstream, upstream: \"http://10.0.2.20:8080/\"", tcp: t };
  return { code: 200, why: "", tcp: t };
}

// ── scene: two subnets as glowing floors, hosts as servers, the router in the middle ──
const POS: Record<string, [number, number, number]> = {
  bastion: [-4.6, 0.7, 3.4], "web-01": [2.6, 0.7, 3.4], "api-01": [-3.2, 0.7, -5.6], "db-01": [3.2, 0.7, -5.6],
  router: [0.6, 0.8, -0.9], dns: [-6.6, 0.8, -0.9], internet: [6.8, 3.4, -1.2],
};

export function netScene(s: NetState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [];
  const cur = here(s).name;
  const up = upstream(s);
  const planes: SPlane[] = [
    { key: "p:pub", center: [-1, -0.3, 3.4], size: [10.4, 3.8], color: PALETTE.cyan, label: "public subnet · 10.0.1.0/24" },
    { key: "p:priv", center: [0, -0.3, -5.6], size: [10.4, 3.8], color: PALETTE.violet, label: "private subnet · 10.0.2.0/24" },
  ];
  nodes.push({ key: "h:router", pos: POS.router, shape: "orb", size: 1.3, color: PALETTE.gold, label: "router", sub: "gateway 10.0.x.1", lo: [0, -0.8, 0] });
  nodes.push({ key: "h:dns", pos: POS.dns, shape: "orb", size: 1.05, color: PALETTE.cyan, label: "DNS", sub: "10.0.0.2", lo: [0, -0.7, 0] });
  nodes.push({ key: "h:internet", pos: POS.internet, shape: "orb", size: 2, color: PALETTE.white, label: "🌍 internet", lo: [0, -1.2, 0] });
  edges.push({ key: "e:dns", a: "h:dns", b: "h:router", color: PALETTE.cyan, opacity: 0.6, thick: 1.4 });
  edges.push({ key: "e:inet", a: "h:router", b: "h:internet", color: PALETTE.white, opacity: 0.45, thick: 1.4 });

  for (const h of Object.values(s.hosts)) {
    const [x, y, z] = POS[h.name];
    const sick = (h.name === "web-01" && up.code !== 200) || (h.name === "api-01" && !!up.tcp && up.tcp !== "ok");
    const healthy = (h.name === "web-01" || h.name === "api-01") && up.code === 200;
    nodes.push({
      key: `h:${h.name}`, pos: [x, y, z], shape: "cube", size: 1.25, color: healthy ? PALETTE.green : sick ? PALETTE.red : h.name === "bastion" ? PALETTE.amber : PALETTE.violet,
      ring: h.name === cur ? PALETTE.amber : undefined, pulse: sick, label: h.name, sub: h.ip, lo: [0, -0.95, 0.7], big: true,
    });
    edges.push({ key: `e:${h.name}`, a: `h:${h.name}`, b: "h:router", color: PALETTE.dim, opacity: 0.8, thick: 1.4 });
    // listening ports float around the server: green = reachable, amber = localhost only, red = firewalled
    h.listen.filter((l) => l.port !== 22).forEach((l, i, all) => {
      const exposed = l.addr !== "127.0.0.1";
      const open = allowed(h, l.port, h.name === "api-01" ? s.hosts["web-01"].ip : "10.0.1.5");
      const k = `port:${h.name}:${l.port}`;
      nodes.push({ key: k, pos: [x + (i - (all.length - 1) / 2) * 1.1, 2.2, z], shape: "slab", size: 0.42, color: !exposed ? PALETTE.amber : open ? PALETTE.green : PALETTE.red, label: `:${l.port}`, sub: !exposed ? "127.0.0.1" : open ? l.proc : "ufw ✗", lo: [0, 0.4, 0] });
      edges.push({ key: `e:${k}`, a: `h:${h.name}`, b: k, color: PALETTE.dim, opacity: 0.4, thick: 1 });
    });
    // the firewall only matters on the box the incident is about; elsewhere it's noise
    const st = h.name === "api-01" ? [h.ufw.on ? `🛡 ufw: ${h.ufw.rules.map((r) => r.port + (r.from ? " ← " + r.from : "")).join(" · ")}` : "🛡 ufw off"] : [];
    if (s.authorized.includes(h.name)) st.push("🔑 your key");
    if (h.name === cur) st.unshift("📍 you are here");
    st.forEach((text, i) => tags.push({ key: `t:${h.name}:${i}`, at: `h:${h.name}`, text, color: i === 0 && h.name === cur ? PALETTE.amber : text.startsWith("🔑") ? PALETTE.gold : allowed(h, 8080, s.hosts["web-01"].ip) ? PALETTE.green : PALETTE.red, stack: i }));
  }
  // the request path the ticket is about
  edges.push({ key: "e:upstream", a: "h:web-01", b: "h:api-01", color: up.code === 200 ? PALETTE.green : PALETTE.red, opacity: 0.7, thick: 2 });
  edges.push({ key: "e:db", a: "h:api-01", b: "h:db-01", color: PALETTE.green, opacity: 0.5, thick: 1.4 });
  tags.push({ key: "t:http", at: "h:internet", text: up.code === 200 ? "nimbus.app · 200 OK ✓" : `nimbus.app · ${up.code} ✗`, color: up.code === 200 ? PALETTE.green : PALETTE.red });
  // your ssh hops glow amber
  for (let i = 1; i < s.at.length; i++) edges.push({ key: `e:ssh${i}`, a: `h:${s.at[i - 1]}`, b: `h:${s.at[i]}`, color: PALETTE.amber, opacity: 1, thick: 2.4 });
  return { nodes, edges, tags, planes, focus: [-0.2, 0.4, -0.9], dist: 29 };
}
