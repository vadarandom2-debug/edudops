import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import type { Fx } from "./scene";
import { addCommit, files, git, remoteTree, type Files } from "./minigit";
import { INSTALL_URL, PASSWORD, diff, initArgo, liveOf, parse, reconcile, status, sync, tag, type App, type ArgoState } from "./argo";
import { argoScene } from "./argo-scene";

const flag = (args: string[], ...names: string[]) => { const i = args.findIndex((a) => names.includes(a)); return i >= 0 ? args[i + 1] : undefined; };
const ns = (args: string[]) => flag(args, "-n", "--namespace") ?? args.find((a) => a.startsWith("--namespace="))?.slice(12) ?? "default";
const pad = (s: string | number, n: number) => String(s).slice(0, n - 1).padEnd(n);
const ARGO_PODS = ["argocd-application-controller-0", "argocd-applicationset-controller-6b8f9", "argocd-dex-server-5c7d4", "argocd-notifications-controller-7f9c2", "argocd-redis-6d4b8", "argocd-repo-server-79c5d", "argocd-server-58b6f"];
const POD_IDS = ["7d4b9-xkz2p", "7d4b9-m2q8r", "7d4b9-c4v1n", "7d4b9-p9t3w", "7d4b9-h6j2k"];

function kubectl(s: ArgoState, args: string[], raw: string): { out: Line[]; fx?: Fx[] } {
  const [verb, what] = args;
  const n = ns(args);
  if (/argocd-initial-admin-secret/.test(raw)) {
    if (!s.installed) return { out: [L.err('Error from server (NotFound): secrets "argocd-initial-admin-secret" not found')] };
    return { out: [/base64\s+(-d|--decode)/.test(raw) ? L.ok(PASSWORD) : L.out(btoa(PASSWORD)), ...(/base64/.test(raw) ? [] : [L.dim("that's base64. Pipe it through: | base64 -d")])] };
  }
  if (verb === "create" && what === "namespace") {
    if (args[2] !== "argocd") return { out: [L.ok(`namespace/${args[2]} created`)] };
    if (s.nsArgo) return { out: [L.err('Error from server (AlreadyExists): namespaces "argocd" already exists')] };
    s.nsArgo = true;
    return { out: [L.ok("namespace/argocd created")], fx: [{ kind: "burst", at: "argo", color: "#22d3ee" }] };
  }
  if (verb === "port-forward") {
    if (!s.installed) return { out: [L.err('Error from server (NotFound): services "argocd-server" not found')] };
    s.pf = true;
    return { out: [L.out("Forwarding from 127.0.0.1:8080 -> 8080"), L.dim("(keeps running in the background in this lab: the UI is at https://localhost:8080)")] };
  }
  if (verb === "apply") {
    const f = flag(args, "-f") ?? "";
    if (f === INSTALL_URL || /argo-cd.*install\.yaml/.test(f)) {
      if (n !== "argocd") return { out: [L.err("install ArgoCD into its own namespace: kubectl apply -n argocd -f …")] };
      if (!s.nsArgo) return { out: [L.err('Error from server (NotFound): namespaces "argocd" not found'), L.dim("create it first: kubectl create namespace argocd")] };
      s.installed = true;
      return { out: [L.ok("customresourcedefinition.apiextensions.k8s.io/applications.argoproj.io created"), L.ok("customresourcedefinition.apiextensions.k8s.io/appprojects.argoproj.io created"), L.ok("serviceaccount/argocd-application-controller created"), L.dim("… 50 more objects …"), L.ok("deployment.apps/argocd-repo-server created"), L.ok("deployment.apps/argocd-server created"), L.ok("statefulset.apps/argocd-application-controller created")], fx: [{ kind: "burst", at: "argo", color: "#4ade80" }] };
    }
    const y = s.repo.work[f.replace(/^\.\//, "")];
    if (y === undefined) return { out: [L.err(`error: the path "${f}" does not exist`)] };
    const o = parse(y);
    if (!o?.spec) return { out: [L.err("in this lab, kubectl apply is only for ArgoCD Application files: Git + ArgoCD deploy everything else")] };
    if (!s.installed) return { out: [L.err('error: resource mapping not found for kind "Application": ensure CRDs are installed first')] };
    if (n !== "argocd") return { out: [L.err("Applications live in the argocd namespace: kubectl apply -n argocd -f " + f)] };
    const existed = !!s.apps[o.name];
    s.apps[o.name] = { ...(s.apps[o.name] ?? { history: [], lastOp: [] }), ...o.spec };
    const out = [L.ok(`application.argoproj.io/${o.name} ${existed ? "configured" : "created"}`)];
    if (!o.spec.auto) out.push(L.dim(`no syncPolicy: ArgoCD will show the diff and wait for you → argocd app list`));
    return { out: [...out, ...reconcile(s)], fx: [{ kind: "travel", from: "argo", to: `app:${o.name}`, color: "#22d3ee" }] };
  }
  if (verb === "get" || verb === "describe") {
    if (n === "argocd" || /argocd/.test(what ?? "")) return { out: s.installed ? [L.dim("NAME                                       READY   STATUS    RESTARTS"), ...ARGO_PODS.map((p) => L.out(`${pad(p, 43)}1/1     Running   0`))] : [L.dim(`No resources found in ${n} namespace.`)] };
    const objs = Object.values(s.live[n] ?? {});
    if (!objs.length) return { out: [L.dim(`No resources found in ${n} namespace.`)] };
    const dep = objs.find((o) => o.kind === "Deployment");
    const bad = dep && !s.acr.includes(tag(dep.image));
    if (verb === "describe") return { out: dep ? [L.out(`Name:   ${dep.name}-${POD_IDS[0]}`), L.out(`Image:  ${dep.image}`), L.out("Events:"), ...(bad ? [L.red(`  Warning  Failed   kubelet  Failed to pull image "${dep.image}": manifest unknown: tag ${tag(dep.image)} not found in rocketpizza.azurecr.io`), L.red("  Warning  BackOff  kubelet  Back-off pulling image")] : [L.ok(`  Normal   Pulled   kubelet  Successfully pulled image "${dep.image}"`), L.ok("  Normal   Started  kubelet  Started container")])] : [L.dim("no pods")] };
    if (/^(pods?|po)$/.test(what ?? "")) {
      if (!dep) return { out: [L.dim(`No resources found in ${n} namespace.`)] };
      return { out: [L.dim("NAME                         READY   STATUS             RESTARTS   IMAGE"), ...Array.from({ length: dep.replicas ?? 1 }, (_, i) => (bad ? L.red : L.out)(`${pad(`${dep.name}-${POD_IDS[i % 5]}`, 29)}${bad ? "0/1     ImagePullBackOff   0        " : "1/1     Running            0        "}  :${tag(dep.image)}`))] };
    }
    return { out: [L.dim("KIND         NAME              DETAIL"), ...objs.map((o) => L.out(`${pad(o.kind, 13)}${pad(o.name, 18)}${o.replicas ? `replicas ${o.replicas} · ${tag(o.image)}` : o.data ?? ""}`))] };
  }
  if (verb === "scale" || (verb === "set" && what === "image")) {
    const dep = s.live[n]?.["Deployment/menu-api"];
    if (!dep) return { out: [L.err(`Error from server (NotFound): deployments.apps "menu-api" not found in ${n}`)] };
    if (verb === "scale") dep.replicas = Number((flag(args, "--replicas") ?? args.find((a) => a.startsWith("--replicas="))?.slice(11)) ?? dep.replicas);
    else dep.image = args.find((a) => a.includes("="))?.split("=")[1] ?? dep.image;
    const out: Line[] = [L.ok(`deployment.apps/menu-api ${verb === "scale" ? "scaled" : "image updated"}`)];
    const app = s.apps[dep.app];
    if (app && !app.selfHeal) out.push(L.warn(`ArgoCD: ${app.name} is now OutOfSync (the cluster no longer matches Git)`));
    out.push(...reconcile(s));
    return { out, fx: app?.selfHeal ? [{ kind: "travel", from: `app:${dep.app}`, to: `obj:${n}:Deployment/menu-api`, color: "#22d3ee" }] : [{ kind: "burst", at: `obj:${n}:Deployment/menu-api`, color: "#fb7185" }] };
  }
  return { out: [L.info("kubectl get pods -n pizza · get all -n pizza · describe pods -n pizza · scale deployment menu-api --replicas=N -n pizza")] };
}

function appTable(s: ArgoState): Line[] {
  const apps = Object.values(s.apps);
  if (!apps.length) return [L.dim("NAME  CLUSTER  NAMESPACE  STATUS  HEALTH"), L.dim("(no applications yet)")];
  return [L.dim("NAME             NAMESPACE       STATUS     HEALTH     SYNCPOLICY"), ...apps.map((a) => { const st = status(s, a); return (st.health === "Degraded" ? L.red : st.sync === "OutOfSync" ? L.warn : L.ok)(`${pad(a.name, 17)}${pad(a.ns, 16)}${pad(st.sync, 11)}${pad(st.health, 11)}${a.auto ? `Auto${a.prune ? "-Prune" : ""}` : "Manual"}`); })];
}

function argocd(s: ArgoState, args: string[]): { out: Line[]; fx?: Fx[] } {
  const [area, verb, name] = args;
  if (area === "admin" && verb === "initial-password") return s.installed ? { out: [L.ok(PASSWORD), L.dim(" This password must be only used for first time login. Change it, then delete the secret.")] } : { out: [L.err("secrets \"argocd-initial-admin-secret\" not found")] };
  if (area === "login") {
    if (!s.installed) return { out: [L.err("dial tcp: connection refused: ArgoCD isn't installed yet")] };
    if (!s.pf) return { out: [L.err("dial tcp 127.0.0.1:8080: connect: connection refused"), L.dim("open a tunnel first: kubectl port-forward svc/argocd-server -n argocd 8080:443")] };
    if (flag(args, "--password") !== PASSWORD) return { out: [L.err("rpc error: code = Unauthenticated desc = Invalid username or password")] };
    s.loggedIn = true;
    return { out: [L.ok("'admin:login' logged in successfully"), L.dim("Context 'localhost:8080' updated")], fx: [{ kind: "burst", at: "argo", color: "#fcd34d" }] };
  }
  if (!s.loggedIn) return { out: [L.err("rpc error: code = Unauthenticated desc = no session information"), L.dim("argocd login localhost:8080 --username admin --password … --insecure")] };
  if (area !== "app") return { out: [L.info("argocd app list|get|diff|sync|set|history|rollback|create")] };
  if (verb === "list") return { out: appTable(s) };
  if (verb === "create") {
    const path = flag(args, "--path"), dns = flag(args, "--dest-namespace");
    if (!name || !path || !dns) return { out: [L.err("usage: argocd app create NAME --repo URL --path apps/menu-api --dest-server https://kubernetes.default.svc --dest-namespace pizza")] };
    s.apps[name] = { name, path, ns: dns, auto: false, selfHeal: false, prune: false, history: [], lastOp: [] };
    return { out: [L.ok(`application '${name}' created`)], fx: [{ kind: "travel", from: "argo", to: `app:${name}`, color: "#22d3ee" }] };
  }
  const app: App | undefined = s.apps[name ?? ""];
  if (!app) return { out: [L.err(`rpc error: code = NotFound desc = applications.argoproj.io "${name ?? ""}" not found`)] };
  switch (verb) {
    case "get": {
      const st = status(s, app);
      const d = diff(s, app);
      const kids = Object.values(s.apps).filter((a) => a.parent === app.name);
      return { out: [
        L.out(`Name:          argocd/${app.name}`), L.out(`Source:        rocket-pizza-gitops · main · ${app.path}`), L.out(`Destination:   in-cluster / ${app.ns}`),
        L.out(`Sync Policy:   ${app.auto ? `Automated${app.prune ? " (Prune)" : ""}${app.selfHeal ? " · selfHeal" : ""}` : "Manual"}`),
        (st.sync === "Synced" ? L.ok : L.warn)(`Sync Status:   ${st.sync}${app.synced ? ` to ${app.synced}` : ""}`), (st.health === "Healthy" ? L.ok : L.red)(`Health Status: ${st.health}`), L.out(""),
        L.dim("KIND          NAME              STATUS      HEALTH"),
        ...liveOf(s, app).map((o) => { const bad = d.find((x) => x.key === `${o.kind}/${o.name}`); const sick = o.kind === "Deployment" && !s.acr.includes(tag(o.image)); return (sick ? L.red : bad ? L.warn : L.out)(`${pad(o.kind, 14)}${pad(o.name, 18)}${pad(bad ? "OutOfSync" : "Synced", 12)}${sick ? "Degraded (ImagePullBackOff)" : o.kind === "Deployment" ? "Healthy" : ""}`); }),
        ...d.filter((x) => x.kind === "missing").map((x) => L.warn(`${pad(x.key.split("/")[0], 14)}${pad(x.key.split("/")[1], 18)}OutOfSync   Missing`)),
        ...kids.map((k) => { const ks = status(s, k); return (ks.health === "Healthy" && ks.sync === "Synced" ? L.out : L.warn)(`${pad("Application", 14)}${pad(k.name, 18)}${pad(ks.sync, 12)}${ks.health}`); }),
        ...(app.lastOp.length ? [L.out(""), L.dim("Last operation (in order):"), ...app.lastOp.map((o) => L.dim("  " + o))] : []),
      ] };
    }
    case "diff": {
      const d = diff(s, app);
      if (!d.length) return { out: [L.dim("(no differences: the cluster matches Git)")] };
      return { out: d.flatMap((x) => [L.info(`===== ${x.key} ======`), ...(x.kind === "missing" ? [L.ok("+ (in Git, not in the cluster)")] : x.kind === "extra" ? [L.red("- (in the cluster, not in Git: will be pruned)")] : [
        ...(x.want!.replicas !== x.have!.replicas ? [L.red(`<   replicas: ${x.have!.replicas}`), L.ok(`>   replicas: ${x.want!.replicas}`)] : []),
        ...(x.want!.image !== x.have!.image ? [L.red(`<   image: ${x.have!.image}`), L.ok(`>   image: ${x.want!.image}`)] : []),
      ])]) };
    }
    case "sync": return { out: sync(s, app, { prune: args.includes("--prune") || undefined }), fx: [{ kind: "travel", from: "git", to: `app:${app.name}`, color: "#a78bfa" }, { kind: "travel", from: `app:${app.name}`, to: `ns:${app.ns}`, color: "#4ade80" }] };
    case "set": {
      const pol = flag(args, "--sync-policy");
      if (!pol && !args.includes("--self-heal") && !args.includes("--auto-prune")) return { out: [L.err("usage: argocd app set NAME --sync-policy automated --self-heal --auto-prune")] };
      if (pol === "none") Object.assign(app, { auto: false, selfHeal: false, prune: false });
      else Object.assign(app, { auto: pol === "automated" || app.auto, selfHeal: args.includes("--self-heal") || app.selfHeal, prune: args.includes("--auto-prune") || app.prune });
      return { out: [L.ok(`✓ ${app.name}: sync policy ${app.auto ? "automated" : "manual"}${app.prune ? " + prune" : ""}${app.selfHeal ? " + self-heal" : ""}`), ...reconcile(s)] };
    }
    case "history": return { out: [L.dim("ID  REVISION  MESSAGE"), ...app.history.map((h) => L.out(`${pad(h.id, 4)}${pad(h.rev, 10)}${h.msg}`))] };
    case "rollback": {
      if (app.auto) return { out: [L.err(`rpc error: code = FailedPrecondition desc = rollback cannot be initiated when auto-sync is enabled`), L.dim("auto-sync would put Git's version straight back. In GitOps you roll back IN GIT: git revert")] };
      const h = app.history.find((x) => x.id === Number(args[3])) ?? app.history[app.history.length - 2];
      if (!h) return { out: [L.err("no earlier revision in history")] };
      app.rolledBack = h.id;
      return { out: [...sync(s, app, { tree: s.repo.commits[h.rev].files, rev: h.rev, why: `Rollback to history ${h.id}` }), L.warn("the cluster now differs from Git (OutOfSync) until Git is fixed too")] };
    }
    default: return { out: [L.info("argocd app get|diff|sync|set|history|rollback NAME")] };
  }
}

function repos(s: ArgoState, args: string[]): Line[] {
  if (args[0] !== "pr") return [L.info("az repos pr create --source-branch BRANCH --target-branch main --title \"…\" · az repos pr update --id N --status completed")];
  if (args[1] === "list") return s.prs.length ? s.prs.map((p) => L.out(`${p.id}  ${p.status.padEnd(10)}${p.source} → main  ${p.title}`)) : [L.dim("no pull requests")];
  if (args[1] === "create") {
    const src = flag(args, "--source-branch", "-s");
    if (!src || !s.repo.remote[src]) return [L.err(`TF401398: The pull request cannot be activated because the source branch '${src ?? ""}' is not on the server.`), L.dim("push it first: git push -u origin BRANCH")];
    const p = { id: 12 + s.prs.length, source: src, title: flag(args, "--title") ?? s.repo.commits[s.repo.remote[src]].msg, status: "active" as const };
    s.prs.push(p);
    return [L.ok(`✓ Pull request ${p.id} created: ${p.title}`), L.dim("reviewers: Leo (required) · build validation: passed"), L.dim(`merge when approved: az repos pr update --id ${p.id} --status completed`)];
  }
  if (args[1] === "update") {
    const p = s.prs.find((x) => x.id === Number(flag(args, "--id")));
    if (!p || flag(args, "--status") !== "completed") return [L.err("usage: az repos pr update --id N --status completed")];
    if (p.status === "completed") return [L.err(`pull request ${p.id} is already completed`)];
    const g = s.repo, srcTip = g.commits[g.remote[p.source]];
    let base = srcTip; while (base.parent && !isOn(g, base.id)) base = g.commits[base.parent];
    const merged: Files = { ...remoteTree(g) };
    for (const [f, v] of Object.entries(srcTip.files)) if (base.files[f] !== v) merged[f] = v;
    const c = addCommit(g, `Merged PR ${p.id}: ${p.title}`, merged, "leo", g.remote.main);
    g.remote.main = c.id;
    p.status = "completed";
    return [L.ok(`✓ Leo approved · PR ${p.id} completed → main is now ${c.id}`), ...reconcile(s)];
  }
  return [L.info("az repos pr create|update|list")];
}
const isOn = (g: ArgoState["repo"], id: string) => { for (let c = g.commits[g.remote.main]; c; c = c.parent ? g.commits[c.parent] : (undefined as never)) if (c.id === id) return true; return false; };

export function runArgo(prev: ArgoState, line: string): RunResult<ArgoState> {
  const s: ArgoState = structuredClone(prev);
  const toks = tokenize(line.trim());
  const [cmd, ...args] = toks;
  if (!cmd) return { state: prev, out: [] };
  if (cmd === "clear") return { state: prev, out: [], clear: true };
  if (cmd === "help") return { state: prev, out: [
    L.info("files    ls [DIR] · cat FILE · sed -i 's/old/new/' FILE"),
    L.info("git      status · diff · add · rm FILE · commit -m \"msg\" · push · log --oneline · revert HEAD · switch -c BRANCH"),
    L.info("kubectl  create namespace · apply -n argocd -f FILE · get pods -n NS · describe pods -n NS · scale deployment menu-api --replicas=N -n pizza · port-forward"),
    L.info("argocd   admin initial-password -n argocd · login · app list|get|diff|sync|set|history|rollback NAME"),
    L.info("az repos pr create --source-branch B --target-branch main --title \"…\" · az repos pr update --id N --status completed"),
  ] };
  if (cmd === "kubectl") return { state: s, ...kubectl(s, args, line) };
  if (cmd === "argocd") return { state: s, ...argocd(s, args) };
  if (cmd === "az" && args[0] === "repos") return { state: s, out: repos(s, args.slice(1)) };
  if (cmd === "cd") return { state: prev, out: [L.dim("already in ~/rocket-pizza-gitops")] };
  if (cmd === "git") {
    const res = git(s.repo, args, "you");
    const out = [...res.out];
    const fx: Fx[] = [];
    if (res.pushed === "main") {
      fx.push({ kind: "travel", from: "local", to: "git", color: "#f59e0b" });
      const auto = Object.values(s.apps).some((a) => a.auto);
      const r = reconcile(s);
      out.push(...r);
      if (!r.length && Object.keys(s.apps).length && !auto) out.push(L.dim("Git changed. With a manual sync policy ArgoCD just marks the app OutOfSync → argocd app diff"));
      if (r.length) fx.push({ kind: "travel", from: "git", to: "argo", color: "#a78bfa" });
    }
    return { state: s, out, fx };
  }
  const f = files(s.repo, toks, "rocket-pizza-gitops");
  return f ? { state: s, out: f } : { state: prev, out: [L.err(`${cmd}: command not found · type help`)] };
}

export const argoEngine: LabEngine<ArgoState> = {
  init: initArgo,
  run: runArgo,
  prompt: (s) => `you@laptop:~/rocket-pizza-gitops (${s.repo.head})$`,
  scene: argoScene,
  words: ["ls", "cat", "sed", "-i", "argocd/menu-api.yaml", "argocd/root.yaml", "apps/menu-api/deployment.yaml", "apps/menu-api/db-migrate.yaml", "apps/menu-api/promo-cronjob.yaml", "envs/prod/deployment.yaml",
    "git", "status", "diff", "add", "-A", "rm", "commit", "-m", "-am", "push", "-u", "origin", "log", "--oneline", "revert", "HEAD", "switch", "-c",
    "kubectl", "create", "namespace", "argocd", "apply", "-n", "-f", INSTALL_URL, "get", "pods", "all", "describe", "pizza", "scale", "deployment", "menu-api", "--replicas=1", "port-forward", "svc/argocd-server", "8080:443",
    "argocd", "admin", "initial-password", "login", "localhost:8080", "--username", "admin", "--password", "--insecure", "app", "list", "get", "sync", "set", "--sync-policy", "automated", "--self-heal", "--auto-prune", "history", "rollback", "--prune",
    "az", "repos", "pr", "update", "--source-branch", "--target-branch", "main", "--title", "--id", "--status", "completed", "help", "clear"],
};
