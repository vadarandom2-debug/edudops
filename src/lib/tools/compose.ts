// docker run → docker-compose.yml: one service per `docker run` command.

import { toYaml } from "./yaml";
import { str, type Finding, type Tool } from "./types";

type O = Record<string, unknown>;

export const RUN_SAMPLE = `docker network create rocket

docker run -d --name orders-db --network rocket \\
  -e POSTGRES_USER=orders -e POSTGRES_PASSWORD=change-me \\
  -v pgdata:/var/lib/postgresql/data \\
  --restart unless-stopped postgres:17

docker run -d --name orders -p 8080:8080 --network rocket \\
  -e DB_HOST=orders-db -e LOG_LEVEL=info \\
  --memory 512m --cpus 0.5 \\
  --health-cmd "wget -qO- http://localhost:8080/healthz || exit 1" --health-interval 30s \\
  rocketpizza/orders:2.7.4 node server.js --port 8080`;

/** split a shell command into words, honouring quotes and backslash-newlines */
export function shellWords(s: string): string[] {
  const out: string[] = [];
  let cur = "", q: string | null = null, has = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; else if (c === "\\" && q === '"' && /["\\$`]/.test(s[i + 1] ?? "")) cur += s[++i]; else cur += c; continue; }
    if (c === "'" || c === '"') { q = c; has = true; continue; }
    if (c === "\\") { if (s[i + 1] === "\n") { i++; continue; } cur += s[++i] ?? ""; has = true; continue; }
    if (/\s/.test(c)) { if (cur || has) out.push(cur); cur = ""; has = false; continue; }
    cur += c; has = true;
  }
  if (q) throw new Error("A quote is never closed.");
  if (cur || has) out.push(cur);
  return out;
}

// flags that take a value (long form → compose key handling below)
const VALUE = new Set(["--name", "-p", "--publish", "-e", "--env", "--env-file", "-v", "--volume", "--mount", "--network", "--net", "--restart", "-w", "--workdir", "-u", "--user", "--entrypoint", "-h", "--hostname", "-l", "--label", "-m", "--memory", "--cpus", "--health-cmd", "--health-interval", "--health-timeout", "--health-retries", "--health-start-period", "--add-host", "--cap-add", "--cap-drop", "--tmpfs", "--device", "--dns", "--log-driver", "--log-opt", "--platform", "--gpus", "--pull", "--expose", "--shm-size", "--ulimit", "--stop-signal", "--stop-timeout", "--sysctl", "--security-opt", "--pid", "--ipc", "--network-alias", "--cpu-shares", "--memory-reservation"]);

export function runToCompose(text: string) {
  const notes: Finding[] = [];
  const services: Record<string, O> = {};
  const volumes = new Set<string>(), networks = new Set<string>();
  const cmds = text.replace(/\\\r?\n/g, " ").split(/\n|&&|;/).map((l) => l.trim()).filter((l) => /^(sudo\s+)?docker\s+(container\s+)?run\b/.test(l));
  if (!cmds.length) throw new Error("No docker run command found.");
  for (const line of cmds) {
    const w = shellWords(line).slice(0).filter((x, i) => !(i === 0 && x === "sudo"));
    let i = w.indexOf("run") + 1;
    const svc: O = {};
    const env: string[] = [], ports: string[] = [], vols: string[] = [], labels: string[] = [], caps: string[] = [], capDrop: string[] = [], hosts: string[] = [], dns: string[] = [], tmpfs: string[] = [], devices: string[] = [], expose: string[] = [], envFiles: string[] = [];
    const nets: string[] = [];
    const health: O = {}, logging: O = {}, logOpts: O = {};
    let name = "", tty = false, stdin = false;
    while (i < w.length && w[i].startsWith("-")) {
      let flag = w[i], val: string | undefined;
      if (flag.includes("=") && flag.startsWith("--")) { [flag, val] = [flag.slice(0, flag.indexOf("=")), flag.slice(flag.indexOf("=") + 1)]; }
      else if (/^-[a-zA-Z]{2,}$/.test(flag)) { // -dit, -it
        for (const ch of flag.slice(1)) { if (ch === "t") tty = true; else if (ch === "i") stdin = true; else if (ch !== "d") notes.push({ sev: "info", title: `Flag -${ch} skipped`, why: "Combined short flag not mapped." }); }
        i++; continue;
      }
      if (VALUE.has(flag) && val === undefined) val = w[++i];
      i++;
      const v = val ?? "";
      switch (flag) {
        case "-d": case "--detach": break;
        case "--rm": notes.push({ sev: "info", title: "--rm has no Compose equivalent", why: "docker compose down removes the containers anyway." }); break;
        case "-t": case "--tty": tty = true; break;
        case "-i": case "--interactive": stdin = true; break;
        case "--name": name = v; svc.container_name = v; break;
        case "-p": case "--publish": ports.push(v); break;
        case "--expose": expose.push(v); break;
        case "-e": case "--env": env.push(v); break;
        case "--env-file": envFiles.push(v); break;
        case "-v": case "--volume": {
          vols.push(v.replace(/^(\$\(pwd\)|\$\{?PWD\}?|`pwd`)/, "."));
          const src = v.split(":")[0];
          if (src && !/^[/.~$]/.test(src) && v.includes(":")) volumes.add(src);
          break;
        }
        case "--mount": vols.push(v); notes.push({ sev: "info", title: "--mount copied as written", why: "Compose accepts the long syntax as a mapping (type, source, target). Check it." }); break;
        case "--network": case "--net": if (v === "host") svc.network_mode = "host"; else if (v !== "bridge") { nets.push(v); networks.add(v); } break;
        case "--network-alias": notes.push({ sev: "info", title: "Network alias", why: "In Compose, every service is already reachable by its service name." }); break;
        case "--restart": svc.restart = v; break;
        case "-w": case "--workdir": svc.working_dir = v; break;
        case "-u": case "--user": svc.user = v; break;
        case "--entrypoint": svc.entrypoint = v; break;
        case "-h": case "--hostname": svc.hostname = v; break;
        case "-l": case "--label": labels.push(v); break;
        case "-m": case "--memory": svc.mem_limit = v; break;
        case "--memory-reservation": svc.mem_reservation = v; break;
        case "--cpus": svc.cpus = Number(v); break;
        case "--cpu-shares": svc.cpu_shares = Number(v); break;
        case "--shm-size": svc.shm_size = v; break;
        case "--health-cmd": health.test = ["CMD-SHELL", v]; break;
        case "--health-interval": health.interval = v; break;
        case "--health-timeout": health.timeout = v; break;
        case "--health-retries": health.retries = Number(v); break;
        case "--health-start-period": health.start_period = v; break;
        case "--add-host": hosts.push(v); break;
        case "--cap-add": caps.push(v); break;
        case "--cap-drop": capDrop.push(v); break;
        case "--tmpfs": tmpfs.push(v); break;
        case "--device": devices.push(v); break;
        case "--dns": dns.push(v); break;
        case "--log-driver": logging.driver = v; break;
        case "--log-opt": { const [k, x] = v.split("="); logOpts[k] = x; break; }
        case "--platform": svc.platform = v; break;
        case "--pull": svc.pull_policy = v; break;
        case "--privileged": svc.privileged = true; notes.push({ sev: "warn", title: `${name || "container"} runs privileged`, why: "It gets root-level access to the host. Keep it only if you really need it." }); break;
        case "--read-only": svc.read_only = true; break;
        case "--init": svc.init = true; break;
        case "--stop-signal": svc.stop_signal = v; break;
        case "--stop-timeout": svc.stop_grace_period = `${v}s`; break;
        case "--pid": svc.pid = v; break;
        case "--ipc": svc.ipc = v; break;
        case "--ulimit": { const [k, x] = v.split("="); svc.ulimits = { ...(svc.ulimits as O), [k]: x.includes(":") ? { soft: Number(x.split(":")[0]), hard: Number(x.split(":")[1]) } : Number(x) }; break; }
        case "--sysctl": { const [k, x] = v.split("="); svc.sysctls = { ...(svc.sysctls as O), [k]: x }; break; }
        case "--security-opt": svc.security_opt = [...((svc.security_opt as string[]) ?? []), v]; break;
        case "--gpus": svc.deploy = { resources: { reservations: { devices: [{ driver: "nvidia", count: v === "all" ? "all" : Number(v.replace(/\D/g, "")) || 1, capabilities: ["gpu"] }] } } }; break;
        default: notes.push({ sev: "warn", title: `Flag ${flag} not converted`, why: "Add the matching Compose key by hand (see the Compose file reference)." });
      }
    }
    const image = w[i++];
    if (!image) throw new Error(`No image in: ${line.slice(0, 60)}…`);
    const args = w.slice(i);
    const key = (name || image.split("/").pop()!.split(":")[0]).replace(/[^\w.-]/g, "-").toLowerCase();
    const out: O = { image };
    Object.assign(out, svc);
    if (args.length) out.command = args;
    if (ports.length) out.ports = ports;
    if (expose.length) out.expose = expose;
    if (envFiles.length) out.env_file = envFiles;
    if (env.length) {
      out.environment = Object.fromEntries(env.map((e) => (e.includes("=") ? [e.slice(0, e.indexOf("=")), e.slice(e.indexOf("=") + 1)] : [e, `\${${e}}`])));
      const secret = env.find((e) => /pass|secret|token|key/i.test(e.split("=")[0]) && e.includes("="));
      if (secret) notes.push({ sev: "warn", at: `service ${key}`, title: `${secret.split("=")[0]} is written in the file`, why: "Compose files usually end up in git. Put secrets in a .env file next to it (and in .gitignore) and reference them.", fix: `environment:\n  ${secret.split("=")[0]}: \${${secret.split("=")[0]}}\n# .env\n${secret.split("=")[0]}=change-me`, lesson: "docker-volumes-networks-compose" });
    }
    if (vols.length) out.volumes = vols;
    if (nets.length) out.networks = nets;
    if (Object.keys(health).length) out.healthcheck = health;
    if (labels.length) out.labels = labels;
    if (caps.length) out.cap_add = caps;
    if (capDrop.length) out.cap_drop = capDrop;
    if (hosts.length) out.extra_hosts = hosts;
    if (dns.length) out.dns = dns;
    if (tmpfs.length) out.tmpfs = tmpfs;
    if (devices.length) out.devices = devices;
    if (Object.keys(logging).length || Object.keys(logOpts).length) out.logging = { ...logging, ...(Object.keys(logOpts).length ? { options: logOpts } : {}) };
    if (tty) out.tty = true;
    if (stdin) out.stdin_open = true;
    services[key] = out;
  }
  // services that talk to another service by its name start after it
  const names = Object.keys(services);
  for (const [k, s] of Object.entries(services)) {
    // only settings that point at a host count: DB_HOST=orders-db, REDIS_URL=redis://cache:6379
    const hosts = Object.entries((s.environment as O) ?? {}).filter(([ek, ev]) => /HOST|URL|URI|ADDR|SERVER|ENDPOINT|DSN|BROKER/i.test(ek) || /:\/\/|@[\w.-]+:\d+/.test(String(ev))).map(([, ev]) => String(ev)).join(" ");
    const deps = names.filter((n) => n !== k && new RegExp(`(^|[\\s/@])${n.replace(/[.-]/g, "\\$&")}(:\\d+|[\\s/]|$)`).test(hosts));
    if (deps.length) {
      s.depends_on = Object.fromEntries(deps.map((d) => [d, { condition: services[d].healthcheck ? "service_healthy" : "service_started" }]));
      notes.push({ sev: "ok", at: `service ${k}`, title: `Starts after ${deps.join(", ")}`, why: "It refers to them by name in its environment, so a depends_on was added." });
    }
  }
  const doc: O = { services };
  if (volumes.size) doc.volumes = Object.fromEntries([...volumes].map((v) => [v, {}]));
  if (networks.size) doc.networks = Object.fromEntries([...networks].map((n) => [n, {}]));
  if (networks.size) notes.push({ sev: "ok", title: "docker network create is no longer needed", why: "Compose creates the networks listed at the bottom. Without any, all services share one default network and reach each other by service name.", lesson: "docker-volumes-networks-compose" });
  return { yaml: toYaml(doc), notes, count: names.length };
}

export const RUN_TO_COMPOSE: Tool = {
  id: "docker-run-to-compose", name: "docker run → Compose", cat: "devops", keywords: "composerize convert docker-compose yml container",
  blurb: "Paste one or more long docker run commands and get a tidy docker-compose.yml, with networks, volumes and start order worked out.",
  fields: [{ id: "in", kind: "text", label: "docker run commands", init: RUN_SAMPLE, rows: 14, mono: true }],
  run(v) {
    try {
      const { yaml, notes, count } = runToCompose(str(v, "in"));
      return { text: yaml, ext: "yml", stats: [["Services", String(count)], ["Save as", "docker-compose.yml"], ["Start with", "docker compose up -d"]], findings: notes.length ? notes : undefined };
    } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  },
};
