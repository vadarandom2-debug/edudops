import { arrow, box, path, pill, svg, text, zone, type Diagram, type Tone } from "./kit";

/** A numbered/marked circle with a tinted fill, so the text inside stays readable. */
const num = (cx: number, cy: number, n: number | string, tone: Tone = "amber") =>
  `<circle cx="${cx}" cy="${cy}" r="13" class="pill ${tone}"/>` + text(cx, cy + 4.5, String(n), { anchor: "middle", cls: "tiny", bold: true, tone });

// Diagrams for the Kubernetes module.

const pods3 = (x: number, y: number, tone: "ok" | "amber" | "violet" = "ok") =>
  [0, 1, 2].map((i) => box(x + i * 72, y, 56, 36, { tone, label: "pod" })).join("");

export const D_K8S: Record<string, Diagram> = {
  "k8s-desired-state": {
    title: "Kubernetes is a control loop",
    caption: "You write down what you want. Kubernetes keeps looking, comparing and fixing, all day, every day, until reality matches.",
    svg: svg(800, 270, "Observe, compare and act loop around the desired state",
      box(300, 100, 200, 70, { tone: "violet", label: "Desired state", sub: "replicas: 3 (your YAML)" }),
      box(40, 40, 190, 60, { tone: "cyan", label: "1 · Observe", sub: "2 pods are running" }),
      box(570, 40, 190, 60, { tone: "amber", label: "2 · Compare", sub: "2 is not 3" }),
      box(305, 196, 190, 60, { tone: "ok", label: "3 · Act", sub: "start 1 new pod" }),
      path("M232 62C380 12 420 12 568 62", { flow: true, tone: "cyan" }),
      path("M665 102C665 200 580 226 497 226", { flow: true, tone: "amber" }),
      path("M303 226C200 226 135 200 135 104", { flow: true, tone: "ok" }),
    ),
  },
  "k8s-cluster": {
    title: "Inside a Kubernetes cluster",
    caption: "The control plane is the brain that decides. Worker nodes are the muscles that run your pods. Everything, including kubectl, talks through the API server.",
    svg: svg(800, 400, "Control plane with API server, etcd, scheduler and controller manager; worker nodes with kubelet, kube-proxy, runtime and pods",
      box(220, 8, 130, 34, { tone: "amber", label: "you · kubectl" }),
      arrow(285, 44, 285, 108, { flow: true, tone: "amber" }),
      `<g transform="translate(0,45)">`,
      zone(20, 30, 330, 305, "CONTROL PLANE · THE BRAIN", "violet"),
      box(40, 65, 290, 50, { tone: "violet", label: "API server", sub: "the front door for everything" }),
      box(40, 135, 135, 70, { tone: "pink", label: "etcd", sub: "the records\nof the cluster" }),
      box(195, 135, 135, 70, { tone: "amber", label: "scheduler", sub: "picks a node\nfor each pod" }),
      box(40, 235, 290, 70, { tone: "cyan", label: "controller manager", sub: "keeps actual = desired" }),
      arrow(107, 117, 107, 133, { both: true }),
      arrow(262, 117, 262, 133, { both: true }),
      zone(380, 30, 400, 305, "WORKER NODES · THE MUSCLES", "ok"),
      ...[400, 590].map((x, i) =>
        box(x, 80, 175, 240) +
        text(x + 87, 104, `node ${i + 1}`, { anchor: "middle", bold: true }) +
        box(x + 15, 118, 145, 36, { tone: "ok", label: "kubelet" }) +
        box(x + 15, 162, 145, 36, { tone: "cyan", label: "kube-proxy" }) +
        box(x + 15, 206, 145, 36, { label: "containerd" }) +
        box(x + 15, 260, 68, 44, { tone: "amber", label: "pod" }) +
        box(x + 92, 260, 68, 44, { tone: "amber", label: "pod" })),
      arrow(332, 96, 413, 132, { flow: true, tone: "violet" }),
      path("M332 84C450 62 560 62 660 116", { flow: true, tone: "violet" }),
      `</g>`,
    ),
  },
  "k8s-apply-flow": {
    title: "What happens after kubectl apply",
    caption: "Five hand-offs in a couple of seconds: your YAML is checked and saved, a node is chosen, and that node's kubelet starts the containers.",
    svg: svg(800, 200, "kubectl apply, API server, scheduler, kubelet, running pod",
      ...([
        [20, "amber", "kubectl apply", "you send YAML"],
        [175, "violet", "API server", "checks it, saves\nit in etcd"],
        [330, "amber", "scheduler", "picks node 2\n(has free room)"],
        [485, "ok", "kubelet", "pulls the image,\nstarts containers"],
        [640, "ok", "Running", "menu-7d9f 1/1"],
      ] as const).map(([x, tone, label, sub], i) =>
        num(x + 70, 34, i + 1, tone) +
        box(x, 58, 140, 84, { tone, label, sub }) +
        (i < 4 ? arrow(x + 142, 100, x + 153, 100, { flow: true }) : "")),
      text(400, 182, "you never tell a node what to do. You tell the API server what you want.", { anchor: "middle", cls: "sub" }),
    ),
  },
  "k8s-namespaces": {
    title: "Namespaces split one cluster",
    caption: "One cluster, three separate spaces. Each team or environment gets its own namespace, with its own quota, so dev experiments cannot starve production.",
    svg: svg(800, 250, "One cluster with dev, staging and production namespaces",
      zone(20, 20, 760, 210, "ONE CLUSTER"),
      pill(680, 40, "kube-system: K8s itself"),
      ...([
        [40, "cyan", "dev", "menu ×1", "quota: 4 CPU"],
        [285, "amber", "staging", "menu ×2", "quota: 8 CPU"],
        [530, "ok", "production", "menu ×3 · orders ×3", "quota: 16 CPU"],
      ] as const).map(([x, tone, name, apps, quota]) =>
        box(x, 66, 230, 145, { tone, dashed: true }) +
        text(x + 115, 96, name, { anchor: "middle", cls: "big", tone }) +
        pill(x + 115, 138, apps, tone) +
        pill(x + 115, 176, quota)),
    ),
  },
  "k8s-deploy-hierarchy": {
    title: "Deployment → ReplicaSet → Pods",
    caption: "You only write the Deployment. It creates a ReplicaSet, and the ReplicaSet keeps the right number of pods alive.",
    svg: svg(800, 270, "A Deployment manages a ReplicaSet that manages three pods",
      text(30, 62, "you write this", { cls: "sub" }),
      box(300, 30, 200, 60, { tone: "violet", label: "Deployment", sub: "menu · replicas: 3" }),
      arrow(400, 92, 400, 118),
      text(30, 152, "Kubernetes makes this", { cls: "sub" }),
      box(300, 120, 200, 60, { tone: "amber", label: "ReplicaSet", sub: "menu-7d9f · keeps 3" }),
      arrow(360, 182, 240, 208), arrow(400, 182, 400, 208), arrow(440, 182, 560, 208),
      text(30, 236, "the real copies", { cls: "sub" }),
      ...[170, 330, 490].map((x, i) => box(x, 210, 140, 44, { tone: "ok", label: "pod", sub: `menu-7d9f-${"abc"[i]}` })),
      text(648, 222, "a pod dies?\nthe ReplicaSet\nmakes a new one", { cls: "sub" }),
    ),
  },
  "k8s-service-types": {
    title: "Service types: who can reach your pods",
    caption: "Pods come and go, so traffic goes to a Service with a stable name. The type decides who can reach it: only the cluster, anyone hitting a node port, or the whole internet.",
    svg: svg(800, 290, "ClusterIP, NodePort and LoadBalancer services compared",
      ...([
        [20, "cyan", "CLUSTERIP (default)", "another pod", "inside the cluster only"],
        [280, "amber", "NODEPORT", "you · node-ip:30080", "port 30080 on each node"],
        [540, "ok", "LOADBALANCER", "customers · public IP", "cloud gives a public IP"],
      ] as const).map(([x, tone, title, caller, sub]) =>
        zone(x, 20, 240, 260, title, tone) +
        box(x + 20, 52, 200, 40, { label: caller }) +
        arrow(x + 120, 94, x + 120, 122, { flow: true, tone }) +
        box(x + 20, 124, 200, 54, { tone, label: "Service", sub }) +
        arrow(x + 100, 180, x + 48, 214) + arrow(x + 120, 180, x + 120, 214) + arrow(x + 140, 180, x + 192, 214) +
        pods3(x + 20, 216)),
    ),
  },
  "k8s-config-inject": {
    title: "Config goes in from outside",
    caption: "The same image runs everywhere. ConfigMaps and Secrets are plugged in when the pod starts, as environment variables or as files.",
    svg: svg(800, 250, "ConfigMap and Secret injected into a pod running an unchanged image",
      box(30, 30, 230, 86, { tone: "cyan", label: "ConfigMap", sub: "APP_ENV=production\nLOG_LEVEL=info" }),
      box(30, 140, 230, 86, { tone: "pink", label: "Secret", sub: "DB_PASSWORD=••••\nbase64, NOT encrypted" }),
      arrow(262, 78, 328, 108, { flow: true, tone: "cyan" }),
      arrow(262, 184, 328, 160, { flow: true, tone: "pink" }),
      box(330, 40, 200, 175, { tone: "violet" }),
      text(430, 68, "menu pod", { anchor: "middle", bold: true }),
      pill(430, 104, "env variables", "cyan"),
      pill(430, 140, "mounted files", "cyan"),
      pill(430, 176, "secret env vars", "pink"),
      arrow(598, 128, 532, 128),
      box(600, 88, 175, 80, { label: "Same image", sub: "menu:1.4.3 in dev,\nstaging and prod" }),
    ),
  },
  "k8s-requests-limits": {
    title: "Requests and limits",
    caption: "The request is what the pod is promised. The limit is the ceiling. Go over the memory limit and the container is killed; go over the CPU limit and it is only slowed down.",
    svg: svg(800, 230, "Memory bar showing request at 64Mi, limit at 256Mi, and OOMKilled beyond",
      text(60, 32, "memory for one menu pod (0 → 512Mi)", { bold: true }),
      `<rect x="60" y="90" width="85" height="40" rx="6" class="bx ok"/>`,
      `<rect x="145" y="90" width="255" height="40" rx="6" class="bx amber"/>`,
      `<rect x="400" y="90" width="340" height="40" rx="6" class="bx danger"/>`,
      `<line x1="145" y1="78" x2="145" y2="140" class="ln"/>`,
      `<line x1="400" y1="78" x2="400" y2="140" class="ln"/>`,
      pill(145, 66, "request 64Mi", "ok"),
      pill(400, 66, "limit 256Mi", "danger"),
      text(102, 158, "promised", { anchor: "middle", cls: "sub" }),
      text(272, 158, "can use, if the node has room", { anchor: "middle", cls: "sub" }),
      text(570, 158, "over the limit → killed (OOMKilled)", { anchor: "middle", cls: "sub", tone: "danger" }),
      text(400, 204, "CPU works the same way, but over the limit the app is slowed down (throttled), not killed", { anchor: "middle", cls: "sub" }),
    ),
  },
  "k8s-probes": {
    title: "Readiness and liveness probes",
    caption: "Readiness decides whether a pod gets traffic right now. Liveness decides whether it is stuck and must be restarted.",
    svg: svg(800, 215, "Timeline of readiness states and liveness checks ending in a restart",
      `<g transform="translate(0,-45)">`,
      text(30, 92, "Readiness", { bold: true }),
      text(30, 110, "ready for orders?", { cls: "sub" }),
      `<rect x="200" y="75" width="100" height="34" rx="6" class="bx danger"/>`,
      `<rect x="300" y="75" width="260" height="34" rx="6" class="bx ok"/>`,
      `<rect x="560" y="75" width="80" height="34" rx="6" class="bx danger"/>`,
      `<rect x="640" y="75" width="130" height="34" rx="6" class="bx ok"/>`,
      text(250, 96, "warming up", { anchor: "middle", cls: "tiny", bold: true }),
      text(430, 96, "in the Service · gets traffic", { anchor: "middle", cls: "tiny", bold: true }),
      text(600, 96, "no traffic", { anchor: "middle", cls: "tiny", bold: true }),
      text(705, 96, "back in", { anchor: "middle", cls: "tiny", bold: true }),
      text(30, 172, "Liveness", { bold: true }),
      text(30, 190, "still alive?", { cls: "sub" }),
      `<line x1="200" y1="168" x2="770" y2="168" class="ln" stroke-dasharray="3 6"/>`,
      ...[330, 410, 490].map((x) => num(x, 168, "✓", "ok")),
      ...[560, 600].map((x) => num(x, 168, "✕", "danger")),
      num(640, 168, "✕", "danger"),
      pill(712, 168, "restart ↻", "violet"),
      text(600, 140, "3 fails in a row", { anchor: "middle", cls: "tiny", tone: "danger", bold: true }),
      arrow(200, 228, 770, 228),
      text(485, 250, "time", { anchor: "middle", cls: "tiny" }),
      `</g>`,
    ),
  },
  "k8s-hpa-loop": {
    title: "The Horizontal Pod Autoscaler loop",
    caption: "Every few seconds the HPA checks the average CPU. Above the target it adds pods; when things calm down it removes them, within your min and max.",
    svg: svg(800, 270, "Pods report CPU to metrics-server, HPA compares with target and changes the Deployment replicas",
      box(30, 100, 190, 64, { tone: "amber", label: "Pods", sub: "average CPU 85% 🔥" }),
      box(305, 20, 190, 60, { tone: "cyan", label: "metrics-server", sub: "measures CPU" }),
      box(580, 100, 190, 64, { tone: "violet", label: "HPA", sub: "target 70%" }),
      box(305, 196, 190, 60, { tone: "ok", label: "Deployment", sub: "replicas 3 → 5" }),
      path("M125 98C125 60 220 50 303 50", { flow: true }),
      path("M497 50C580 50 675 60 675 98", { flow: true }),
      path("M675 166C675 210 580 226 497 226", { flow: true }),
      path("M303 226C220 226 125 210 125 166", { flow: true }),
      text(400, 128, "checks every 15 seconds", { anchor: "middle", cls: "sub" }),
      text(400, 150, "min 2 · max 10 pods", { anchor: "middle", cls: "tiny", bold: true }),
    ),
  },
  "k8s-rolling-update": {
    title: "A rolling update, step by step",
    caption: "Kubernetes adds one new pod, waits until it is ready, then removes one old pod. Customers are always served by at least three ready pods.",
    svg: svg(800, 320, "Rolling update from three v1 pods to three v2 pods",
      ...([
        ["before", ["v1", "v1", "v1"]],
        ["+1 new", ["v1", "v1", "v1", "v2*"]],
        ["swap", ["v1", "v1", "v2", "v2*"]],
        ["swap", ["v1", "v2", "v2", "v2*"]],
        ["done", ["v2", "v2", "v2"]],
      ] as const).map(([label, pods], r) => {
        const y = 30 + r * 56;
        return text(40, y + 26, label, { cls: "sub", bold: true }) +
          pods.map((p, i) => {
            const starting = p.endsWith("*");
            const v = p.replace("*", "");
            return box(150 + i * 105, y, 90, 42, { tone: v === "v1" ? "violet" : "ok", dashed: starting, label: v, sub: starting ? "starting" : "ready" });
          }).join("");
      }),
      text(600, 70, "maxSurge: 1", { cls: "mono", bold: true }),
      text(600, 90, "at most one extra pod", { cls: "sub" }),
      text(600, 140, "maxUnavailable: 0", { cls: "mono", bold: true }),
      text(600, 160, "never fewer than 3 ready", { cls: "sub" }),
      text(600, 210, "rollout undo", { cls: "mono", bold: true }),
      text(600, 230, "the same dance, backwards", { cls: "sub" }),
    ),
  },
  "k8s-helm": {
    title: "Helm: a chart plus values makes a release",
    caption: "A chart is a set of YAML templates with blanks. Values fill the blanks. helm install renders them and tracks the result as a numbered release you can upgrade or roll back.",
    svg: svg(800, 275, "Chart templates and values rendered by helm into a release of Kubernetes objects",
      zone(20, 30, 250, 200, "CHART: menu/", "violet"),
      box(40, 66, 210, 40, { label: "Chart.yaml", mono: true }),
      box(40, 118, 210, 40, { label: "templates/", mono: true }),
      box(40, 170, 210, 40, { tone: "amber", label: "values.yaml", mono: true }),
      box(310, 26, 150, 56, { tone: "pink", label: "prod values", sub: "replicas: 5" }),
      arrow(385, 84, 385, 106, { flow: true, tone: "pink" }),
      box(320, 108, 130, 56, { tone: "amber", label: "helm install", mono: true }),
      arrow(272, 136, 318, 136, { flow: true }),
      arrow(452, 136, 508, 136, { flow: true, tone: "ok" }),
      zone(510, 30, 270, 200, "RELEASE: menu-prod (rev 3)", "ok"),
      box(528, 72, 115, 56, { tone: "ok", label: "Deployment" }),
      box(653, 72, 110, 56, { tone: "ok", label: "Service" }),
      box(528, 150, 115, 56, { tone: "ok", label: "ConfigMap" }),
      box(653, 150, 110, 56, { tone: "ok", label: "HPA" }),
      text(400, 262, "helm upgrade → rev 4  ·  helm rollback menu-prod 2 → back to rev 2", { anchor: "middle", cls: "sub" }),
    ),
  },
  "k8s-aks": {
    title: "AKS: Kubernetes that Azure runs for you",
    caption: "Azure runs and patches the control plane. You pay for the worker nodes, which can grow and shrink, pull images from ACR, and get a public IP through an Azure load balancer.",
    svg: svg(800, 300, "AKS with an Azure-managed control plane, a node pool, ACR and a load balancer",
      zone(20, 20, 760, 262, "AZURE · RESOURCE GROUP rocketpizza-rg", "cyan"),
      box(40, 60, 220, 90, { tone: "violet", label: "Control plane", sub: "run and patched\nby Azure" }),
      box(40, 182, 220, 74, { label: "you · kubectl", sub: "az aks get-credentials" }),
      arrow(150, 180, 150, 152, { flow: true }),
      zone(296, 50, 288, 214, "NODE POOL (VMs)", "ok"),
      box(314, 86, 124, 64, { tone: "ok", label: "node 1", sub: "Standard_B2s" }),
      box(448, 86, 120, 64, { tone: "ok", label: "node 2", sub: "Standard_B2s" }),
      box(314, 170, 254, 70, { dashed: true, label: "+ more nodes", sub: "cluster autoscaler: 2 → 5" }),
      arrow(262, 105, 312, 115, { flow: true, tone: "violet" }),
      box(620, 60, 140, 76, { tone: "pink", label: "ACR", sub: "private images" }),
      arrow(618, 98, 570, 112, { flow: true, tone: "pink" }),
      pill(690, 152, "--attach-acr", "pink"),
      box(620, 178, 140, 76, { tone: "amber", label: "Load balancer", sub: "public IP" }),
      arrow(618, 214, 570, 205, { flow: true, tone: "amber", both: true }),
    ),
  },
};
