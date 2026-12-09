// "Kubernetes: the dinner rush": a small, deterministic cluster model.
// reconcile() plays the controllers: Deployments → pods, scheduler, kubelet, HPA, cluster autoscaler.
import { hex } from "./docker";

export const ACR = "rocketpizza.azurecr.io";
export type Phase = "Running" | "Pending" | "ErrImagePull" | "ImagePullBackOff" | "CreateContainerConfigError" | "CrashLoopBackOff" | "OOMKilled";
export type Pod = { name: string; ns: string; dep: string; rev: number; node: string; phase: Phase; ready: boolean; born: number; ip: string; why: string[]; last?: string };
export type Dep = {
  name: string; ns: string; image: string; replicas: number; rev: number;
  history: { rev: number; image: string; cause: string }[];
  cpu: number; mem: number; limMem: number; probe?: string; cms: string[]; secrets: string[];
  sts?: boolean; chart?: string;
};
export type Node = { name: string; alloc: number; sys: number; born: number };
export type Hpa = { dep: string; ns: string; min: number; max: number; target: number; seen: number };
export type Rel = { name: string; ns: string; chart: string; rev: number; history: { rev: number; tag: string; status: string; desc: string }[] };
export type KEv = { kind: "spawn" | "kill" | "traffic" | "fail" | "node" | "helm"; a: string; b?: string };
export type K8sState = {
  ns: string; namespaces: string[]; nodes: Node[]; files: Record<string, string>;
  deps: Dep[]; pods: Pod[];
  svcs: { name: string; ns: string; type: string; port: number; target: number; app: string }[];
  cms: Record<string, Record<string, string>>; secrets: Record<string, Record<string, string>>;
  hpa?: Hpa; load: boolean; pf?: { port: number; svc: string };
  repos: string[]; rels: Rel[]; registry: string[];
  clock: number; mark: number; ev: KEv[];
};

export const DEPLOYMENT = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: menu-api
spec:
  replicas: 2
  selector:
    matchLabels:
      app: menu-api
  template:
    metadata:
      labels:
        app: menu-api
    spec:
      containers:
        - name: menu-api
          image: ${ACR}/menu-api:1.2
          ports:
            - containerPort: 3000
          envFrom:
            - configMapRef:
                name: menu-config
            - secretRef:
                name: db-secret
          resources:
            requests:
              cpu: 500m
              memory: 128Mi
            limits:
              memory: 128Mi
          readinessProbe:
            httpGet:
              path: /health
              port: 3000
`;

const FILES: Record<string, string> = {
  "deployment.yaml": DEPLOYMENT,
  "configmap.yaml": `apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: menu-config\ndata:\n  DB_HOST: orders-db.postgres.database.azure.com\n  MENU_CACHE: "off"\n`,
  "service.yaml": `apiVersion: v1\nkind: Service\nmetadata:\n  name: menu-api\nspec:\n  type: ClusterIP\n  selector:\n    app: menu-api       # send traffic to pods with this label\n  ports:\n    - port: 80          # the Service's port\n      targetPort: 3000  # the container's port\n`,
  "hpa.yaml": `apiVersion: autoscaling/v2\nkind: HorizontalPodAutoscaler\nmetadata:\n  name: menu-api\nspec:\n  scaleTargetRef:\n    apiVersion: apps/v1\n    kind: Deployment\n    name: menu-api\n  minReplicas: 3\n  maxReplicas: 10\n  metrics:\n    - type: Resource\n      resource:\n        name: cpu\n        target:\n          type: Utilization\n          averageUtilization: 60\n`,
  "README.md": "# menu-api on AKS\nCluster: rocket-aks (3 nodes) · namespace: pizza · registry: rocketpizza.azurecr.io\n",
};

export function initK8s(): K8sState {
  return {
    ns: "default", namespaces: ["default", "kube-system", "kube-public"],
    nodes: [0, 1, 2].map((i) => ({ name: `aks-nodepool1-3141-vmss00000${i}`, alloc: 1900, sys: 500, born: -500 })),
    files: { ...FILES }, deps: [], pods: [], svcs: [], cms: {}, secrets: {}, load: false,
    repos: [], rels: [], registry: [`${ACR}/menu-api:1.0`, `${ACR}/menu-api:1.1`, "bitnami/redis:7.4.1"],
    clock: 0, mark: 0, ev: [],
  };
}

export const SYS_PODS = ["coredns-5d8c6c5bd8-2xk7p", "coredns-5d8c6c5bd8-q9wzn", "kube-proxy-7bm2d", "kube-proxy-f4l9s", "kube-proxy-x8c1n", "metrics-server-7f9d8c7b9-vq2hn", "konnectivity-agent-6c9b7d-pl4tx", "cloud-node-manager-hq7xb"];
export const shortNode = (n: string) => n.replace("aks-nodepool1-3141-vmss", "node-");
export const key = (ns: string, n: string) => `${ns}/${n}`;
export const findDep = (s: K8sState, name: string, ns = s.ns) => s.deps.find((d) => d.name === name && d.ns === ns);
export const findSvc = (s: K8sState, name: string, ns = s.ns) => s.svcs.find((x) => x.name === name && x.ns === ns);
export const podsOf = (s: K8sState, d: Dep) => s.pods.filter((p) => p.dep === d.name && p.ns === d.ns);
export const readyPods = (s: K8sState, ns: string, app: string) => s.pods.filter((p) => p.ns === ns && p.dep === app && p.phase === "Running" && p.ready);
export const restarts = (s: K8sState, p: Pod) => (p.phase === "CrashLoopBackOff" || p.phase === "OOMKilled" ? Math.min(9, Math.max(1, s.clock - p.born)) : 0);

/** Memory the app really needs (MiB): the menu cache doubles it. */
const memNeed = (s: K8sState, d: Dep) => (d.sts ? 40 : 90 + (d.cms.some((c) => s.cms[key(d.ns, c)]?.MENU_CACHE === "on") ? 90 : 0));

/** What happens to a pod built from this template: phase, ready, and the events kubelet would record. */
export function verdict(s: K8sState, d: Dep): { phase: Phase; ready: boolean; why: string[]; last?: string } {
  if (!s.registry.includes(d.image)) {
    return { phase: "ImagePullBackOff", ready: false, why: [`Failed to pull image "${d.image}": rpc error: code = NotFound desc = ${d.image}: not found (manifest unknown)`, `Back-off pulling image "${d.image}"`] };
  }
  const cm = d.cms.find((c) => !s.cms[key(d.ns, c)]);
  if (cm) return { phase: "CreateContainerConfigError", ready: false, why: [`Error: configmap "${cm}" not found`] };
  const sec = d.secrets.find((c) => !s.secrets[key(d.ns, c)]);
  if (sec) return { phase: "CreateContainerConfigError", ready: false, why: [`Error: secret "${sec}" not found`] };
  if (memNeed(s, d) > d.limMem) return { phase: "CrashLoopBackOff", ready: false, last: "OOMKilled", why: [`Container menu-api was OOMKilled: it used ${memNeed(s, d)}Mi but its memory limit is ${d.limMem}Mi`, "Back-off restarting failed container menu-api"] };
  if (d.image.endsWith("menu-api:1.2")) return { phase: "CrashLoopBackOff", ready: false, last: "Error", why: ["Back-off restarting failed container menu-api"] };
  if (d.probe && d.probe !== "/health") return { phase: "Running", ready: false, why: [`Readiness probe failed: HTTP probe failed with statuscode: 404 (GET ${d.probe})`] };
  return { phase: "Running", ready: true, why: [] };
}

const used = (s: K8sState, n: Node) => n.sys + s.pods.filter((p) => p.node === n.name).reduce((a, p) => a + (s.deps.find((d) => d.name === p.dep && d.ns === p.ns)?.cpu ?? 0), 0);
export const nodeUse = used;

function schedule(s: K8sState, p: Pod, cpu: number) {
  const fits = s.nodes.filter((n) => used(s, n) + cpu <= n.alloc).sort((a, b) => used(s, a) - used(s, b));
  if (!fits.length) { p.node = ""; p.phase = "Pending"; p.ready = false; p.why = [`0/${s.nodes.length} nodes are available: ${s.nodes.length} Insufficient cpu. (each pod asks for ${cpu}m)`, "pod triggered scale-up: [aks-nodepool1 +1 node]"]; return; }
  p.node = fits[0].name;
}

/** Bring the cluster toward the desired state. `tick` = time passed (restarts grow, HPA + autoscaler act). */
export function reconcile(s: K8sState, tick: boolean) {
  // HPA: load is a fixed amount of work; utilisation = work / pods
  if (s.hpa) {
    const d = findDep(s, s.hpa.dep, s.hpa.ns);
    if (d) {
      const want = s.load ? Math.min(s.hpa.max, Math.max(s.hpa.min, Math.ceil(540 / s.hpa.target))) : s.hpa.min;
      if (tick && d.replicas !== want && s.hpa.seen < s.clock) d.replicas = want;
      if (tick) s.hpa.seen = s.clock;
      if (d.replicas < s.hpa.min) d.replicas = s.hpa.min;
    }
  }
  for (const d of s.deps) {
    const v = verdict(s, d);
    const mine = podsOf(s, d);
    const fresh = mine.filter((p) => p.rev === d.rev);
    const old = mine.filter((p) => p.rev !== d.rev && p.phase === "Running" && p.ready);
    let keepOld: Pod[] = [], want = d.replicas;
    if (!v.ready && old.length && !d.sts) { keepOld = old.slice(0, d.replicas); want = Math.min(1, d.replicas); } // rollout stalls: old pods keep serving
    const next = fresh.slice(0, want);
    for (const p of fresh.slice(want)) s.ev.push({ kind: "kill", a: `pod:${p.name}` });
    while (next.length < want) {
      const n = next.length + mine.length + s.clock;
      const name = d.sts ? `${d.name}-${next.length}` : `${d.name}-${hex(d.name + d.rev + d.image, 10).slice(0, 9)}-${hex("p" + n + d.name + s.clock, 5)}`;
      const p: Pod = { name, ns: d.ns, dep: d.name, rev: d.rev, node: "", phase: v.phase, ready: v.ready, born: s.clock, ip: `10.244.${(n % 3) + 1}.${(n * 7) % 200 + 10}`, why: v.why, last: v.last };
      next.push(p);
      s.pods.push(p);
      s.ev.push({ kind: "spawn", a: `pod:${name}` });
    }
    for (const p of [...mine]) if (!next.includes(p) && !keepOld.includes(p)) { s.pods = s.pods.filter((x) => x !== p); s.ev.push({ kind: "kill", a: `pod:${p.name}` }); }
    for (const p of next) {
      Object.assign(p, { phase: v.phase, ready: v.ready, why: v.why, last: v.last });
      if (v.phase === "ImagePullBackOff" && s.clock - p.born < 1) p.phase = "ErrImagePull";
      if (!p.node) schedule(s, p, d.cpu);
      if (p.phase === "Pending" && p.node) { p.phase = v.phase; p.ready = v.ready; p.why = v.why; }
      else if (!p.node) { p.phase = "Pending"; p.ready = false; }
    }
  }
  // cluster autoscaler: pending pods → one more node per tick (max 6)
  if (tick && s.pods.some((p) => p.phase === "Pending") && s.nodes.length < 6) {
    const name = `aks-nodepool1-3141-vmss00000${s.nodes.length}`;
    s.nodes.push({ name, alloc: 1900, sys: 500, born: s.clock });
    s.ev.push({ kind: "node", a: `node:${name}` });
    for (const p of s.pods.filter((x) => x.phase === "Pending")) {
      const d = findDep(s, p.dep, p.ns)!;
      schedule(s, p, d.cpu);
      if (p.node) { const v = verdict(s, d); Object.assign(p, { phase: v.phase, ready: v.ready, why: v.why, last: v.last }); }
    }
  }
  s.pods = s.pods.filter((p) => s.deps.some((d) => d.name === p.dep && d.ns === p.ns));
}

/** Roll out a new pod template (image, resources, env…): new revision, recorded in history. */
export function bump(d: Dep, cause: string) {
  d.rev = Math.max(d.rev, ...d.history.map((h) => h.rev)) + 1;
  d.history.push({ rev: d.rev, image: d.image, cause });
}

/** The tiny YAML reader the lab needs for deployment.yaml. */
export function parseDeployment(text: string) {
  const g = (re: RegExp) => text.match(re)?.[1];
  const mem = (v?: string) => (v ? Number(v.replace(/Mi$/, "")) * (v.endsWith("Gi") ? 1024 : 1) : 0);
  const limits = text.split(/limits:/)[1] ?? "";
  return {
    name: g(/metadata:\s*\n\s*name:\s*(\S+)/) ?? "menu-api",
    replicas: Number(g(/replicas:\s*(\d+)/) ?? 1),
    image: g(/image:\s*(\S+)/) ?? "",
    cpu: Number((g(/cpu:\s*(\d+)m/) ?? "250")),
    mem: mem(g(/requests:[\s\S]*?memory:\s*(\S+)/)),
    limMem: mem(limits.match(/memory:\s*(\S+)/)?.[1]) || 512,
    probe: g(/readinessProbe:[\s\S]*?path:\s*(\S+)/),
    cms: [...text.matchAll(/configMapRef:\s*\n\s*name:\s*(\S+)/g)].map((m) => m[1]),
    secrets: [...text.matchAll(/secretRef:\s*\n\s*name:\s*(\S+)/g)].map((m) => m[1]),
  };
}
