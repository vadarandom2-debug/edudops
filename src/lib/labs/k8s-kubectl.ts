import { L, type Line } from "./types";
import {
  ACR, SYS_PODS, bump, findDep, findSvc, key, nodeUse, parseDeployment, podsOf, readyPods, restarts, shortNode,
  type Dep, type K8sState, type Pod,
} from "./k8s";

type Out = Line[];
const pad = (v: string, n: number) => (v.length >= n ? v + "  " : v.padEnd(n));
const age = (s: K8sState, t: number) => { const m = s.clock - t; return m <= 0 ? "5s" : m > 200 ? `${Math.round(m / 60)}d` : `${m}m`; };
const color = (p: Pod) => (p.phase === "Running" && p.ready ? L.out : p.phase === "Running" || p.phase === "Pending" ? L.warn : L.red);
const flag = (args: string[], name: string) => { const i = args.findIndex((a) => a === name || a.startsWith(name + "=")); if (i < 0) return undefined; return args[i].includes("=") ? args[i].split("=").slice(1).join("=") : args[i + 1]; };
const nsOf = (s: K8sState, args: string[]) => flag(args, "-n") ?? flag(args, "--namespace") ?? s.ns;
/** "deployment/menu-api", "deploy/menu-api", "deployment menu-api" → menu-api */
function target(args: string[], kinds = ["deployment", "deploy", "deployments"]): string | undefined {
  const pos = args.filter((a) => !a.startsWith("-"));
  for (let i = 0; i < pos.length; i++) {
    const [k, n] = pos[i].split("/");
    if (kinds.includes(k)) return n ?? pos[i + 1];
  }
  return undefined;
}
const statusOf = (s: K8sState, p: Pod) => (p.phase === "Running" && !p.ready ? "Running" : p.phase);

export function getPods(s: K8sState, args: string[]): Out {
  const all = args.includes("-A") || args.includes("--all-namespaces");
  const wide = args.join(" ").includes("-o wide");
  const ns = nsOf(s, args);
  const head = (all ? pad("NAMESPACE", 13) : "") + pad("NAME", 36) + pad("READY", 8) + pad("STATUS", 28) + pad("RESTARTS", 10) + pad("AGE", 6) + (wide ? pad("IP", 13) + "NODE" : "");
  const rows: Out = [L.info(head)];
  if (all || ns === "kube-system") SYS_PODS.forEach((n, i) => rows.push(L.dim((all ? pad("kube-system", 13) : "") + pad(n, 36) + pad("1/1", 8) + pad("Running", 28) + pad("0", 10) + pad("12d", 6) + (wide ? pad(`10.224.0.${4 + i}`, 13) + shortNode(s.nodes[i % 3].name) : ""))));
  for (const p of s.pods.filter((x) => all || x.ns === ns)) {
    const r = restarts(s, p);
    rows.push(color(p)((all ? pad(p.ns, 13) : "") + pad(p.name, 36) + pad(p.ready ? "1/1" : "0/1", 8) + pad(statusOf(s, p), 28) + pad(r ? `${r} (${Math.max(1, r)}m ago)` : "0", 10) + pad(age(s, p.born), 6) + (wide ? pad(p.node ? p.ip : "<none>", 13) + (p.node ? shortNode(p.node) : "<none>") : "")));
  }
  if (rows.length === 1) rows.push(L.dim(`No resources found in ${ns} namespace.`));
  return rows;
}

export function get(s: K8sState, args: string[]): Out {
  const what = (args.find((a) => !a.startsWith("-") && a !== nsOf(s, args)) ?? "").split("/")[0];
  const ns = nsOf(s, args);
  const yaml = args.join(" ").includes("-o yaml");
  switch (what) {
    case "pods": case "pod": case "po": return getPods(s, args);
    case "nodes": case "node": case "no":
      return [L.info(pad("NAME", 34) + pad("STATUS", 9) + pad("ROLES", 8) + pad("AGE", 6) + "VERSION"), ...s.nodes.map((n) => (n.born > 0 ? L.ok : L.out)(pad(n.name, 34) + pad("Ready", 9) + pad("<none>", 8) + pad(n.born > 0 ? age(s, n.born) : "12d", 6) + "v1.31.2"))];
    case "namespaces": case "namespace": case "ns": return [L.info(pad("NAME", 16) + pad("STATUS", 9) + "AGE"), ...s.namespaces.map((n) => L.out(pad(n, 16) + pad("Active", 9) + (["default", "kube-system", "kube-public"].includes(n) ? "12d" : "1m")))];
    case "deployments": case "deployment": case "deploy": {
      const ds = s.deps.filter((d) => d.ns === ns && !d.sts);
      if (!ds.length) return [L.dim(`No resources found in ${ns} namespace.`)];
      return [L.info(pad("NAME", 12) + pad("READY", 8) + pad("UP-TO-DATE", 12) + pad("AVAILABLE", 11) + "AGE"), ...ds.map((d) => { const r = readyPods(s, d.ns, d.name).length; const up = podsOf(s, d).filter((p) => p.rev === d.rev).length; return (r === d.replicas && up === d.replicas ? L.out : L.warn)(pad(d.name, 12) + pad(`${r}/${d.replicas}`, 8) + pad(String(up), 12) + pad(String(r), 11) + "3m"); })];
    }
    case "services": case "service": case "svc": {
      const xs = s.svcs.filter((x) => x.ns === ns);
      return [L.info(pad("NAME", 12) + pad("TYPE", 11) + pad("CLUSTER-IP", 14) + pad("EXTERNAL-IP", 13) + pad("PORT(S)", 10) + "AGE"), ...(ns === "default" ? [L.dim(pad("kubernetes", 12) + pad("ClusterIP", 11) + pad("10.0.0.1", 14) + pad("<none>", 13) + pad("443/TCP", 10) + "12d")] : []), ...xs.map((x) => L.out(pad(x.name, 12) + pad(x.type, 11) + pad("10.0.142.17", 14) + pad("<none>", 13) + pad(`${x.port}/TCP`, 10) + "2m"))];
    }
    case "endpoints": case "ep": {
      const xs = s.svcs.filter((x) => x.ns === ns);
      if (!xs.length) return [L.dim(`No resources found in ${ns} namespace.`)];
      return [L.info(pad("NAME", 12) + pad("ENDPOINTS", 44) + "AGE"), ...xs.map((x) => { const r = readyPods(s, x.ns, x.app); return (r.length ? L.out : L.red)(pad(x.name, 12) + pad(r.length ? r.slice(0, 3).map((p) => `${p.ip}:${x.target}`).join(",") + (r.length > 3 ? ` + ${r.length - 3} more…` : "") : "<none>", 44) + "2m"); })];
    }
    case "configmaps": case "configmap": case "cm": {
      const xs = Object.entries(s.cms).filter(([k]) => k.startsWith(ns + "/"));
      return [L.info(pad("NAME", 20) + pad("DATA", 6) + "AGE"), L.dim(pad("kube-root-ca.crt", 20) + pad("1", 6) + "12d"), ...xs.map(([k, v]) => L.out(pad(k.split("/")[1], 20) + pad(String(Object.keys(v).length), 6) + "1m"))];
    }
    case "secrets": case "secret": {
      const name = args.filter((a) => !a.startsWith("-"))[1] ?? (args[0].includes("/") ? args[0].split("/")[1] : undefined);
      if (name && yaml) {
        const sec = s.secrets[key(ns, name)];
        if (!sec) return [L.err(`Error from server (NotFound): secrets "${name}" not found`)];
        return [L.out("apiVersion: v1"), L.out("kind: Secret"), L.out(`metadata:\n  name: ${name}`), L.out("type: Opaque"), L.out("data:"), ...Object.entries(sec).map(([k, v]) => L.warn(`  ${k}: ${btoa(v)}`)), L.dim("# that's base64, NOT encryption. Anyone who can read this can decode it.")];
      }
      const xs = Object.entries(s.secrets).filter(([k]) => k.startsWith(ns + "/"));
      return [L.info(pad("NAME", 14) + pad("TYPE", 9) + pad("DATA", 6) + "AGE"), ...xs.map(([k, v]) => L.out(pad(k.split("/")[1], 14) + pad("Opaque", 9) + pad(String(Object.keys(v).length), 6) + "1m"))];
    }
    case "hpa": case "horizontalpodautoscaler": {
      const h = s.hpa;
      if (!h || h.ns !== ns) return [L.dim(`No resources found in ${ns} namespace.`)];
      const d = findDep(s, h.dep, h.ns)!;
      const util = s.load ? Math.round(540 / Math.max(1, readyPods(s, d.ns, d.name).length)) : 22;
      return [L.info(pad("NAME", 10) + pad("REFERENCE", 22) + pad("TARGETS", 16) + pad("MINPODS", 9) + pad("MAXPODS", 9) + pad("REPLICAS", 10) + "AGE"), (util > h.target ? L.warn : L.out)(pad(h.dep, 10) + pad(`Deployment/${h.dep}`, 22) + pad(`cpu: ${util}%/${h.target}%`, 16) + pad(String(h.min), 9) + pad(String(h.max), 9) + pad(String(d.replicas), 10) + "4m")];
    }
    case "all": return [...get(s, ["pods", ...args.slice(1)]), L.out(""), ...get(s, ["svc", ...args.slice(1)]), L.out(""), ...get(s, ["deploy", ...args.slice(1)])];
    default: return [L.err(`error: the server doesn't have a resource type "${what}"`), L.dim("try: pods · nodes · deploy · svc · endpoints · cm · secrets · hpa · ns · all")];
  }
}

function podFor(s: K8sState, args: string[]): Pod | undefined {
  const ns = nsOf(s, args);
  const pos = args.filter((a) => !a.startsWith("-") && a !== ns);
  const ref = pos.find((a) => a.startsWith("deploy/") || a.startsWith("deployment/"));
  if (ref) { const d = findDep(s, ref.split("/")[1], ns); return d ? podsOf(s, d).sort((a, b) => b.rev - a.rev)[0] : undefined; }
  const n = (pos[0] === "pod" || pos[0] === "pods" ? pos[1] : pos[0])?.replace(/^pods?\//, "") ?? "";
  const exact = s.pods.find((p) => p.ns === ns && p.name === n);
  if (exact || n.length < 3) return exact;
  // like `kubectl describe pods menu-api` (prefix match): show the most interesting pod, i.e. a broken one first
  const hits = s.pods.filter((p) => p.ns === ns && p.name.startsWith(n));
  return hits.find((p) => !(p.phase === "Running" && p.ready)) ?? hits[hits.length - 1];
}

export function describe(s: K8sState, args: string[]): Out {
  const kind = args[0]?.split("/")[0];
  const ns = nsOf(s, args);
  if (kind === "node" || kind === "nodes") {
    const n = s.nodes.find((x) => x.name === (args[1] ?? args[0].split("/")[1])) ?? s.nodes[0];
    const u = nodeUse(s, n);
    return [L.out(`Name:     ${n.name}`), L.out("Allocated resources:"), L.out(`  cpu requests  ${u}m (${Math.round((u / n.alloc) * 100)}%) of ${n.alloc}m allocatable`), L.out(`  pods          ${s.pods.filter((p) => p.node === n.name).length} of yours + system pods`)];
  }
  if (kind === "deployment" || kind === "deploy") {
    const d = findDep(s, target(args) ?? args[1] ?? "", ns);
    if (!d) return [L.err(`Error from server (NotFound): deployments.apps "${args[1] ?? ""}" not found`)];
    const r = readyPods(s, d.ns, d.name).length;
    return [L.out(`Name:               ${d.name}`), L.out(`Namespace:          ${d.ns}`), L.out(`Replicas:           ${d.replicas} desired | ${podsOf(s, d).filter((p) => p.rev === d.rev).length} updated | ${r} available`), L.out("StrategyType:       RollingUpdate (25% max unavailable, 25% max surge)"), L.out(`Pod Template:\n  Image:      ${d.image}\n  Requests:   cpu ${d.cpu}m, memory ${d.mem}Mi\n  Limits:     memory ${d.limMem}Mi\n  Readiness:  ${d.probe ? `http-get :3000${d.probe}` : "<none>"}`), L.out(`Revision:           ${d.rev}`)];
  }
  if (kind === "svc" || kind === "service") {
    const x = findSvc(s, args[1] ?? "menu-api", ns);
    if (!x) return [L.err(`Error from server (NotFound): services "${args[1] ?? ""}" not found`)];
    const r = readyPods(s, x.ns, x.app);
    return [L.out(`Name:       ${x.name}`), L.out(`Type:       ${x.type}`), L.out(`Selector:   app=${x.app}`), L.out(`Port:       ${x.port}/TCP → TargetPort ${x.target}/TCP`), (r.length ? L.out : L.red)(`Endpoints:  ${r.map((p) => `${p.ip}:${x.target}`).join(",") || "<none>  ← no READY pods match the selector"}`)];
  }
  const p = podFor(s, kind === "pod" || kind === "pods" ? args : ["pod", ...args]);
  if (!p) return [L.err(`Error from server (NotFound): pods "${args[1] ?? ""}" not found`)];
  const d = findDep(s, p.dep, p.ns)!;
  const state = p.phase === "Running" ? "Running" : p.phase === "Pending" ? "Waiting (not scheduled yet)" : `Waiting\n      Reason:     ${p.phase}`;
  const out: Out = [L.out(`Name:         ${p.name}`), L.out(`Namespace:    ${p.ns}`), L.out(`Node:         ${p.node || "<none>"}`), L.out(`Status:       ${["Pending", "ImagePullBackOff", "ErrImagePull", "CreateContainerConfigError"].includes(p.phase) ? "Pending" : "Running"}`), L.out(`IP:           ${p.node ? p.ip : ""}`), L.out("Containers:"), L.out(`  ${d.sts ? "redis" : "menu-api"}:`), L.out(`    Image:          ${d.image}`), L.out(`    State:          ${state}`)];
  if (p.last) out.push(L.red(`    Last State:     Terminated\n      Reason:       ${p.last}\n      Exit Code:    ${p.last === "OOMKilled" ? 137 : 1}`));
  out.push(L.out(`    Ready:          ${p.ready ? "True" : "False"}`), L.out(`    Restart Count:  ${restarts(s, p)}`), L.out(`    Limits:         memory: ${d.limMem}Mi`), L.out(`    Requests:       cpu: ${d.cpu}m, memory: ${d.mem}Mi`));
  if (d.probe) out.push(L.out(`    Readiness:      http-get http://:3000${d.probe} delay=0s period=10s`));
  if (d.cms.length || d.secrets.length) out.push(L.out(`    Environment Variables from:\n${d.cms.map((c) => `      ${c}  ConfigMap`).join("\n")}${d.secrets.length ? "\n" : ""}${d.secrets.map((c) => `      ${c}  Secret`).join("\n")}`));
  out.push(L.info("Events:"), L.info("  Type     Reason     From               Message"));
  out.push(L.dim(`  Normal   Scheduled  default-scheduler  ${p.node ? `Successfully assigned ${p.ns}/${p.name} to ${p.node}` : ""}`.trimEnd()));
  for (const w of p.why) out.push(L.red(`  Warning  ${w.startsWith("Readiness") ? "Unhealthy" : w.startsWith("Back-off") ? "BackOff" : w.startsWith("0/") ? "FailedScheduling" : w.startsWith("pod triggered") ? "TriggeredScaleUp" : "Failed"}     kubelet            ${w}`));
  if (!p.why.length) out.push(L.dim(`  Normal   Started    kubelet            Started container ${d.sts ? "redis" : "menu-api"}`));
  return out;
}

export function logs(s: K8sState, args: string[]): Out {
  const p = podFor(s, args);
  if (!p) return [L.err(`error: pod or deployment not found. Try: kubectl logs deploy/menu-api`)];
  const d = findDep(s, p.dep, p.ns)!;
  if (p.phase === "ImagePullBackOff" || p.phase === "ErrImagePull") return [L.err(`Error from server (BadRequest): container "menu-api" in pod "${p.name}" is waiting to start: trying and failing to pull image`)];
  if (p.phase === "CreateContainerConfigError") return [L.err(`Error from server (BadRequest): container "menu-api" in pod "${p.name}" is waiting to start: CreateContainerConfigError`), L.dim("it never started, so there are no logs. `kubectl describe pod` shows the Events instead.")];
  if (p.phase === "Pending") return [L.err(`Error from server (BadRequest): container "menu-api" in pod "${p.name}" is waiting to start: ContainerCreating`)];
  if (d.sts) return [L.out("redis 7.4.1 started · Ready to accept connections tcp")];
  const base = ["menu-api listening on :3000", `connected to postgres at ${s.cms[key(d.ns, "menu-config")]?.DB_HOST ?? "?"} ✓`];
  if (p.last === "OOMKilled") return [...base.map(L.out), L.out("menu cache: loading 12,400 menu photos into memory…"), L.dim("(the log just stops: the kernel killed the process for using more memory than its limit)")];
  if (p.last === "Error") return [...base.map(L.out), L.red("TypeError: Cannot read properties of undefined (reading 'price')"), L.red("    at formatMenu (/app/dist/menu.js:42:19)"), L.red("    at Server.<anonymous> (/app/dist/server.js:17:5)"), L.dim("process exited with code 1")];
  return [...base, `GET /health 200 2ms`, ...(s.pf ? [`GET /menu 200 4ms`] : [])].map(L.out);
}

export function apply(s: K8sState, args: string[]): Out {
  const f = flag(args, "-f");
  const ns = nsOf(s, args);
  if (!f) return [L.err("error: must specify one of -f and -k"), L.dim("e.g. kubectl apply -f deployment.yaml")];
  const text = s.files[f];
  if (text === undefined) return [L.err(`error: the path "${f}" does not exist`)];
  if (!s.namespaces.includes(ns)) return [L.err(`Error from server (NotFound): namespaces "${ns}" not found`)];
  const kind = text.match(/kind:\s*(\S+)/)?.[1];
  if (kind === "Deployment") {
    const y = parseDeployment(text);
    let d = findDep(s, y.name, ns);
    if (!d) {
      d = { name: y.name, ns, image: y.image, replicas: y.replicas, rev: 0, history: [], cpu: y.cpu, mem: y.mem, limMem: y.limMem, probe: y.probe, cms: y.cms, secrets: y.secrets };
      bump(d, "kubectl apply --filename=deployment.yaml");
      s.deps.push(d);
      return [L.ok(`deployment.apps/${y.name} created`)];
    }
    const before = JSON.stringify([d.image, d.cpu, d.mem, d.limMem, d.probe, d.cms, d.secrets]);
    Object.assign(d, { image: y.image, cpu: y.cpu, mem: y.mem, limMem: y.limMem, probe: y.probe, cms: y.cms, secrets: y.secrets });
    const changed = JSON.stringify([d.image, d.cpu, d.mem, d.limMem, d.probe, d.cms, d.secrets]) !== before;
    if (!s.hpa) d.replicas = y.replicas;
    if (changed) bump(d, "kubectl apply --filename=deployment.yaml");
    return [L.ok(`deployment.apps/${y.name} ${changed ? "configured" : "unchanged"}`)];
  }
  if (kind === "ConfigMap") {
    const name = text.match(/name:\s*(\S+)/)?.[1] ?? "config";
    const data: Record<string, string> = {};
    for (const m of (text.split("data:")[1] ?? "").matchAll(/^\s+(\w+):\s*"?([^"\n]*)"?$/gm)) data[m[1]] = m[2];
    const had = !!s.cms[key(ns, name)];
    s.cms[key(ns, name)] = data;
    return [L.ok(`configmap/${name} ${had ? "configured" : "created"}`)];
  }
  if (kind === "Service") {
    if (findSvc(s, "menu-api", ns)) return [L.out("service/menu-api unchanged")];
    s.svcs.push({ name: "menu-api", ns, type: "ClusterIP", port: 80, target: 3000, app: "menu-api" });
    return [L.ok("service/menu-api created")];
  }
  if (kind === "HorizontalPodAutoscaler") {
    s.hpa = { dep: "menu-api", ns, min: 3, max: 10, target: 60, seen: s.clock };
    return [L.ok("horizontalpodautoscaler.autoscaling/menu-api created")];
  }
  return [L.err(`error: unable to recognize "${f}"`)];
}

export function setCmd(s: K8sState, args: string[]): Out {
  const [what, ...rest] = args;
  const ns = nsOf(s, rest);
  const name = target(rest) ?? "";
  const d = findDep(s, name, ns);
  if (!d) return [L.err(`Error from server (NotFound): deployments.apps "${name}" not found${ns !== "pizza" && s.namespaces.includes("pizza") ? ` in namespace "${ns}"` : ""}`)];
  if (what === "image") {
    const pair = rest.find((a) => a.includes("="));
    if (!pair) return [L.err("usage: kubectl set image deployment/menu-api menu-api=IMAGE")];
    const [c, img] = pair.split("=");
    if (c !== (d.sts ? "redis" : "menu-api")) return [L.err(`error: unable to find container named "${c}"`), L.dim("the container in this deployment is called menu-api")];
    if (img === d.image) return [L.dim(`deployment.apps/${d.name} image unchanged`)];
    d.image = img;
    bump(d, `kubectl set image deployment/${d.name} ${pair}`);
    return [L.ok(`deployment.apps/${d.name} image updated`)];
  }
  if (what === "resources") {
    const lim = flag(rest, "--limits"), req = flag(rest, "--requests");
    if (!lim && !req) return [L.err("usage: kubectl set resources deployment/menu-api --limits=memory=256Mi")];
    const mi = (v: string) => Number(v.replace(/Mi$/, "")) * (v.endsWith("Gi") ? 1024 : 1);
    for (const part of [lim, req]) if (part) for (const kv of part.split(",")) {
      const [k, v] = kv.split("=");
      if (part === lim && k === "memory") d.limMem = mi(v);
      if (part === req && k === "memory") d.mem = mi(v);
      if (part === req && k === "cpu") d.cpu = Number(v.replace(/m$/, "")) * (v.endsWith("m") ? 1 : 1000);
    }
    bump(d, `kubectl set resources deployment/${d.name}`);
    return [L.ok(`deployment.apps/${d.name} resource requirements updated`)];
  }
  return [L.err(`error: unknown command "set ${what ?? ""}"`), L.dim("try: kubectl set image … · kubectl set resources …")];
}

export function rollout(s: K8sState, args: string[]): Out {
  const [op, ...rest] = args;
  const ns = nsOf(s, rest);
  const d = findDep(s, target(rest) ?? "", ns);
  if (!d) return [L.err(`Error from server (NotFound): deployments.apps "${target(rest) ?? ""}" not found`)];
  if (op === "status") {
    const fresh = podsOf(s, d).filter((p) => p.rev === d.rev);
    const old = podsOf(s, d).filter((p) => p.rev !== d.rev);
    if (!old.length && fresh.length === d.replicas && fresh.every((p) => p.ready)) return [L.ok(`deployment "${d.name}" successfully rolled out`)];
    return [L.out(`Waiting for deployment "${d.name}" rollout to finish: ${fresh.filter((p) => p.ready).length} of ${d.replicas} updated replicas are available...`), ...(old.length ? [L.warn(`(${old.length} old pods are still serving traffic: Kubernetes won't kill them until new ones are Ready)`)] : []), L.red(`error: deployment "${d.name}" exceeded its progress deadline`)];
  }
  if (op === "history") {
    const seen = new Map<number, { image: string; cause: string }>();
    for (const h of d.history) seen.set(h.rev, h);
    return [L.info(`deployment.apps/${d.name}`), L.info("REVISION  CHANGE-CAUSE"), ...[...seen.entries()].sort((a, b) => a[0] - b[0]).map(([r, h]) => (r === d.rev ? L.ok : L.out)(pad(String(r), 10) + `${h.image.replace(ACR + "/", "")}  ·  ${h.cause}`))];
  }
  if (op === "undo") {
    const to = Number(flag(rest, "--to-revision") ?? 0);
    const prev = to ? d.history.find((h) => h.rev === to) : [...d.history].reverse().find((h) => h.rev < d.rev && h.image !== d.image);
    if (!prev) return [L.err("error: no rollout history found to undo to")];
    d.image = prev.image;
    bump(d, `rollback to ${prev.image.replace(ACR + "/", "")}`);
    return [L.ok(`deployment.apps/${d.name} rolled back`)];
  }
  if (op === "restart") { bump(d, "kubectl rollout restart"); return [L.ok(`deployment.apps/${d.name} restarted`)]; }
  return [L.err("try: kubectl rollout status|history|undo|restart deployment/menu-api")];
}
