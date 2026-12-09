import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import type { Fx } from "./scene";
import { build } from "./docker-build";
import { dockerScene } from "./docker-scene";
import {
  ACR, HEAVY, HUB, appLogs, dbFor, findCtr, findImage, fmtSize, hex, initDocker, ordersIn, running, splitRef,
  type Container, type DockerState,
} from "./docker";

type Out = Line[];
const ago = (s: DockerState, t: number) => { const m = Math.max(1, s.clock - t); return `${m} minute${m === 1 ? "" : "s"}`; };
const pad = (v: string, n: number) => (v.length >= n ? v.slice(0, n - 1) + "… " : v.padEnd(n));
const portStr = (c: Container) => c.ports.map(([h, p]) => `0.0.0.0:${h}->${p}/tcp`).join(", ");

function pull(s: DockerState, r: string, out: Out): boolean {
  const [repo, tag] = splitRef(r);
  const key = `${repo}:${tag}`;
  if (findImage(s, key)) return true;
  if (repo.startsWith(ACR + "/")) {
    if (!s.pushed.includes(key)) { out.push(L.err(`Error response from daemon: manifest for ${key} not found: manifest unknown`)); return false; }
    const local = s.images.find((i) => `${i.repo}:${i.tag}` === key);
    if (local) return true;
  }
  const hub = HUB[key];
  if (!hub) {
    out.push(L.err(`Unable to find image '${key}' locally`), L.err(`docker: Error response from daemon: pull access denied for ${repo}, repository does not exist or may require 'docker login'.`));
    return false;
  }
  out.push(L.dim(`Unable to find image '${key}' locally`), L.dim(`${tag}: Pulling from library/${repo}`));
  hub.layers.forEach((l, i) => out.push(L.dim(`${hex(key + i, 12)}: Pull complete   (${fmtSize(l.size)})`)));
  out.push(L.dim(`Digest: sha256:${hex(key, 40)}`), L.dim(`Status: Downloaded newer image for ${key}`));
  s.images.push({ repo, tag, id: hex("img" + key, 12), size: hub.size, layers: hub.layers, created: s.clock - 30, user: hub.user });
  s.ev.push({ kind: "pull", a: key });
  return true;
}

function run(s: DockerState, args: string[]): Out {
  const o = { d: false, name: "", ports: [] as [number, number][], env: {} as Record<string, string>, mounts: [] as string[], net: "bridge", rm: false };
  let i = 0;
  for (; i < args.length; i++) {
    const a = args[i];
    if (a === "-d" || a === "--detach") o.d = true;
    else if (a === "-it" || a === "-i" || a === "-t" || a === "-dit") o.d ||= a === "-dit";
    else if (a === "--rm") o.rm = true;
    else if (a === "--name") o.name = args[++i] ?? "";
    else if (a === "-p" || a === "--publish") {
      const m = (args[++i] ?? "").match(/^(\d+):(\d+)$/);
      if (!m) return [L.err(`docker: invalid publish spec. Use HOST:CONTAINER, e.g. -p 8080:80`)];
      o.ports.push([Number(m[1]), Number(m[2])]);
    } else if (a === "-e" || a === "--env") { const [k, ...v] = (args[++i] ?? "").split("="); o.env[k] = v.join("="); }
    else if (a === "-v" || a === "--volume") o.mounts.push(args[++i] ?? "");
    else if (a === "--network" || a === "--net") o.net = args[++i] ?? "";
    else if (a.startsWith("-")) return [L.err(`unknown flag: ${a}`), L.dim("this lab knows: -d --name -p -e -v --network --rm")];
    else break;
  }
  const image = args[i];
  if (!image) return [L.err('"docker run" requires at least 1 argument: an image.'), L.dim("e.g.  docker run -d --name web -p 8080:80 nginx:1.27")];
  const out: Out = [];
  const [repo, tag] = splitRef(image);
  const key = `${repo}:${tag}`;
  if (o.name && findCtr(s, o.name) && s.containers.some((c) => c.name === o.name)) {
    const c = s.containers.find((x) => x.name === o.name)!;
    return [L.err(`docker: Error response from daemon: Conflict. The container name "/${o.name}" is already in use by container "${c.id}". You have to remove (or rename) that container to be able to reuse that name.`), L.dim(`hint: docker rm -f ${o.name}`)];
  }
  if (!s.networks.includes(o.net)) return [L.err(`docker: Error response from daemon: network ${o.net} not found.`), L.dim(`hint: docker network create ${o.net}`)];
  for (const [h] of o.ports) {
    const busy = running(s).find((c) => c.ports.some(([x]) => x === h));
    if (busy) return [L.err(`docker: Error response from daemon: driver failed programming external connectivity: Bind for 0.0.0.0:${h} failed: port is already allocated.`), L.dim(`hint: "${busy.name}" already uses port ${h}. Stop it, or pick another host port.`)];
  }
  if (!pull(s, image, out)) return out;
  const img = findImage(s, key)!;
  const name = o.name || ["brave", "jolly", "sleepy", "eager"][s.containers.length % 4] + "_" + ["turing", "hopper", "lovelace", "torvalds"][s.clock % 4];
  const id = hex(name + s.clock + key, 64);
  for (const m of o.mounts) { const v = m.split(":")[0]; if (v && !v.startsWith("/") && !v.startsWith(".") && !s.volumes[v]) s.volumes[v] = { orders: 0 }; }
  const c: Container = { id, name, image: key, status: "running", ports: o.ports, env: o.env, mounts: o.mounts, nets: [o.net], started: s.clock, logs: [], user: img.user ?? "root" };
  s.ev.push({ kind: "run", a: key, b: name });
  if (repo === "hello-world") {
    c.status = "exited"; c.exit = 0;
    c.logs = ["Hello from Docker!", "This message shows that your installation appears to be working correctly.", "To generate this message, Docker: pulled an image → created a container → ran it → streamed its output to you."];
    if (!o.rm) s.containers.push(c);
    return [...out, ...c.logs.map(L.out)];
  }
  if (repo === "postgres" && !o.env.POSTGRES_PASSWORD) {
    c.status = "exited"; c.exit = 1;
    c.logs = ["Error: Database is uninitialized and superuser password is not specified.", "       You must specify POSTGRES_PASSWORD to a non-empty value for the", "       superuser. For example, \"-e POSTGRES_PASSWORD=password\" on \"docker run\"."];
    s.containers.push(c);
    s.ev.push({ kind: "fail", a: name });
    return [...out, ...(o.d ? [L.out(id)] : c.logs.map(L.red))];
  }
  if (!o.rm || o.d) s.containers.push(c);
  if (o.d) return [...out, L.out(id)];
  return [...out, ...appLogs(s, c).map(L.out), L.dim("(attached: a real terminal would stay stuck on these logs until Ctrl+C. The lab detached it for you. Add -d next time.)")];
}

function ps(s: DockerState, all: boolean): Out {
  const list = s.containers.filter((c) => all || c.status === "running");
  const rows = [L.info(pad("CONTAINER ID", 15) + pad("IMAGE", 32) + pad("STATUS", 26) + pad("PORTS", 24) + "NAMES")];
  for (const c of list) rows.push((c.status === "running" ? L.out : L.dim)(pad(c.id.slice(0, 12), 15) + pad(c.image, 32) + pad(c.status === "running" ? `Up ${ago(s, c.started)}` : `Exited (${c.exit ?? 0}) ${ago(s, c.started)} ago`, 26) + pad(portStr(c), 24) + c.name));
  if (!list.length) rows.push(L.dim(all ? "(no containers yet)" : "(nothing running · `docker ps -a` shows stopped ones too)"));
  return rows;
}

function images(s: DockerState): Out {
  const rows = [L.info(pad("REPOSITORY", 34) + pad("TAG", 10) + pad("IMAGE ID", 15) + pad("CREATED", 18) + "SIZE")];
  for (const i of s.images) rows.push(L.out(pad(i.repo, 34) + pad(i.tag, 10) + pad(i.id, 15) + pad(`${ago(s, i.created)} ago`, 18) + fmtSize(i.size)));
  if (!s.images.length) rows.push(L.dim("(no images yet: `docker pull` or `docker build` makes some)"));
  return rows;
}

function exec(s: DockerState, args: string[]): Out {
  const rest = args.filter((a) => !/^-(it|i|t)$/.test(a));
  const c = findCtr(s, rest[0] ?? "");
  if (!c) return [L.err(`Error response from daemon: No such container: ${rest[0] ?? ""}`)];
  if (c.status !== "running") return [L.err(`Error response from daemon: container ${c.id.slice(0, 12)} is not running`), L.dim(`hint: docker start ${c.name}`)];
  const [cmd, ...a] = rest.slice(1);
  if (!cmd) return [L.err('"docker exec" requires at least 2 arguments: a container and a command, e.g. docker exec web ls /')];
  switch (cmd) {
    case "sh": case "bash": return [L.dim(`(you'd now be inside ${c.name}. The lab runs one command at a time: docker exec ${c.name} ls /)`)];
    case "whoami": return [L.out(c.user)];
    case "hostname": return [L.out(c.id.slice(0, 12))];
    case "env": return [L.out("PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"), L.out(`HOSTNAME=${c.id.slice(0, 12)}`), ...Object.entries(c.env).map(([k, v]) => L.out(`${k}=${v}`))];
    case "cat": if ((a[0] ?? "").includes("os-release")) return [L.out(c.image.includes("alpine") || c.image.startsWith("menu-api:1.1") || c.image.includes("menu-api:1.1") ? 'NAME="Alpine Linux"\nVERSION_ID=3.20.3' : 'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"')];
      return [L.err(`cat: ${a[0] ?? ""}: No such file or directory`)];
    case "ls": {
      const p = a.find((x) => !x.startsWith("-")) ?? "/";
      if (c.image.startsWith("nginx") && p.includes("html")) return [L.out("50x.html  index.html")];
      if (p === "/" || p === "") return [L.out("app  bin  dev  etc  home  lib  proc  root  sys  tmp  usr  var")];
      if (p.startsWith("/app")) return [L.out(c.image.includes("1.1") ? "dist  node_modules  package.json" : "Dockerfile  README.md  node_modules  package-lock.json  package.json  server.js  .git")];
      return [L.out("(empty)")];
    }
    case "psql": {
      if (!c.image.startsWith("postgres")) return [L.err(`OCI runtime exec failed: exec: "psql": executable file not found in $PATH`)];
      const q = a.join(" ");
      if (!/count/i.test(q)) return [L.out(" ?column? \n----------\n        1\n(1 row)")];
      const n = ordersIn(s, c);
      return [L.out(" count "), L.out("-------"), L.out(String(n).padStart(6)), L.out("(1 row)")];
    }
    default: return [L.err(`OCI runtime exec failed: exec: "${cmd}": executable file not found in $PATH`), L.dim("slim images carry only what the app needs. Try ls, whoami, env, hostname.")];
  }
}

function curl(s: DockerState, args: string[]): Out {
  const url = args.find((a) => !a.startsWith("-")) ?? "";
  const m = url.match(/^(?:https?:\/\/)?(localhost|127\.0\.0\.1)(?::(\d+))?(\/\S*)?$/);
  if (!m) return [L.err("curl: in this lab, try http://localhost:PORT, e.g. curl localhost:8080")];
  const port = Number(m[2] ?? 80), path = m[3] ?? "/";
  const c = running(s).find((x) => x.ports.some(([h]) => h === port));
  if (!c) return [L.red(`curl: (7) Failed to connect to localhost port ${port} after 0 ms: Couldn't connect to server`), L.dim("nothing is published on that port. `docker ps` shows the PORTS column.")];
  if (c.image.startsWith("nginx")) { c.logs.push(`172.17.0.1 - - [07/Dec/2026:18:0${s.clock % 10}] "GET ${path} HTTP/1.1" 200 615 "-" "curl/8.5.0"`); return [L.out("<!DOCTYPE html><title>Welcome to nginx!</title>"), L.out("<h1>Welcome to nginx!</h1> <p>If you see this page, the nginx web server is successfully installed and working.</p>")]; }
  if (path.startsWith("/health")) return [L.out('{"status":"ok"}')];
  if (path.startsWith("/orders")) {
    const db = dbFor(s, c);
    if (!db) { s.ev.push({ kind: "fail", a: c.name }); return [L.red(`{"error":"${c.env.DB_HOST && c.env.DB_HOST !== "localhost" ? `getaddrinfo ENOTFOUND ${c.env.DB_HOST}` : "connect ECONNREFUSED 127.0.0.1:5432"}"}`), L.dim("HTTP 500 · the API can't reach the database. `docker logs` says why.")]; }
    s.ev.push({ kind: "talk", a: c.name, b: db.name });
    return [L.ok(`{"orders":${ordersIn(s, db)},"db":"${c.env.DB_HOST}"}`)];
  }
  return [L.out('{"menu":["margherita","pepperoni","rocket special"]}')];
}

function remove(s: DockerState, args: string[]): Out {
  const force = args.some((a) => a === "-f" || a === "--force");
  const out: Out = [];
  for (const n of args.filter((a) => !a.startsWith("-"))) {
    const c = findCtr(s, n);
    if (!c) { out.push(L.err(`Error response from daemon: No such container: ${n}`)); continue; }
    if (c.status === "running" && !force) { out.push(L.err(`Error response from daemon: cannot remove container "${c.name}": container is running: stop the container before removing or force remove`), L.dim(`hint: docker stop ${c.name}  (or docker rm -f ${c.name})`)); continue; }
    s.containers = s.containers.filter((x) => x !== c);
    s.ev.push({ kind: "stop", a: c.name });
    out.push(L.out(c.name));
  }
  return out.length ? out : [L.err('"docker rm" requires at least 1 argument.')];
}

function compose(s: DockerState, args: string[]): Out {
  const sub = args.find((a) => !a.startsWith("-"));
  if (!s.files["compose.yaml"]) return [L.err("no configuration file provided: not found")];
  const mine = s.containers.filter((c) => c.name.startsWith("rocket-pizza-"));
  if (sub === "ps") return [L.info(pad("NAME", 24) + pad("IMAGE", 16) + pad("SERVICE", 9) + pad("STATUS", 16) + "PORTS"), ...mine.map((c) => L.out(pad(c.name, 24) + pad(c.image, 16) + pad(c.alias ?? "", 9) + pad(`Up ${ago(s, c.started)}`, 16) + portStr(c)))];
  if (sub === "logs") return mine.flatMap((c) => appLogs(s, c).map((l) => L.out(`${(c.alias ?? "").padEnd(5)} | ${l}`)));
  if (sub === "down") {
    s.containers = s.containers.filter((c) => !mine.includes(c));
    s.networks = s.networks.filter((n) => n !== "rocket-pizza_default");
    s.compose = false;
    if (args.includes("-v")) delete s.volumes["rocket-pizza_pgdata"];
    return [L.out("[+] Running 3/3"), ...mine.map((c) => L.out(` ✔ Container ${c.name}  Removed`)), L.out(" ✔ Network rocket-pizza_default  Removed"), ...(args.includes("-v") ? [L.warn(" ✔ Volume rocket-pizza_pgdata  Removed")] : [L.dim("(the volume stays, so your data survives `down`. `down -v` would delete it.)")])];
  }
  if (sub !== "up") return [L.err(`unknown docker compose command: ${sub ?? ""}`), L.dim("try: docker compose up -d · ps · logs · down")];
  if (!args.includes("-d")) return [L.warn("hint: add -d so compose runs in the background and gives you your prompt back: docker compose up -d")];
  const busy = running(s).find((c) => !c.name.startsWith("rocket-pizza-") && c.ports.some(([h]) => h === 3000));
  if (busy) return [L.err(`Error response from daemon: driver failed programming external connectivity on endpoint rocket-pizza-menu-1: Bind for 0.0.0.0:3000 failed: port is already allocated`), L.dim(`hint: your hand-made "${busy.name}" container still holds port 3000. Clean up first: docker rm -f ${busy.name}${findCtr(s, "db") ? " db" : ""}`)];
  const out: Out = [];
  if (!findImage(s, "menu-api:1.1")) { out.push(L.dim("[+] Building menu (Dockerfile.multi)…")); const b = build(s, ["-t", "menu-api:1.1", "-f", "Dockerfile.multi", "."]); if (b.some((l) => l.t === "err")) return b; }
  pull(s, "postgres:17", []);
  if (!s.networks.includes("rocket-pizza_default")) s.networks.push("rocket-pizza_default");
  const newVol = !s.volumes["rocket-pizza_pgdata"];
  if (newVol) s.volumes["rocket-pizza_pgdata"] = { orders: 0 };
  s.containers = s.containers.filter((c) => !c.name.startsWith("rocket-pizza-"));
  const base = { status: "running" as const, nets: ["rocket-pizza_default"], started: s.clock, logs: [] };
  s.containers.push({ ...base, id: hex("cdb" + s.clock, 64), name: "rocket-pizza-db-1", alias: "db", image: "postgres:17", ports: [], env: { POSTGRES_PASSWORD: "pizza" }, mounts: ["rocket-pizza_pgdata:/var/lib/postgresql/data"], user: "postgres" });
  s.containers.push({ ...base, id: hex("cmenu" + s.clock, 64), name: "rocket-pizza-menu-1", alias: "menu", image: "menu-api:1.1", ports: [[3000, 3000]], env: { DB_HOST: "db" }, mounts: [], user: "node" });
  s.compose = true;
  s.ev.push({ kind: "run", a: "postgres:17", b: "rocket-pizza-db-1" }, { kind: "run", a: "menu-api:1.1", b: "rocket-pizza-menu-1" });
  return [...out, L.out("[+] Running 4/4"), L.ok(" ✔ Network rocket-pizza_default      Created"), L.ok(` ✔ Volume "rocket-pizza_pgdata"      ${newVol ? "Created" : "Found"}`), L.ok(" ✔ Container rocket-pizza-db-1       Started"), L.ok(" ✔ Container rocket-pizza-menu-1     Started")];
}

function push(s: DockerState, r: string): Out {
  const img = findImage(s, r);
  const [repo, tag] = splitRef(r);
  if (!img) return [L.err(`An image does not exist locally with the tag: ${repo}`), L.dim(`hint: docker tag menu-api:1.1 ${ACR}/menu-api:1.1`)];
  if (!repo.includes("/")) return [L.err(`denied: requested access to the resource is denied`), L.dim(`"${repo}" would go to Docker Hub's library, which you don't own. Name it for YOUR registry first: docker tag ${r} ${ACR}/${repo}:${tag}`)];
  if (repo.startsWith(ACR) && !s.acrLogin) return [L.dim(`The push refers to repository [${repo}]`), L.err("unauthorized: authentication required, visit https://aka.ms/acr/authorization for more information."), L.dim("hint: log in to the registry first: az acr login --name rocketpizza")];
  if (!repo.startsWith(ACR)) return [L.err(`Get "https://${repo.split("/")[0]}/v2/": dial tcp: lookup ${repo.split("/")[0]}: no such host`)];
  const out: Out = [L.dim(`The push refers to repository [${repo}]`)];
  img.layers.filter((l) => l.size > 0).forEach((l, i) => out.push(L.dim(`${hex(r + i, 12)}: Pushed   ${fmtSize(l.size)}`)));
  out.push(L.ok(`${tag}: digest: sha256:${hex(r, 40)} size: ${1500 + img.layers.length * 211}`));
  if (!s.pushed.includes(`${repo}:${tag}`)) s.pushed.push(`${repo}:${tag}`);
  s.ev.push({ kind: "push", a: `${repo}:${tag}` });
  return out;
}

function docker(s: DockerState, args: string[]): Out {
  const [sub, ...a] = args;
  const names = a.filter((x) => !x.startsWith("-"));
  switch (sub) {
    case undefined: case "help": case "--help": return [L.info("Usage: docker COMMAND"), L.out("run · ps [-a] · logs · exec · stop · start · rm [-f] · images · history · pull · build · tag · push · inspect · volume · network · compose")];
    case "version": case "--version": return [L.out("Docker version 27.4.0, build bde2b89 · Engine (server) 27.4.0 · running on this laptop")];
    case "run": return run(s, a);
    case "ps": case "container": return ps(s, a.includes("-a") || a.includes("--all") || (sub === "container" && a.includes("ls") && a.includes("-a")));
    case "images": return images(s);
    case "image": return a[0] === "ls" ? images(s) : a[0] === "history" ? docker(s, ["history", ...a.slice(1)]) : [L.err("try: docker image ls")];
    case "pull": { if (!names[0]) return [L.err('"docker pull" requires exactly 1 argument.')]; const out: Out = []; if (findImage(s, names[0])) return [L.out(`${names[0]}: Image is up to date`)]; pull(s, names[0], out); return out; }
    case "build": return build(s, a);
    case "history": {
      const img = findImage(s, names[0] ?? "");
      if (!img) return [L.err(`Error response from daemon: No such image: ${names[0] ?? ""}`)];
      return [L.info(pad("SIZE", 10) + "CREATED BY  (newest layer on top)"), ...[...img.layers].reverse().map((l) => (l.size > 50e6 ? L.warn : l.size ? L.out : L.dim)(pad(fmtSize(l.size), 10) + l.step))];
    }
    case "logs": { const c = findCtr(s, names[0] ?? ""); if (!c) return [L.err(`Error response from daemon: No such container: ${names[0] ?? ""}`)]; const logs = c.status === "exited" && c.logs.length ? c.logs : appLogs(s, c); return logs.map((l) => (/error|ECONNREFUSED|ENOTFOUND/i.test(l) ? L.red(l) : L.out(l))); }
    case "exec": return exec(s, a);
    case "stop": case "kill": return names.length ? names.map((n) => { const c = findCtr(s, n); if (!c) return L.err(`Error response from daemon: No such container: ${n}`); c.status = "exited"; c.exit = sub === "kill" ? 137 : 0; s.ev.push({ kind: "stop", a: c.name }); return L.out(n); }) : [L.err(`"docker ${sub}" requires at least 1 argument.`)];
    case "start": case "restart": return names.map((n) => { const c = findCtr(s, n); if (!c) return L.err(`Error response from daemon: No such container: ${n}`); c.status = "running"; c.exit = undefined; c.started = s.clock; s.ev.push({ kind: "run", a: c.image, b: c.name }); return L.out(n); });
    case "rm": return remove(s, a);
    case "rmi": { const img = findImage(s, names[0] ?? ""); if (!img) return [L.err(`Error response from daemon: No such image: ${names[0] ?? ""}`)]; const user = s.containers.find((c) => c.image === `${img.repo}:${img.tag}`); if (user && !a.includes("-f")) return [L.err(`Error response from daemon: conflict: unable to remove repository reference "${img.repo}:${img.tag}" (must force) - container ${user.id.slice(0, 12)} is using its referenced image`)]; s.images = s.images.filter((i) => i !== img); return [L.out(`Untagged: ${img.repo}:${img.tag}`), L.out(`Deleted: sha256:${img.id}`)]; }
    case "tag": {
      const [src, dst] = names;
      const img = src && findImage(s, src);
      if (!img || !dst) return [L.err(img ? '"docker tag" requires exactly 2 arguments.' : `Error response from daemon: No such image: ${src ?? ""}`)];
      const [repo, tag] = splitRef(dst);
      s.images = s.images.filter((i) => !(i.repo === repo && i.tag === tag));
      s.images.unshift({ ...img, repo, tag, layers: [...img.layers] });
      return [L.dim(`(same image ID ${img.id}, one more name: ${repo}:${tag})`)];
    }
    case "push": return names[0] ? push(s, names[0]) : [L.err('"docker push" requires exactly 1 argument.')];
    case "login": return [L.dim(`for Azure Container Registry, let the Azure CLI do it (it uses your Azure login, no password to type):`), L.dim("  az acr login --name rocketpizza")];
    case "inspect": {
      const c = findCtr(s, names[0] ?? "");
      if (!c) return [L.err(`Error: No such object: ${names[0] ?? ""}`)];
      return JSON.stringify({ Name: "/" + c.name, Image: c.image, State: { Status: c.status, ExitCode: c.exit ?? 0 }, Config: { User: c.user, Env: Object.entries(c.env).map(([k, v]) => `${k}=${v}`) }, Mounts: c.mounts, Networks: c.nets, Ports: portStr(c) }, null, 2).split("\n").map(L.out);
    }
    case "volume": {
      const [op, n] = a;
      if (op === "ls" || !op) return [L.info("DRIVER    VOLUME NAME"), ...Object.keys(s.volumes).map((v) => L.out(`local     ${v}`))];
      if (op === "create") { if (!n) return [L.err("give it a name: docker volume create pgdata")]; s.volumes[n] ??= { orders: 0 }; return [L.out(n)]; }
      if (op === "inspect") return s.volumes[n] ? [L.out(`[{ "Name": "${n}", "Driver": "local", "Mountpoint": "/var/lib/docker/volumes/${n}/_data" }]`)] : [L.err(`Error response from daemon: get ${n}: no such volume`)];
      if (op === "rm") { if (s.containers.some((c) => c.mounts.some((m) => m.startsWith(n + ":")))) return [L.err(`Error response from daemon: remove ${n}: volume is in use`)]; delete s.volumes[n]; return [L.out(n)]; }
      return [L.err("try: docker volume ls · create · inspect · rm")];
    }
    case "network": {
      const [op, n, c2] = a;
      if (op === "ls" || !op) return [L.info("NETWORK ID     NAME                    DRIVER    SCOPE"), ...s.networks.map((x) => L.out(`${hex("net" + x, 12)}   ${pad(x, 24)}${x === "host" || x === "none" ? pad(x === "host" ? "host" : "null", 10) : "bridge    "}local`))];
      if (op === "create") { if (!n) return [L.err("give it a name: docker network create pizza-net")]; if (s.networks.includes(n)) return [L.err(`Error response from daemon: network with name ${n} already exists`)]; s.networks.push(n); return [L.out(hex("net" + n, 64))]; }
      if (op === "connect") { const c = findCtr(s, c2 ?? ""); if (!s.networks.includes(n) || !c) return [L.err("usage: docker network connect NETWORK CONTAINER")]; if (!c.nets.includes(n)) c.nets.push(n); return []; }
      if (op === "inspect") return s.networks.includes(n) ? [L.out(`${n}: containers →`), ...s.containers.filter((c) => c.nets.includes(n)).map((c) => L.out(`  ${c.name}${n === "bridge" ? "  (default bridge: no DNS by name!)" : `  (reachable as "${c.alias ?? c.name}")`}`))] : [L.err(`Error: No such network: ${n}`)];
      return [L.err("try: docker network ls · create · connect · inspect")];
    }
    case "compose": return compose(s, a);
    default: return [L.err(`docker: '${sub}' is not a docker command.`), L.dim("See 'docker help'.")];
  }
}

function shell(s: DockerState, toks: string[]): Out {
  const [cmd, ...args] = toks;
  switch (cmd) {
    case "help": return [
      L.info("files   ls [-a] · cat FILE · echo TEXT >> FILE · sed -i 's/old/new/' FILE"),
      L.info("docker  run · ps [-a] · logs · exec · stop · start · rm [-f] · images · history · build · tag · push · inspect"),
      L.info("        volume ls|create · network ls|create|connect|inspect · compose up -d|ps|logs|down"),
      L.info("other   curl localhost:PORT[/path] · az acr login --name rocketpizza · clear"),
    ];
    case "ls": {
      const all = args.some((a) => a.startsWith("-") && a.includes("a"));
      const names = Object.keys(s.files).filter((f) => all || !f.startsWith(".")).sort();
      return [L.out([...Object.keys(HEAVY).filter((d) => all || !d.startsWith(".")), ...names].join("  "))];
    }
    case "cat": { const f = args[0]; if (!f) return [L.err("usage: cat FILE")]; if (f in HEAVY || f + "/" in HEAVY) return [L.err(`cat: ${f}: Is a directory`)]; const t = s.files[f]; return t === undefined ? [L.err(`cat: ${f}: No such file or directory`)] : t.trimEnd().split("\n").map(L.out); }
    case "echo": return [L.out(args.join(" "))];
    case "sed": {
      const [expr, f] = args.filter((a) => a !== "-i");
      const m = expr?.match(/^s(.)(.*?)\1(.*?)\1(g?)$/);
      if (!args.includes("-i") || !m || !f) return [L.err("usage: sed -i 's/OLD/NEW/' FILE")];
      if (s.files[f] === undefined) return [L.err(`sed: can't read ${f}: No such file or directory`)];
      const before = s.files[f];
      s.files[f] = m[4] ? before.split(m[2]).join(m[3]) : before.replace(m[2], () => m[3]);
      return before === s.files[f] ? [L.dim(`(no line in ${f} matched '${m[2]}')`)] : [];
    }
    case "docker": return docker(s, args);
    case "curl": return curl(s, args);
    case "az": {
      if (args[0] === "acr" && args[1] === "login") {
        const n = args[args.indexOf("--name") + 1] ?? args[args.indexOf("-n") + 1];
        if (n !== "rocketpizza") return [L.err(`(ResourceNotFound) The Resource 'Microsoft.ContainerRegistry/registries/${n ?? "?"}' was not found.`), L.dim("our registry is called rocketpizza")];
        s.acrLogin = true;
        return [L.ok("Login Succeeded")];
      }
      if (args[0] === "acr" && args[1] === "repository") return [L.info("Result"), ...s.pushed.map((p) => L.out(p.replace(ACR + "/", "")))];
      return [L.err("this lab only knows: az acr login --name rocketpizza · az acr repository list --name rocketpizza")];
    }
    case "cd": return [L.dim("you're in ~/menu-api, the project folder. Stay here for this lab.")];
    case "pwd": return [L.out("/home/leo/menu-api")];
    default: return [L.err(`${cmd}: command not found`), L.dim("type `help` to see what this laptop has")];
  }
}

export function runDocker(prev: DockerState, line: string): RunResult<DockerState> {
  const s = structuredClone(prev);
  s.ev = [];
  const raw = line.trim();
  if (!raw) return { state: s, out: [] };
  if (raw === "clear") return { state: s, out: [], clear: true };
  s.clock++;
  const toks = tokenize(raw);
  const ri = toks.findIndex((t) => t === ">" || t === ">>");
  if (toks.includes("|")) return { state: prev, out: [L.err("pipes aren't needed in this lab: run one command at a time")] };
  if (ri >= 0) {
    const file = toks[ri + 1];
    const out = shell(s, toks.slice(0, ri));
    if (out.some((l) => l.t === "err") || !file) return { state: s, out: file ? out : [L.err("bash: syntax error near unexpected token `newline'")] };
    const text = out.map((l) => l.s).join("\n") + "\n";
    s.files[file] = toks[ri] === ">>" ? (s.files[file] ?? "") + text : text;
    return { state: s, out: [] };
  }
  return { state: s, out: shell(s, toks) };
}

const C = { pull: "#22d3ee", run: "#4ade80", build: "#f59e0b", push: "#a78bfa", stop: "#5b566b", talk: "#22d3ee", fail: "#fb7185" };
export const dockerEngine: LabEngine<DockerState> = {
  init: initDocker,
  run: (prev, line) => {
    const res = runDocker(prev, line);
    const fx: Fx[] = [];
    for (const e of res.state.ev) {
      if (e.kind === "pull") fx.push({ kind: "travel", from: "reg", to: `img:${e.a}`, color: C.pull });
      if (e.kind === "build") fx.push({ kind: "burst", at: `img:${e.a}`, color: C.build });
      if (e.kind === "run" && e.b) fx.push({ kind: "travel", from: `img:${e.a}`, to: `ctr:${e.b}`, color: C.run }, { kind: "burst", at: `ctr:${e.b}`, color: C.run });
      if (e.kind === "push") fx.push({ kind: "travel", from: `img:${e.a}`, to: "reg", color: C.push }, { kind: "burst", at: "reg", color: C.push });
      if (e.kind === "talk" && e.b) fx.push({ kind: "travel", from: `ctr:${e.a}`, to: `ctr:${e.b}`, color: C.talk });
      if (e.kind === "fail") fx.push({ kind: "burst", at: `ctr:${e.a}`, color: C.fail });
    }
    return { ...res, fx };
  },
  prompt: () => "leo@laptop:~/menu-api$",
  scene: dockerScene,
  words: ["docker", "run", "-d", "--name", "-p", "-e", "-v", "--network", "--rm", "ps", "-a", "logs", "exec", "stop", "start", "rm", "-f", "images", "history", "pull", "build", "-t", "tag", "push", "inspect", "volume", "network", "create", "connect", "ls", "compose", "up", "down", "nginx:1.27", "postgres:17", "hello-world", "menu-api:1.0", "menu-api:1.1", "Dockerfile.multi", "pizza-net", "pgdata", "POSTGRES_PASSWORD=pizza", "DB_HOST=db", `${ACR}/menu-api:1.1`, "az", "acr", "login", "rocketpizza", "curl", "localhost:8080", "localhost:3000/orders", "cat", "Dockerfile", "compose.yaml", ".dockerignore", "echo", "node_modules", "sed", "-i", "psql", "whoami", "help", "clear"],
};
