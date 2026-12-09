import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import type { Fx } from "./scene";
import { apply, describe, get, logs, rollout, setCmd } from "./k8s-kubectl";
import { k8sScene } from "./k8s-scene";
import { ACR, findDep, findSvc, initK8s, key, readyPods, reconcile, type K8sState } from "./k8s";

type Out = Line[];
const pad = (v: string, n: number) => (v.length >= n ? v + "  " : v.padEnd(n));
const flag = (args: string[], name: string) => { const i = args.findIndex((a) => a === name || a.startsWith(name + "=")); if (i < 0) return undefined; return args[i].includes("=") ? args[i].split("=").slice(1).join("=") : args[i + 1]; };
const nsOf = (s: K8sState, args: string[]) => flag(args, "-n") ?? flag(args, "--namespace") ?? s.ns;
const depName = (args: string[]) => { const pos = args.filter((a) => !a.startsWith("-")); const i = pos.findIndex((a) => /^(deployment|deploy)(\/|$)/.test(a)); return i < 0 ? undefined : pos[i].split("/")[1] ?? pos[i + 1]; };

function kubectl(s: K8sState, args: string[]): Out {
  const [verb, ...rest] = args;
  const ns = nsOf(s, rest);
  switch (verb) {
    case undefined: case "help": return [L.out("kubectl controls the Kubernetes cluster manager."), L.dim("get · describe · logs · apply -f · create · delete · set · scale · autoscale · rollout · port-forward · top · config")];
    case "version": return [L.out("Client Version: v1.31.2"), L.out("Server Version: v1.31.2 (AKS)")];
    case "cluster-info": return [L.ok("Kubernetes control plane is running at https://rocket-aks-dns-4f1e.hcp.westeurope.azmk8s.io:443"), L.out("CoreDNS is running at …/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy")];
    case "get": return get(s, rest);
    case "describe": return describe(s, rest);
    case "logs": return logs(s, rest);
    case "apply": return apply(s, rest);
    case "set": return setCmd(s, rest);
    case "rollout": return rollout(s, rest);
    case "create": {
      const [what, name] = rest;
      if (what === "namespace" || what === "ns") {
        if (!name) return [L.err("error: exactly one NAME is required")];
        if (s.namespaces.includes(name)) return [L.err(`Error from server (AlreadyExists): namespaces "${name}" already exists`)];
        s.namespaces.push(name);
        return [L.ok(`namespace/${name} created`)];
      }
      if (what === "secret" && name === "generic") {
        const sname = rest[2];
        const lits = rest.filter((a) => a.startsWith("--from-literal=")).map((a) => a.slice(15).split("="));
        if (!sname || !lits.length) return [L.err("usage: kubectl create secret generic NAME --from-literal=KEY=VALUE")];
        if (s.secrets[key(ns, sname)]) return [L.err(`Error from server (AlreadyExists): secrets "${sname}" already exists`)];
        s.secrets[key(ns, sname)] = Object.fromEntries(lits.map(([k, ...v]) => [k, v.join("=")]));
        return [L.ok(`secret/${sname} created`)];
      }
      return [L.err(`this lab supports: kubectl create namespace NAME · kubectl create secret generic NAME --from-literal=K=V`)];
    }
    case "delete": {
      const [what, name] = rest.filter((a) => !a.startsWith("-") && a !== ns);
      const [k, n] = what?.includes("/") ? what.split("/") : [what, name];
      if (k === "pod" || k === "pods" || k === "po") {
        const p = s.pods.find((x) => x.ns === ns && (x.name === n || (n && n.length >= 5 && x.name.startsWith(n))));
        if (!p) return [L.err(`Error from server (NotFound): pods "${n ?? ""}" not found`)];
        s.pods = s.pods.filter((x) => x !== p);
        s.ev.push({ kind: "kill", a: `pod:${p.name}` });
        return [L.out(`pod "${p.name}" deleted`)];
      }
      if (k === "deployment" || k === "deploy") { s.deps = s.deps.filter((d) => !(d.name === n && d.ns === ns)); return [L.out(`deployment.apps "${n}" deleted`)]; }
      if (k === "hpa") { s.hpa = undefined; return [L.out(`horizontalpodautoscaler.autoscaling "${n}" deleted`)]; }
      return [L.err("this lab supports: kubectl delete pod NAME · deployment NAME · hpa NAME")];
    }
    case "config": {
      const [op] = rest;
      if (op === "set-context") {
        const n = flag(rest, "--namespace");
        if (!rest.includes("--current") || !n) return [L.err("usage: kubectl config set-context --current --namespace=pizza")];
        s.ns = n;
        return [L.ok(`Context "rocket-aks" modified.`), ...(s.namespaces.includes(n) ? [] : [L.warn(`(heads-up: namespace "${n}" doesn't exist yet)`)])];
      }
      if (op === "current-context") return [L.out("rocket-aks")];
      if (op === "get-contexts" || op === "view") return [L.info("CURRENT   NAME         CLUSTER      NAMESPACE"), L.out(`*         rocket-aks   rocket-aks   ${s.ns}`)];
      return [L.err("try: kubectl config get-contexts · set-context --current --namespace=pizza")];
    }
    case "scale": {
      const d = findDep(s, depName(rest) ?? "", ns);
      const n = Number(flag(rest, "--replicas"));
      if (!d) return [L.err(`Error from server (NotFound): deployments.apps "${depName(rest) ?? ""}" not found`)];
      if (!Number.isInteger(n) || n < 0) return [L.err("error: --replicas=COUNT is required")];
      d.replicas = n;
      return [L.ok(`deployment.apps/${d.name} scaled`), ...(s.hpa ? [L.warn("⚠ an HPA owns this deployment's replica count and will change it back")] : [])];
    }
    case "autoscale": {
      const d = findDep(s, depName(rest) ?? "", ns);
      if (!d) return [L.err(`Error from server (NotFound): deployments.apps "${depName(rest) ?? ""}" not found`)];
      const min = Number(flag(rest, "--min") ?? 1), max = Number(flag(rest, "--max")), cpu = Number(flag(rest, "--cpu-percent") ?? 80);
      if (!max) return [L.err("error: --max=MAXPODS is required")];
      s.hpa = { dep: d.name, ns, min, max, target: cpu, seen: s.clock };
      return [L.ok(`horizontalpodautoscaler.autoscaling/${d.name} autoscaled`)];
    }
    case "port-forward": {
      const t = rest.find((a) => a.startsWith("svc/") || a.startsWith("service/"));
      const m = rest.find((a) => /^\d+:\d+$/.test(a));
      if (!t || !m) return [L.err("usage: kubectl port-forward svc/menu-api 8080:80")];
      const x = findSvc(s, t.split("/")[1], ns);
      if (!x) return [L.err(`Error from server (NotFound): services "${t.split("/")[1]}" not found`)];
      if (!readyPods(s, x.ns, x.app).length) return [L.err("error: unable to forward port because pod is not running. Current status=Pending"), L.dim("no READY pod behind this Service")];
      const [local] = m.split(":");
      s.pf = { port: Number(local), svc: x.name };
      return [L.out(`Forwarding from 127.0.0.1:${local} -> ${x.target}`), L.out(`Forwarding from [::1]:${local} -> ${x.target}`), L.dim("(in a real terminal this keeps running; the lab keeps it open in the background for you)")];
    }
    case "top": {
      if (rest[0] === "nodes" || rest[0] === "node") return [L.info(pad("NAME", 34) + pad("CPU(cores)", 12) + "CPU%"), ...s.nodes.map((n) => L.out(pad(n.name, 34) + pad(`${Math.round(n.sys * 0.6 + s.pods.filter((p) => p.node === n.name).length * (s.load ? 420 : 60))}m`, 12) + `${Math.min(99, Math.round(((n.sys * 0.6 + s.pods.filter((p) => p.node === n.name).length * (s.load ? 420 : 60)) / n.alloc) * 100))}%`))];
      const ps = s.pods.filter((p) => p.ns === ns && p.phase === "Running");
      const per = s.load ? Math.round(5.4 * 500 / Math.max(1, ps.length)) : 30;
      return [L.info(pad("NAME", 36) + pad("CPU(cores)", 12) + "MEMORY(bytes)"), ...ps.map((p) => { const d = findDep(s, p.dep, p.ns)!; return L.out(pad(p.name, 36) + pad(`${d.sts ? 8 : per}m`, 12) + `${d.sts ? 12 : s.cms[key(d.ns, "menu-config")]?.MENU_CACHE === "on" ? 180 : 88}Mi`); })];
    }
    default: return [L.err(`error: unknown command "${verb}" for "kubectl"`), L.dim("type `help` for the commands this lab knows")];
  }
}

const REDIS = (tag: string) => `bitnami/redis:${tag}`;
function helm(s: K8sState, args: string[]): Out {
  const [op, ...rest] = args;
  const ns = nsOf(s, rest);
  const pos = rest.filter((a, i) => !a.startsWith("-") && !(rest[i - 1] ?? "").match(/^(-n|--namespace|--set)$/));
  const sets = rest.flatMap((a, i) => (a === "--set" ? (rest[i + 1] ?? "").split(",") : a.startsWith("--set=") ? a.slice(6).split(",") : []));
  const tagSet = sets.find((x) => x.startsWith("image.tag="))?.split("=")[1];
  const rel = (n: string) => s.rels.find((r) => r.name === n && r.ns === ns);
  const sts = (n: string) => findDep(s, `${n}-redis-master`, ns);
  switch (op) {
    case "version": return [L.out('version.BuildInfo{Version:"v3.16.3"}')];
    case "repo": {
      if (rest[0] === "add") { if (!pos[1] || !pos[2]) return [L.err("usage: helm repo add bitnami https://charts.bitnami.com/bitnami")]; if (!s.repos.includes(pos[1])) s.repos.push(pos[1]); return [L.ok(`"${pos[1]}" has been added to your repositories`)]; }
      if (rest[0] === "update") return [L.out("Hang tight while we grab the latest from your chart repositories..."), L.ok(`...Successfully got an update from the "bitnami" chart repository`), L.out("Update Complete. ⎈Happy Helming!⎈")];
      if (rest[0] === "list") return [L.info("NAME     URL"), ...s.repos.map((r) => L.out(`${r}  https://charts.bitnami.com/${r}`))];
      return [L.err("try: helm repo add · update · list")];
    }
    case "install": case "upgrade": {
      const [name, chart] = pos;
      if (!name || !chart) return [L.err(`usage: helm ${op} cache bitnami/redis --set architecture=standalone`)];
      if (!chart.startsWith("bitnami/")) return [L.err(`Error: INSTALLATION FAILED: repo ${chart.split("/")[0]} not found`)];
      if (!s.repos.includes("bitnami")) return [L.err('Error: INSTALLATION FAILED: repo bitnami not found'), L.dim("hint: helm repo add bitnami https://charts.bitnami.com/bitnami")];
      if (chart !== "bitnami/redis") return [L.err(`Error: chart "${chart.split("/")[1]}" not found in bitnami index`)];
      const existing = rel(name);
      if (op === "install" && existing) return [L.err(`Error: INSTALLATION FAILED: cannot re-use a name that is still in use`)];
      if (op === "upgrade" && !existing) return [L.err(`Error: UPGRADE FAILED: "${name}" has no deployed releases`)];
      const tag = tagSet ?? existing?.history[existing.history.length - 1].tag ?? "7.4.1";
      if (!s.namespaces.includes(ns)) return [L.err(`Error: create: failed to create: namespaces "${ns}" not found`)];
      let d = sts(name);
      if (!d) { d = { name: `${name}-redis-master`, ns, image: REDIS(tag), replicas: 1, rev: 1, history: [{ rev: 1, image: REDIS(tag), cause: "helm" }], cpu: 100, mem: 64, limMem: 512, cms: [], secrets: [], sts: true, chart: "redis-20.3.0" }; s.deps.push(d); }
      else { d.image = REDIS(tag); d.rev++; d.history.push({ rev: d.rev, image: d.image, cause: "helm upgrade" }); }
      const r = existing ?? { name, ns, chart: "redis-20.3.0", rev: 0, history: [] };
      if (!existing) s.rels.push(r);
      r.history.forEach((h) => { if (h.status === "deployed") h.status = "superseded"; });
      r.rev++;
      r.history.push({ rev: r.rev, tag, status: "deployed", desc: op === "install" ? "Install complete" : "Upgrade complete" });
      s.ev.push({ kind: "helm", a: `pod:${name}-redis-master-0` });
      return [L.ok(`${op === "install" ? "NAME" : `Release "${name}" has been upgraded. Happy Helming!\nNAME`}: ${name}`), L.out(`NAMESPACE: ${ns}`), L.out(`STATUS: deployed`), L.out(`REVISION: ${r.rev}`), L.out(`CHART: redis-20.3.0 (app ${tag})`), L.dim(`one chart + your --set values → a StatefulSet, Services, ConfigMaps, a Secret… all labelled as release "${name}"`)];
    }
    case "list": case "ls": return [L.info(pad("NAME", 8) + pad("NAMESPACE", 11) + pad("REVISION", 10) + pad("STATUS", 10) + pad("CHART", 14) + "APP VERSION"), ...s.rels.filter((r) => rest.includes("-A") || r.ns === ns).map((r) => { const h = r.history[r.history.length - 1]; return L.out(pad(r.name, 8) + pad(r.ns, 11) + pad(String(r.rev), 10) + pad(h.status, 10) + pad(r.chart, 14) + h.tag); })];
    case "status": { const r = rel(pos[0] ?? ""); if (!r) return [L.err(`Error: release: not found`)]; const d = sts(r.name); const ok = !!d && readyPods(s, ns, d.name).length > 0; return [L.out(`NAME: ${r.name}`), L.out(`STATUS: deployed · REVISION: ${r.rev}`), (ok ? L.ok : L.red)(`pods: ${ok ? "1/1 ready" : "0/1 ready (check kubectl get pods)"}`)]; }
    case "history": { const r = rel(pos[0] ?? ""); if (!r) return [L.err(`Error: release: not found`)]; return [L.info(pad("REVISION", 10) + pad("STATUS", 12) + pad("APP VERSION", 13) + "DESCRIPTION"), ...r.history.map((h) => (h.status === "deployed" ? L.ok : L.out)(pad(String(h.rev), 10) + pad(h.status, 12) + pad(h.tag, 13) + h.desc))]; }
    case "rollback": {
      const r = rel(pos[0] ?? "");
      if (!r) return [L.err("Error: release: not found")];
      const to = Number(pos[1] ?? r.rev - 1);
      const h = r.history.find((x) => x.rev === to);
      if (!h) return [L.err(`Error: release has no ${to} version`)];
      r.history.forEach((x) => { if (x.status === "deployed") x.status = "superseded"; });
      r.rev++;
      r.history.push({ rev: r.rev, tag: h.tag, status: "deployed", desc: `Rollback to ${to}` });
      const d = sts(r.name)!;
      d.image = REDIS(h.tag); d.rev++; d.history.push({ rev: d.rev, image: d.image, cause: `helm rollback ${to}` });
      s.ev.push({ kind: "helm", a: `pod:${r.name}-redis-master-0` });
      return [L.ok("Rollback was a success! Happy Helming!")];
    }
    case "uninstall": { const r = rel(pos[0] ?? ""); if (!r) return [L.err("Error: uninstall: Release not loaded: not found")]; s.rels = s.rels.filter((x) => x !== r); s.deps = s.deps.filter((d) => d.name !== `${r.name}-redis-master`); return [L.out(`release "${r.name}" uninstalled`)]; }
    default: return [L.err(`Error: unknown command "${op ?? ""}" for "helm"`), L.dim("try: helm repo add · install · list · upgrade · history · rollback · uninstall")];
  }
}

function shell(s: K8sState, toks: string[], stdin?: string): Out {
  const [cmd, ...args] = toks;
  switch (cmd) {
    case "help": return [
      L.info("kubectl  get pods|nodes|deploy|svc|endpoints|cm|secrets|hpa|ns [-A] [-o wide] · describe pod|deploy|svc|node NAME · logs POD|deploy/NAME"),
      L.info("         apply -f FILE · create namespace|secret generic · delete pod NAME · config set-context --current --namespace=NS"),
      L.info("         set image|resources · scale · autoscale · rollout status|history|undo|restart · port-forward svc/NAME 8080:80 · top pods|nodes"),
      L.info("helm     repo add · install · list · upgrade · history · rollback"),
      L.info("files    ls · cat FILE · sed -i 's/old/new/' FILE · curl localhost:8080/menu · echo … | base64 -d · clear"),
    ];
    case "ls": return [L.out(Object.keys(s.files).sort().join("  "))];
    case "cat": { const t = s.files[args[0] ?? ""]; return t === undefined ? [L.err(`cat: ${args[0] ?? ""}: No such file or directory`)] : t.trimEnd().split("\n").map(L.out); }
    case "echo": return [L.out(args.join(" "))];
    case "base64": { if (!args.includes("-d") && !args.includes("--decode")) return [L.out(btoa(stdin ?? ""))]; try { return [L.warn(atob((stdin ?? "").trim()))]; } catch { return [L.err("base64: invalid input")]; } }
    case "sed": {
      const [expr, f] = args.filter((a) => a !== "-i");
      const m = expr?.match(/^s(.)(.*?)\1(.*?)\1(g?)$/);
      if (!args.includes("-i") || !m || !f) return [L.err("usage: sed -i 's/OLD/NEW/' FILE")];
      if (s.files[f] === undefined) return [L.err(`sed: can't read ${f}: No such file or directory`)];
      const before = s.files[f];
      s.files[f] = m[4] ? before.split(m[2]).join(m[3]) : before.replace(m[2], () => m[3]);
      return before === s.files[f] ? [L.dim(`(no line in ${f} matched '${m[2]}')`)] : [];
    }
    case "curl": {
      const m = (args.find((a) => !a.startsWith("-")) ?? "").match(/^(?:https?:\/\/)?localhost:(\d+)(\/\S*)?$/);
      if (!m) return [L.err("curl: try curl localhost:8080/menu (after kubectl port-forward)")];
      if (!s.pf || s.pf.port !== Number(m[1])) return [L.red(`curl: (7) Failed to connect to localhost port ${m[1]}: Connection refused`), L.dim("nothing forwards that port yet: kubectl port-forward svc/menu-api 8080:80")];
      const x = findSvc(s, s.pf.svc, s.ns) ?? s.svcs[0];
      const r = x ? readyPods(s, x.ns, x.app) : [];
      if (!r.length) return [L.red("curl: (52) Empty reply from server"), L.dim("the Service has no READY pods behind it")];
      const pick = r[s.clock % r.length];
      s.ev.push({ kind: "traffic", a: "svc", b: `pod:${pick.name}` });
      if ((m[2] ?? "/").startsWith("/health")) return [L.out('{"status":"ok"}')];
      return [L.ok(`{"menu":["margherita","pepperoni","rocket special"],"servedBy":"${pick.name}"}`)];
    }
    case "kubectl": case "k": return kubectl(s, args);
    case "helm": return helm(s, args);
    case "az": return args[0] === "aks" && args[1] === "get-credentials" ? [L.ok('Merged "rocket-aks" as current context in /home/you/.kube/config')] : [L.err("this lab is already connected to rocket-aks (az aks get-credentials was done for you)")];
    default: return [L.err(`${cmd}: command not found`), L.dim("type `help` to see what this Cloud Shell has")];
  }
}

export function runK8s(prev: K8sState, line: string): RunResult<K8sState> {
  const s = structuredClone(prev);
  s.ev = [];
  const raw = line.trim();
  if (!raw) return { state: s, out: [] };
  if (raw === "clear") return { state: s, out: [], clear: true };
  s.clock++;
  reconcile(s, true);
  s.ev = [];
  const segs: string[][] = [[]];
  for (const t of tokenize(raw)) { if (t === "|") segs.push([]); else segs[segs.length - 1].push(t); }
  let out: Out = [], stdin: string | undefined;
  for (const seg of segs) {
    out = shell(s, seg, stdin);
    if (out.some((l) => l.t === "err")) break;
    stdin = out.map((l) => l.s).join("\n");
  }
  reconcile(s, false);
  return { state: s, out };
}

export const k8sEngine: LabEngine<K8sState> = {
  init: initK8s,
  run: (prev, line) => {
    const res = runK8s(prev, line);
    const fx: Fx[] = [];
    for (const e of res.state.ev) {
      if (e.kind === "spawn" || e.kind === "helm") fx.push({ kind: "travel", from: "cp:api", to: e.a, color: "#4ade80" });
      if (e.kind === "kill") fx.push({ kind: "burst", at: "cp:api", color: "#fb7185" });
      if (e.kind === "traffic" && e.b) fx.push({ kind: "travel", from: "svc", to: e.b, color: "#22d3ee" });
      if (e.kind === "node") fx.push({ kind: "burst", at: e.a, color: "#fcd34d" });
    }
    return { ...res, fx };
  },
  prompt: (s) => `you@cloudshell:~/menu-api (rocket-aks:${s.ns})$`,
  scene: k8sScene,
  words: ["kubectl", "get", "pods", "nodes", "deploy", "svc", "endpoints", "cm", "secrets", "hpa", "ns", "all", "-A", "-o", "wide", "yaml", "describe", "pod", "logs", "deploy/menu-api", "deployment/menu-api", "apply", "-f", "deployment.yaml", "configmap.yaml", "service.yaml", "hpa.yaml", "create", "namespace", "pizza", "secret", "generic", "db-secret", "--from-literal=DB_PASSWORD=pizza", "delete", "config", "set-context", "--current", "--namespace=pizza", "set", "image", `menu-api=${ACR}/menu-api:1.1`, "resources", "--limits=memory=256Mi", "scale", "--replicas=3", "autoscale", "--cpu-percent=60", "--min=3", "--max=10", "rollout", "status", "history", "undo", "restart", "port-forward", "svc/menu-api", "8080:80", "top", "helm", "repo", "add", "bitnami", "https://charts.bitnami.com/bitnami", "install", "cache", "bitnami/redis", "list", "upgrade", "rollback", "curl", "localhost:8080/menu", "cat", "sed", "-i", "help", "clear"],
};

