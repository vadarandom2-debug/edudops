import { L, type Line } from "./types";
import { newRepo, remoteTree, type Files, type MiniGit } from "./minigit";

/** Git Is the Boss: ArgoCD on Rocket Pizza's AKS cluster */
export type Obj = { kind: string; name: string; replicas?: number; image?: string; data?: string; hook?: string; wave: number; spec?: AppSpec };
export type Live = Obj & { app: string };
export type AppSpec = { name: string; path: string; ns: string; auto: boolean; selfHeal: boolean; prune: boolean };
export type App = AppSpec & { synced?: string; history: { id: number; rev: string; msg: string }[]; lastOp: string[]; parent?: string; rolledBack?: number };
export type PR = { id: number; source: string; title: string; status: "active" | "completed" };
export type ArgoState = {
  repo: MiniGit;
  nsArgo: boolean; installed: boolean; pf: boolean; loggedIn: boolean;
  apps: Record<string, App>;
  /** namespace → "Kind/name" → live object */
  live: Record<string, Record<string, Live>>;
  acr: string[];
  prs: PR[];
};

export const PASSWORD = "R0cketPizza-7Qz";
export const IMG = "rocketpizza.azurecr.io/menu-api";
export const INSTALL_URL = "https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml";

export const deployYaml = (name: string, replicas: number, tag: string) => [
  "apiVersion: apps/v1", "kind: Deployment", "metadata:", `  name: ${name}`, "spec:", `  replicas: ${replicas}`, "  template:", "    spec:", "      containers:", `        - name: ${name}`, `          image: ${IMG}:${tag}`, "",
].join("\n");

export const appYaml = (name: string, path: string, ns: string, auto: boolean) => [
  "apiVersion: argoproj.io/v1alpha1", "kind: Application", "metadata:", `  name: ${name}`, "  namespace: argocd", "spec:", "  project: default",
  "  source:                      # WHERE the truth lives", "    repoURL: https://dev.azure.com/rocketpizza/_git/rocket-pizza-gitops", "    targetRevision: main", `    path: ${path}`,
  "  destination:                 # WHERE it should run", "    server: https://kubernetes.default.svc", `    namespace: ${ns}`,
  ...(auto ? ["  syncPolicy:", "    automated:", "      prune: true", "      selfHeal: true", "    syncOptions:", "      - CreateNamespace=true"] : ["  # no syncPolicy yet: ArgoCD only reports drift, you press sync"]), "",
].join("\n");

export const MIGRATE_JOB = [
  "apiVersion: batch/v1", "kind: Job", "metadata:", "  name: db-migrate", "  annotations:",
  "    argocd.argoproj.io/hook: PreSync                 # run BEFORE anything else changes", "    argocd.argoproj.io/hook-delete-policy: BeforeHookCreation",
  "spec:", "  template:", "    spec:", "      restartPolicy: Never", "      containers:", "        - name: migrate", `          image: ${IMG}:1.5.1`, '          command: ["npm", "run", "migrate"]   # adds the loyalty_points column', "",
].join("\n");

export function initArgo(): ArgoState {
  const files: Files = {
    "README.md": "# rocket-pizza-gitops\nThe desired state of every Rocket Pizza app. ArgoCD watches this repo; nobody runs kubectl apply by hand.\n",
    "argocd/menu-api.yaml": appYaml("menu-api", "apps/menu-api", "pizza", false),
    "apps/menu-api/deployment.yaml": deployYaml("menu-api", 2, "1.4.0"),
    "apps/menu-api/service.yaml": ["apiVersion: v1", "kind: Service", "metadata:", "  name: menu-api", "spec:", "  selector:", "    app: menu-api", "  ports:", "    - port: 80", "      targetPort: 8080", ""].join("\n"),
    "apps/menu-api/configmap.yaml": ["apiVersion: v1", "kind: ConfigMap", "metadata:", "  name: menu-config", "  annotations:", '    argocd.argoproj.io/sync-wave: "-1"     # config first, then the app', "data:", '  OVEN_TEMP: "250"', ""].join("\n"),
    "apps/menu-api/promo-cronjob.yaml": ["apiVersion: batch/v1", "kind: CronJob", "metadata:", "  name: halloween-promo", "spec:", '  schedule: "0 18 * * *"   # it is December…', ""].join("\n"),
  };
  return { repo: newRepo(files, "init: menu-api desired state", "priya"), nsArgo: false, installed: false, pf: false, loggedIn: false, apps: {}, live: {}, acr: ["1.3.2", "1.4.0", "1.5.1"], prs: [] };
}

// ── reading manifests ────────────────────────────────
export function parse(y: string): Obj | null {
  const kind = /^kind:\s*(\S+)/m.exec(y)?.[1];
  const name = /metadata:\s*\n\s+name:\s*(\S+)/.exec(y)?.[1];
  if (!kind || !name) return null;
  const o: Obj = { kind, name, wave: Number(/sync-wave:\s*"?(-?\d+)/.exec(y)?.[1] ?? 0) };
  const rep = /replicas:\s*(\d+)/.exec(y)?.[1];
  if (rep) o.replicas = Number(rep);
  const img = /image:\s*(\S+)/.exec(y)?.[1];
  if (img) o.image = img;
  const data = /^data:\n([\s\S]*)$/m.exec(y)?.[1];
  if (data) o.data = data.trim();
  const hook = /argocd\.argoproj\.io\/hook:\s*(\S+)/.exec(y)?.[1];
  if (hook) o.hook = hook;
  if (kind === "Application") {
    o.spec = { name, path: /path:\s*(\S+)/.exec(y)?.[1] ?? "", ns: /destination:[\s\S]*?namespace:\s*(\S+)/.exec(y)?.[1] ?? "default", auto: /automated:/.test(y), selfHeal: /selfHeal:\s*true/.test(y), prune: /prune:\s*true/.test(y) };
  }
  return o;
}

const key = (o: Obj) => `${o.kind}/${o.name}`;
export const tag = (img?: string) => img?.split(":")[1] ?? "";

export function desired(tree: Files, app: AppSpec): Obj[] {
  return Object.entries(tree).filter(([f]) => f.startsWith(app.path + "/") && !f.slice(app.path.length + 1).includes("/") && /\.ya?ml$/.test(f)).map(([, y]) => parse(y)).filter((o): o is Obj => !!o);
}

const same = (a: Obj, b: Obj) => a.replicas === b.replicas && a.image === b.image && a.data === b.data;
export const liveOf = (s: ArgoState, app: App) => Object.values(s.live[app.ns] ?? {}).filter((o) => o.app === app.name);

export type Diff = { key: string; kind: "missing" | "changed" | "extra"; want?: Obj; have?: Live };
export function diff(s: ArgoState, app: App, tree = remoteTree(s.repo)): Diff[] {
  const want = desired(tree, app).filter((o) => !o.hook);
  const out: Diff[] = [];
  for (const o of want) {
    if (o.kind === "Application") { if (!s.apps[o.name]) out.push({ key: key(o), kind: "missing", want: o }); continue; }
    const have = s.live[app.ns]?.[key(o)];
    if (!have) out.push({ key: key(o), kind: "missing", want: o });
    else if (!same(o, have)) out.push({ key: key(o), kind: "changed", want: o, have });
  }
  for (const have of liveOf(s, app)) if (!want.some((o) => key(o) === key(have))) out.push({ key: key(have), kind: "extra", have });
  return out;
}

export function status(s: ArgoState, app: App): { sync: "Synced" | "OutOfSync"; health: "Healthy" | "Degraded" | "Missing" | "Progressing" } {
  const d = diff(s, app);
  const live = liveOf(s, app);
  const kids = Object.values(s.apps).filter((a) => a.parent === app.name);
  let health: "Healthy" | "Degraded" | "Missing" | "Progressing" = !live.length && !kids.length ? "Missing" : "Healthy";
  if (live.some((o) => o.kind === "Deployment" && !s.acr.includes(tag(o.image)))) health = "Degraded";
  if (kids.some((k) => status(s, k).health === "Degraded")) health = "Degraded";
  return { sync: d.length ? "OutOfSync" : "Synced", health };
}

// ── syncing ──────────────────────────────────────────
const ORDER = ["Namespace", "ConfigMap", "Secret", "Service", "Deployment", "CronJob", "Job", "Application"];

/** Apply Git (or an older revision) to the cluster, ArgoCD-style: PreSync hooks, then waves, then prune. */
export function sync(s: ArgoState, app: App, opts: { prune?: boolean; tree?: Files; rev?: string; why?: string } = {}): Line[] {
  const rev = opts.rev ?? s.repo.remote.main;
  const tree = opts.tree ?? remoteTree(s.repo);
  const all = desired(tree, app);
  const ops: string[] = [];
  for (const h of all.filter((o) => o.hook === "PreSync")) ops.push(`PreSync  ${h.kind}/${h.name}  hook  Succeeded  ✓ migration done`);
  s.live[app.ns] ??= {};
  const want = all.filter((o) => !o.hook).sort((a, b) => a.wave - b.wave || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  for (const o of want) {
    if (o.kind === "Application" && o.spec) {
      const existed = !!s.apps[o.name];
      if (!existed) s.apps[o.name] = { ...o.spec, history: [], lastOp: [], parent: app.name };
      ops.push(`Sync     wave ${o.wave}  Application/${o.name}  ${existed ? "unchanged" : "created"}`);
      continue;
    }
    const have = s.live[app.ns][key(o)];
    if (have && same(o, have)) continue;
    s.live[app.ns][key(o)] = { ...o, app: app.name };
    ops.push(`Sync     wave ${o.wave}  ${key(o)}  ${have ? "configured" : "created"}${o.image ? `  (${tag(o.image)})` : ""}`);
  }
  for (const have of liveOf(s, app)) {
    if (want.some((o) => key(o) === key(have))) continue;
    if (opts.prune ?? app.prune) { delete s.live[app.ns][key(have)]; ops.push(`Prune    ${key(have)}  deleted (no longer in Git)`); }
    else ops.push(`Skip     ${key(have)}  not in Git: needs pruning (sync --prune)`);
  }
  if (!ops.length) ops.push("nothing to do: cluster already matches");
  app.synced = rev;
  app.lastOp = ops;
  app.history.push({ id: app.history.length + 1, rev, msg: s.repo.commits[rev]?.msg ?? "" });
  // child apps of an app-of-apps sync themselves straight away if they're automated
  const out: Line[] = [L.dim(`${opts.why ?? "Operation: Sync"} · ${app.name} → revision ${rev}`), ...ops.map((o) => (/Prune|PreSync/.test(o) ? L.warn("  " + o) : /Skip/.test(o) ? L.red("  " + o) : L.ok("  " + o)))];
  for (const kid of Object.values(s.apps).filter((a) => a.parent === app.name && a.auto && !a.synced)) out.push(...sync(s, kid, { why: "🔄 auto-sync (child app)" }));
  const st = status(s, app);
  out.push((st.health === "Degraded" ? L.red : L.ok)(`Sync: ${st.sync} · Health: ${st.health}`));
  return out;
}

/** What ArgoCD does on its own: auto-sync new Git revisions, and self-heal drift. */
export function reconcile(s: ArgoState): Line[] {
  const out: Line[] = [];
  for (const app of Object.values(s.apps)) {
    if (!app.auto) continue;
    const st = status(s, app).sync;
    if (st === "Synced" && app.synced === s.repo.remote.main) continue;
    const newRev = app.synced !== s.repo.remote.main;
    if (st === "Synced") { app.synced = s.repo.remote.main; continue; }
    if (!newRev && !app.selfHeal) continue;
    out.push(...sync(s, app, { why: !app.synced ? "🔄 auto-sync: first sync of a new app" : newRev ? "🔄 auto-sync: new commit in Git (ArgoCD polls every ~3 min; the lab fast-forwards)" : "🩹 self-heal: the cluster drifted from Git, putting it back" }));
  }
  return out;
}
