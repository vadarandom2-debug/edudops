// Kubernetes Manifest Doctor: reads Deployments, StatefulSets, DaemonSets, Pods, Jobs, CronJobs and
// Services, and explains what would hurt in production, with the fix and the lesson that covers it.

import { parseYaml } from "./yaml";
import { fail, scoreOf, str, type Finding, type Tool } from "./types";

type O = Record<string, unknown>;
const obj = (v: unknown): O => (v && typeof v === "object" && !Array.isArray(v) ? (v as O) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const SECRETY = /pass(word)?|secret|token|api[_-]?key|private[_-]?key|credential|conn(ection)?[_-]?str/i;
const WORKLOADS = ["Deployment", "StatefulSet", "DaemonSet", "ReplicaSet", "Pod", "Job", "CronJob"];
const OLD_API: Record<string, string> = { "extensions/v1beta1": "apps/v1 (or networking.k8s.io/v1 for Ingress)", "apps/v1beta1": "apps/v1", "apps/v1beta2": "apps/v1", "batch/v1beta1": "batch/v1", "policy/v1beta1": "policy/v1", "networking.k8s.io/v1beta1": "networking.k8s.io/v1", "autoscaling/v2beta2": "autoscaling/v2", "autoscaling/v2beta1": "autoscaling/v2" };

export const K8S_SAMPLE = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders
spec:
  replicas: 1
  selector:
    matchLabels:
      app: orders
  template:
    metadata:
      labels:
        app: orders
    spec:
      containers:
        - name: orders
          image: rocketpizza/orders:latest
          ports:
            - containerPort: 8080
          env:
            - name: LOG_LEVEL
              value: info
            - name: DB_PASSWORD
              value: hunter2
          resources:
            requests:
              cpu: 100m
---
apiVersion: v1
kind: Service
metadata:
  name: orders
spec:
  selector:
    app: order
  ports:
    - port: 80
      targetPort: 8000
`;

function podSpec(d: O): O | null {
  const spec = obj(d.spec);
  if (d.kind === "Pod") return spec;
  if (d.kind === "CronJob") return obj(obj(obj(obj(spec.jobTemplate).spec).template).spec);
  return obj(obj(spec.template).spec);
}

export function k8sDoctor(text: string): Finding[] {
  const parsed = parseYaml(text);
  const docs = (Array.isArray(parsed) && parsed.every((x) => x && typeof x === "object" && !Array.isArray(x)) && parsed.some((x) => "kind" in (x as O)) ? parsed : [parsed]).map(obj).filter((d) => d.kind);
  if (!docs.length) throw new Error("No Kubernetes objects found: each needs apiVersion, kind and metadata.");
  const F: Finding[] = [];
  const add = (f: Finding) => F.push(f);
  const podLabels: { name: string; labels: O; ports: number[] }[] = [];

  for (const d of docs) {
    const kind = String(d.kind), name = String(obj(d.metadata).name ?? "(no name)");
    const where = `${kind} ${name}`;
    const api = String(d.apiVersion ?? "");
    if (OLD_API[api]) add({ sev: "error", at: where, title: `apiVersion ${api} was removed from Kubernetes`, why: `Current clusters reject this manifest outright. Use ${OLD_API[api]}.`, fix: `apiVersion: ${OLD_API[api].split(" ")[0]}`, lesson: "kubernetes-fundamentals" });
    if (!obj(d.metadata).namespace && kind !== "Namespace" && !F.some((f) => f.title === "No namespace set")) add({ sev: "info", at: where, title: "No namespace set", why: "It lands in whatever namespace kubectl is pointed at, often default. Setting it (or using kustomize / Helm / Argo CD to set it) stops the orders app ending up next to someone else's test pods.", fix: "metadata:\n  namespace: checkout" });
    if (!WORKLOADS.includes(kind)) continue;

    const spec = obj(d.spec);
    const pod = podSpec(d)!;
    const tmplLabels = d.kind === "Pod" ? obj(obj(d.metadata).labels) : d.kind === "CronJob" ? obj(obj(obj(obj(obj(spec.jobTemplate).spec).template).metadata).labels) : obj(obj(obj(spec.template).metadata).labels);
    const ports: number[] = [];

    if (kind === "Deployment" || kind === "StatefulSet") {
      const r = spec.replicas;
      if (r === undefined || Number(r) < 2) add({ sev: "warn", at: where, title: `Only ${r ?? 1} replica`, why: "With one pod, every deploy, node upgrade or crash is an outage. When the node running Rocket Pizza's single orders pod was drained on Friday night, checkout was down for 90 seconds. Run at least 2 (and a PodDisruptionBudget).", fix: "spec:\n  replicas: 3", lesson: "k8s-healthy-scaling" });
      const sel = obj(obj(spec.selector).matchLabels);
      const bad = Object.entries(sel).filter(([k, v]) => tmplLabels[k] !== v);
      if (bad.length) add({ sev: "error", at: where, title: "Selector doesn't match the pod labels", why: `The selector wants ${bad.map(([k, v]) => `${k}=${v}`).join(", ")} but the pod template doesn't carry ${bad.length > 1 ? "those labels" : "that label"}. The API server refuses this ${kind}.`, fix: `template:\n  metadata:\n    labels:\n${bad.map(([k, v]) => `      ${k}: ${v}`).join("\n")}`, lesson: "k8s-pods-services-config" });
    }
    if (pod.hostNetwork === true || pod.hostPID === true || pod.hostIPC === true) add({ sev: "error", at: where, title: "Pod shares the node's network / processes", why: "hostNetwork, hostPID and hostIPC let the pod see (and attack) everything else on the node. Only system agents should ever need this.", fix: "# remove hostNetwork / hostPID / hostIPC" });
    if (pod.automountServiceAccountToken !== false && !pod.serviceAccountName) add({ sev: "info", at: where, title: "Uses the default service account token", why: "Every pod gets an API token mounted by default. If the app never talks to the Kubernetes API, turn it off so a break-in can't use it.", fix: "spec:\n  automountServiceAccountToken: false" });

    const containers = [...arr(pod.containers), ...arr(pod.initContainers)].map(obj);
    const initNames = new Set(arr(pod.initContainers).map((c) => obj(c).name));
    for (const c of containers) {
      const cn = `container ${String(c.name ?? "?")}`;
      const at = `${where} · ${cn}`;
      const isInit = initNames.has(c.name);
      const image = String(c.image ?? "");
      const tag = image.includes("@") ? "digest" : /:[^/]+$/.test(image) ? image.split(":").pop()! : "";
      if (!tag || tag === "latest") add({ sev: "error", at, title: `Image ${tag ? "uses :latest" : "has no tag (means :latest)"}`, why: "latest changes under you. Two pods started an hour apart can run different code, and you can't roll back to latest. Leo shipped orders:latest and spent an evening chasing a bug that only half the pods had. Pin a version (or a digest).", fix: `image: ${image.replace(/:latest$/, "")}:2.7.4`, lesson: "docker-better-images" });
      else F.push({ sev: "ok", at, title: `Image pinned to ${tag === "digest" ? "a digest" : tag}`, why: "Every pod runs exactly the same build, and rolling back means changing one line." });

      const res = obj(c.resources), req = obj(res.requests), lim = obj(res.limits);
      if (!req.cpu || !req.memory) add({ sev: "warn", at, title: `No ${[!req.cpu && "CPU", !req.memory && "memory"].filter(Boolean).join(" or ")} request`, why: "The scheduler uses requests to decide where a pod fits. Without them it packs pods onto busy nodes, and the autoscaler can't compute utilisation.", fix: "resources:\n  requests:\n    cpu: 100m\n    memory: 128Mi", lesson: "k8s-healthy-scaling" });
      if (!lim.memory) add({ sev: "error", at, title: "No memory limit", why: "A memory leak in this container can eat the whole node and get other teams' pods OOM-killed. With a limit, only this container restarts.", fix: "resources:\n  limits:\n    memory: 256Mi", lesson: "k8s-healthy-scaling" });
      else if (req.memory && req.memory !== lim.memory) add({ sev: "info", at, title: "Memory request and limit differ", why: "Setting them equal gives the pod the Guaranteed memory class, so it is the last to be evicted when the node is under pressure." });

      if (!isInit && kind !== "Job" && kind !== "CronJob") {
        if (!c.readinessProbe) add({ sev: "warn", at, title: "No readiness probe", why: "Kubernetes sends traffic the moment the container starts, before the app has warmed up or connected to its database. During each rollout some requests fail. A readiness probe holds traffic until the app says it's ready.", fix: "readinessProbe:\n  httpGet:\n    path: /healthz/ready\n    port: 8080\n  periodSeconds: 5", lesson: "k8s-healthy-scaling" });
        if (!c.livenessProbe) add({ sev: "info", at, title: "No liveness probe", why: "If the app hangs (deadlock, stuck thread) without crashing, nothing restarts it. Keep the liveness check simple and slower than readiness, so a slow database doesn't trigger a restart loop.", fix: "livenessProbe:\n  httpGet:\n    path: /healthz/live\n    port: 8080\n  initialDelaySeconds: 10\n  periodSeconds: 15", lesson: "k8s-healthy-scaling" });
      }

      const sc = { ...obj(pod.securityContext), ...obj(c.securityContext) };
      if (sc.privileged === true) add({ sev: "error", at, title: "Runs privileged", why: "A privileged container is root on the node. One bug in the app becomes a bug in the whole cluster.", fix: "securityContext:\n  privileged: false" });
      if (sc.runAsNonRoot !== true && !(Number(sc.runAsUser) > 0)) add({ sev: "warn", at, title: "May run as root", why: "Most images default to root. If someone breaks into the app, they are root inside the container, one step from the node. Run as a normal user.", fix: "securityContext:\n  runAsNonRoot: true\n  runAsUser: 10001", lesson: "docker-better-images" });
      if (sc.allowPrivilegeEscalation !== false || sc.readOnlyRootFilesystem !== true) add({ sev: "info", at, title: "Security context could be tighter", why: "Blocking privilege escalation and making the root filesystem read-only stops most attacks from planting tools in the container. Mount an emptyDir where the app genuinely writes (/tmp).", fix: "securityContext:\n  allowPrivilegeEscalation: false\n  readOnlyRootFilesystem: true\n  capabilities:\n    drop: [ALL]" });

      for (const e of arr(c.env).map(obj)) {
        if (typeof e.value === "string" && e.value && SECRETY.test(String(e.name))) add({ sev: "error", at, title: `Secret written in plain text: ${String(e.name)}`, why: "Anyone who can read this file, the git repo or `kubectl get deploy -o yaml` can read the password. Put it in a Secret (or Key Vault via the CSI driver) and reference it.", fix: `- name: ${String(e.name)}\n  valueFrom:\n    secretKeyRef:\n      name: ${name}-secrets\n      key: ${String(e.name).toLowerCase().replace(/_/g, "-")}`, lesson: "k8s-pods-services-config" });
      }
      for (const p of arr(c.ports).map(obj)) if (p.containerPort) ports.push(Number(p.containerPort));
      if (c.imagePullPolicy === "Always" && tag && tag !== "latest") add({ sev: "info", at, title: "imagePullPolicy: Always with a pinned tag", why: "Each pod start contacts the registry even though the tag never changes. IfNotPresent is faster and survives a registry outage." });
    }
    podLabels.push({ name: where, labels: tmplLabels, ports });
  }

  for (const s of docs.filter((d) => d.kind === "Service")) {
    const where = `Service ${String(obj(s.metadata).name ?? "?")}`;
    const sel = obj(obj(s.spec).selector);
    if (!Object.keys(sel).length) continue;
    const match = podLabels.find((p) => Object.entries(sel).every(([k, v]) => p.labels[k] === v));
    if (podLabels.length && !match) {
      const near = podLabels[0];
      add({ sev: "error", at: where, title: "Service selector matches no pods", why: `It looks for ${Object.entries(sel).map(([k, v]) => `${k}=${v}`).join(", ")}, but the pods are labelled ${Object.entries(near.labels).map(([k, v]) => `${k}=${v}`).join(", ") || "with nothing"}. The Service has no endpoints, so every request fails with "connection refused" or a 503 at the ingress.`, fix: `selector:\n${Object.entries(near.labels).map(([k, v]) => `  ${k}: ${v}`).join("\n")}`, lesson: "k8s-pods-services-config" });
    } else if (match) {
      F.push({ sev: "ok", at: where, title: `Selector finds ${match.name}`, why: "The Service will route to those pods." });
      for (const p of arr(obj(s.spec).ports).map(obj)) {
        const tp = p.targetPort ?? p.port;
        if (typeof tp === "number" && match.ports.length && !match.ports.includes(tp)) add({ sev: "error", at: where, title: `targetPort ${tp} isn't a port the container opens`, why: `The container listens on ${match.ports.join(", ")}. Traffic reaches the pod and is refused: the Service looks healthy, but every request fails.`, fix: `ports:\n  - port: ${String(p.port ?? 80)}\n    targetPort: ${match.ports[0]}`, lesson: "k8s-pods-services-config" });
      }
    }
  }
  if (!F.some((f) => f.sev !== "ok")) F.push({ sev: "ok", title: "No problems found", why: "This manifest follows the production checklist: pinned image, requests and limits, probes, non-root and no plain-text secrets." });
  return F;
}

export const K8S_DOCTOR: Tool = {
  id: "k8s-doctor", name: "Kubernetes Manifest Doctor", cat: "review", keywords: "lint validate deployment service yaml best practices kube-score checklist",
  blurb: "Paste a Deployment and its Service. Get a health score and each problem explained in plain words, with the fixed YAML and the lesson.",
  fields: [{ id: "in", kind: "text", label: "Kubernetes YAML (several objects with ---)", init: K8S_SAMPLE, rows: 18, mono: true }],
  run(v) {
    try {
      const findings = k8sDoctor(str(v, "in"));
      return { score: scoreOf(findings), findings };
    } catch (e) { return fail(e); }
  },
};
