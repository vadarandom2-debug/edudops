import { L, type Lab, type LastCmd } from "./types";
import { k8sEngine, runK8s } from "./k8s-cmd";
import { apply } from "./k8s-kubectl";
import { ACR, DEPLOYMENT, bump, findDep, podsOf, readyPods, reconcile, type K8sState } from "./k8s";

const ran = (l: LastCmd, re: RegExp) => re.test(l.raw.trim());
const said = (l: LastCmd, re: RegExp) => l.out.some((x) => re.test(x.s));
const menu = (s: K8sState) => findDep(s, "menu-api", "pizza");
const settled = (s: K8sState) => {
  const d = menu(s);
  if (!d) return false;
  const ps = podsOf(s, d);
  return ps.length === d.replicas && ps.every((p) => p.rev === d.rev && p.phase === "Running" && p.ready);
};
const IMG = (v: string) => `${ACR}/menu-api:${v}`;

export const k8sLab: Lab<K8sState> = {
  id: "kubernetes",
  title: "Kubernetes",
  kicker: "Lab 09",
  story: { title: "Kubernetes: the dinner rush", tagline: "Friday, 17:30. menu-api moves onto the new AKS cluster tonight, and at 19:00 every hungry person in town opens the Rocket Pizza app." },
  blurb: "Meet a real-looking AKS cluster, deploy menu-api, fix ImagePullBackOff and missing config, expose it with a Service, survive OOMKilled and a bad readiness probe, autoscale through the dinner rush, roll back a broken release and run a Helm chart.",
  color: "#326ce5",
  icon: "kubernetes",
  article: "k8s-architecture",
  acts: ["Meet the cluster", "First deploy", "Open the door", "Healthy & right-sized", "Dinner rush", "Ship safely"],
  narrator: { name: "Maya", role: "SRE on call", channel: "#rocket-aks-migration", initial: "M" },
  welcome: [
    L.dim("Azure Cloud Shell · already connected to cluster rocket-aks (az aks get-credentials ✓)"),
    L.warn("⏰ 17:30 · dinner rush starts at 19:00 · menu-api must be live on AKS by then"),
    L.dim("type `help` for commands · `ls` to see the YAML files · Tab completes"),
  ],
  legend: [["#4ade80", "pod running & ready"], ["#f59e0b", "running, not ready"], ["#fb7185", "crashing"], ["#f43f7f", "can't pull image"], ["#5b566b", "pending (no room)"], ["#22d3ee", "Service traffic"]],
  finale: "menu-api runs on AKS in its own namespace, with config and secrets outside the image, a Service in front, right-sized memory, an honest readiness probe and an autoscaler that took it from 3 to 9 pods (and the cluster from 3 to 5 nodes) during the dinner rush. A bad release stalled safely and one `rollout undo` fixed it. That's Kubernetes doing its job: you describe what you want, it keeps it that way.",
  engine: k8sEngine,
  missions: [
    // ACT 1 · Meet the cluster
    {
      id: "nodes", act: 0, title: "Meet the machines", xp: 10,
      say: "Hey 👋 Welcome to rocket-aks. A cluster is a group of machines (nodes) run by a control plane. Let's see the machines first.",
      brief: "List the cluster's nodes.",
      hints: ["kubectl get nodes", "kubectl get pods -A"],
      learn: "Each node is a VM with a kubelet that runs pods for the control plane. On AKS, Azure runs the control plane for you. `kubectl get pods -A` shows the system pods (DNS, kube-proxy, metrics) that keep the cluster itself working.",
      check: (_, l) => l.ok && ran(l, /^kubectl\s+get\s+(nodes|node|no)\b/),
    },
    {
      id: "ns", act: 0, title: "A room of our own", xp: 15,
      say: "Don't dump things in `default`. Make a namespace for the pizza apps and make it your default, so you don't have to type -n every time.",
      brief: "Create the `pizza` namespace and switch your context to it.",
      hints: ["kubectl create namespace pizza", "kubectl config set-context --current --namespace=pizza"],
      learn: "A namespace is a folder for cluster objects: names only need to be unique inside it, and you can give each team its own permissions and quotas. Your prompt now shows `pizza`.",
      check: (s) => s.ns === "pizza" && s.namespaces.includes("pizza"),
    },
    // ACT 2 · First deploy
    {
      id: "apply", act: 1, title: "Describe what you want", xp: 15,
      say: "Leo wrote deployment.yaml. Read it, then hand it to the cluster. You don't say HOW to start pods, you say WHAT you want: 2 copies of this image.",
      brief: "Apply `deployment.yaml`.",
      hints: ["cat deployment.yaml", "kubectl apply -f deployment.yaml"],
      learn: "`apply` sends the desired state to the api-server, which stores it in etcd. The Deployment controller creates a ReplicaSet, which creates Pods; the scheduler picks a node for each one; the kubelet on that node starts the container.",
      check: (s) => !!menu(s),
    },
    {
      id: "pull", act: 1, title: "Something's wrong", xp: 10,
      say: "Check on your pods. Are they Running?",
      brief: "List the pods in `pizza`.",
      hints: ["kubectl get pods"],
      learn: "ErrImagePull / ImagePullBackOff = the node couldn't download the image. Usual suspects: a typo in the name or tag, a tag that was never pushed, or the cluster not being allowed to read the registry.",
      check: (_, l) => ran(l, /^kubectl\s+get\s+(pods|po|pod)\b/) && said(l, /ImagePullBackOff|ErrImagePull/),
    },
    {
      id: "describe", act: 1, title: "Read the events", xp: 15,
      say: "`describe` is your best friend: at the bottom are the Events, the cluster's diary for this pod. What exactly failed?",
      brief: "Describe a menu-api pod and find the pull error.",
      hints: ["kubectl describe pod menu-api"],
      learn: "The event says `menu-api:1.2: not found (manifest unknown)`. Leo hasn't pushed 1.2 yet; the registry only has 1.0 and 1.1. describe → Events answers most 'why isn't my pod running?' questions.",
      check: (_, l) => ran(l, /^kubectl\s+describe\b/) && said(l, /manifest unknown/),
    },
    {
      id: "image", act: 1, title: "Point at a real image", xp: 20,
      say: "Use the version that exists. Change the deployment's image to 1.1 straight from the command line.",
      brief: `Set the image to \`${IMG("1.1")}\`.`,
      hints: [`kubectl set image deployment/menu-api menu-api=${IMG("1.1")}`, "kubectl get pods"],
      learn: "Changing the pod template (here the image) starts a rollout: new pods with the new template, old ones removed. Careful: deployment.yaml in Git still says 1.2. The cluster and your file now disagree (that's called drift).",
      check: (s) => menu(s)?.image === IMG("1.1"),
    },
    {
      id: "cfgerr", act: 1, title: "Missing ingredients", xp: 15,
      say: "New error! The image pulled fine, but the container won't even start. Describe a pod again.",
      brief: "Find out why the container can't be created.",
      hints: ["kubectl get pods", "kubectl describe pod menu-api"],
      learn: "CreateContainerConfigError: the pod asks for environment variables from a ConfigMap (`menu-config`) and a Secret (`db-secret`) that don't exist in this namespace yet. Config lives outside the image, so the same image runs everywhere.",
      check: (_, l) => said(l, /configmap "menu-config" not found|secret "db-secret" not found/),
    },
    {
      id: "config", act: 1, title: "Config and secrets", xp: 35, boss: true,
      say: "Create both: the ConfigMap from configmap.yaml (database host, feature flags) and a Secret with the DB password. Kubernetes will retry the pods by itself.",
      brief: "Create `menu-config` and `db-secret`, and get 2/2 pods Running.",
      hints: ["kubectl apply -f configmap.yaml", "kubectl create secret generic db-secret --from-literal=DB_PASSWORD=pizza", "kubectl get pods"],
      learn: "ConfigMap = plain settings. Secret = sensitive values, but only base64-encoded (try `kubectl get secret db-secret -o yaml`). Real protection comes from RBAC and encryption at rest, or Azure Key Vault. The kubelet kept retrying and the pods started as soon as both existed.",
      check: (s) => readyPods(s, "pizza", "menu-api").length >= 2,
    },
    // ACT 3 · Open the door
    {
      id: "heal", act: 2, title: "Self-healing", xp: 20,
      setup: (s) => ({ state: { ...s, mark: s.clock } }),
      say: "Watch the magic trick. Delete one of the pods. Then look again.",
      brief: "Delete a menu-api pod and watch it come back.",
      hints: ["kubectl delete pod menu-api", "kubectl get pods"],
      learn: "The ReplicaSet wants 2 pods, sees 1, creates a new one (new name, new IP). Pods are disposable. That's why you never talk to a pod directly: you talk to a Service.",
      check: (s, l) => ran(l, /^kubectl\s+(delete|get)\b/) && readyPods(s, "pizza", "menu-api").length >= 2 && s.pods.some((p) => p.dep === "menu-api" && p.born > s.mark),
    },
    {
      id: "svc", act: 2, title: "One stable address", xp: 30, boss: true,
      say: "Pods come and go, IPs change. A Service gives them one stable name and load-balances across the READY ones. Create it, forward a local port to it, and order the menu.",
      brief: "Apply `service.yaml`, port-forward 8080 → 80, and curl `/menu`.",
      hints: ["cat service.yaml", "kubectl apply -f service.yaml", "kubectl get endpoints menu-api", "kubectl port-forward svc/menu-api 8080:80", "curl localhost:8080/menu"],
      learn: "A ClusterIP Service = a stable virtual IP + DNS name (`menu-api.pizza.svc.cluster.local`) that picks pods by label (`app: menu-api`). Endpoints = the pods it currently sends to. port-forward is a dev tunnel; real users come in through a LoadBalancer Service or an Ingress.",
      check: (_, l) => said(l, /servedBy/),
    },
    // ACT 4 · Healthy & right-sized
    {
      id: "oom", act: 3, title: "Killed for eating too much", xp: 20,
      setup: (s) => {
        const st = structuredClone(s);
        st.cms["pizza/menu-config"] = { ...(st.cms["pizza/menu-config"] ?? {}), MENU_CACHE: "on" };
        st.files["configmap.yaml"] = st.files["configmap.yaml"].replace('MENU_CACHE: "off"', 'MENU_CACHE: "on"');
        const d = menu(st);
        if (d) bump(d, "kubectl rollout restart (MENU_CACHE=on)");
        reconcile(st, false);
        return { state: st, out: [L.warn("✎ Leo turned on MENU_CACHE in the ConfigMap and restarted the deployment. A new pod keeps restarting…")] };
      },
      say: "Leo switched on the menu photo cache. The new pod keeps restarting. Find out how it dies. Tip: look at Last State.",
      brief: "Find the reason the new pod's container was killed.",
      hints: ["kubectl get pods", "kubectl describe pod menu-api", "kubectl top pods"],
      learn: "OOMKilled (exit code 137): the container used more memory than its limit (128Mi), so the kernel killed it. Notice the old pods are still serving: a rolling update never removes working pods until the new ones are Ready.",
      check: (_, l) => said(l, /OOMKilled/) && ran(l, /^kubectl\s+describe\b/),
    },
    {
      id: "limits", act: 3, title: "Right-size it", xp: 25,
      say: "The cache needs ~180Mi. Give the container a 256Mi memory limit.",
      brief: "Raise the memory limit to 256Mi and get the rollout healthy.",
      hints: ["kubectl set resources deployment/menu-api --limits=memory=256Mi", "kubectl get pods"],
      learn: "requests = what the scheduler reserves on a node (used to decide where a pod fits). limits = the ceiling: go over the memory limit and you're killed. Set requests to normal use and the memory limit a bit above the peak.",
      check: (s) => (menu(s)?.limMem ?? 0) >= 200 && settled(s),
    },
    {
      id: "probe", act: 3, title: "Running but not ready", xp: 20,
      setup: (s) => {
        const st = structuredClone(s);
        st.files["deployment.yaml"] = DEPLOYMENT.replace("menu-api:1.2", "menu-api:1.1").replace(/limits:\n(\s+)memory: 128Mi/, "limits:\n$1memory: 256Mi").replace("path: /health", "path: /healthz");
        apply(st, ["-f", "deployment.yaml"]);
        reconcile(st, false);
        return { state: st, out: [L.warn("✎ Leo synced deployment.yaml with your hand fixes (image 1.1, 256Mi), added a readiness probe and applied it. One new pod says 0/1…")] };
      },
      say: "Good news: Leo put your fixes back into the YAML, so cluster and Git agree again. Bad news: his new pod is Running but 0/1 ready. Describe it.",
      brief: "Find out why the new pod never becomes Ready.",
      hints: ["kubectl get pods", "kubectl describe pod menu-api"],
      learn: "A readiness probe asks 'can you take traffic?' every 10s. It calls /healthz, but the app answers on /health → 404 → not ready → the Service won't send it traffic and the rollout waits. A liveness probe is different: fail it and the container is restarted.",
      check: (_, l) => said(l, /Readiness probe failed/),
    },
    {
      id: "probefix", act: 3, title: "Fix it in the file", xp: 30, boss: true,
      say: "Fix the path in deployment.yaml (that file is what goes into Git), apply it, and watch the rollout finish.",
      brief: "Change `/healthz` to `/health` in deployment.yaml, apply, and finish the rollout.",
      hints: ["sed -i 's#/healthz#/health#' deployment.yaml", "kubectl apply -f deployment.yaml", "kubectl rollout status deployment/menu-api"],
      learn: "Fixes belong in the file, not only in the cluster: next time someone applies the YAML, a hand-made fix would be undone. In the GitOps module, ArgoCD makes Git the only way changes happen.",
      check: (s) => menu(s)?.probe === "/health" && settled(s),
    },
    // ACT 5 · Dinner rush
    {
      id: "scale", act: 4, title: "Three is safer than two", xp: 15,
      say: "18:40. Before the rush, run 3 copies so losing one pod or one node still leaves plenty.",
      brief: "Scale menu-api to 3 replicas.",
      hints: ["kubectl scale deployment/menu-api --replicas=3", "kubectl get pods -o wide"],
      learn: "Manual scaling changes `replicas`. With -o wide you see each pod's node: Kubernetes spreads them so one dead node doesn't take everything down.",
      check: (s) => menu(s)?.replicas === 3 && readyPods(s, "pizza", "menu-api").length === 3,
    },
    {
      id: "hpa", act: 4, title: "Hire an autoscaler", xp: 20,
      say: "We can't guess tonight's traffic. Let a HorizontalPodAutoscaler do it: keep average CPU around 60%, between 3 and 10 pods.",
      brief: "Autoscale menu-api: 60% CPU, min 3, max 10.",
      hints: ["kubectl autoscale deployment menu-api --cpu-percent=60 --min=3 --max=10", "kubectl get hpa"],
      learn: "The HPA reads CPU from metrics-server every 15s and sets replicas = current × (actual ÷ target). It works only because the pods declare CPU requests: 60% means 60% of the 500m each pod asked for. (Same thing as YAML: hpa.yaml.)",
      check: (s) => !!s.hpa && s.hpa.max >= 10 && s.hpa.min >= 3,
    },
    {
      id: "rush", act: 4, title: "19:00 · The dinner rush", xp: 35, boss: true,
      setup: (s) => ({ state: { ...s, load: true, hpa: s.hpa ? { ...s.hpa, seen: s.clock + 1 } : s.hpa }, out: [L.red("🍕🍕🍕 19:00 · orders ×6 · CPU climbing on every menu-api pod")] }),
      say: "Here it comes. Watch the HPA: check it, then check again. How many pods does it want?",
      brief: "Watch the HPA scale menu-api up (run `kubectl get hpa` more than once).",
      hints: ["kubectl get hpa", "kubectl get hpa", "kubectl get pods"],
      learn: "At 180% of target the HPA asked for 9 pods. More pods = less work each, until CPU is back near 60%. No pager, no human, no 19:05 panic.",
      check: (s) => (menu(s)?.replicas ?? 0) >= 9,
    },
    {
      id: "nodes2", act: 4, title: "The cluster grows too", xp: 25,
      say: "Some of the new pods were Pending: the nodes were full. Look at the nodes now.",
      brief: "Find the nodes the cluster autoscaler added, and check no pod is still Pending.",
      hints: ["kubectl get pods -o wide", "kubectl describe pod menu-api", "kubectl get nodes"],
      learn: "HPA adds pods; the cluster autoscaler adds NODES when pods can't fit (FailedScheduling: Insufficient cpu). On AKS it's one flag on the node pool. When the rush ends it removes idle nodes again (after ~10 minutes).",
      check: (s, l) => ran(l, /^kubectl\s+get\s+(nodes|pods)/) && s.nodes.length >= 5 && !s.pods.some((p) => p.phase === "Pending"),
    },
    // ACT 6 · Ship safely
    {
      id: "bad", act: 5, title: "A release goes wrong", xp: 25,
      setup: (s) => ({ state: { ...s, load: false, registry: [...s.registry, IMG("1.2")] }, out: [L.ok("21:00 · rush over, the HPA is scaling back to 3"), L.warn(`✎ Leo finally pushed ${IMG("1.2")} with the new price formatting`)] }),
      say: "Leo pushed 1.2. Roll it out and watch the rollout status.",
      brief: "Update to 1.2 and check the rollout status.",
      hints: [`kubectl set image deployment/menu-api menu-api=${IMG("1.2")}`, "kubectl rollout status deployment/menu-api", "kubectl get pods"],
      learn: "The rollout STALLED instead of breaking the site: one new pod crashes, the 3 old ones keep serving because the new one never became Ready. That's maxSurge/maxUnavailable plus readiness working together.",
      check: (s, l) => menu(s)?.image === IMG("1.2") && said(l, /exceeded its progress deadline|CrashLoopBackOff/),
    },
    {
      id: "undo", act: 5, title: "Roll it back", xp: 35, boss: true,
      say: "Read the crashing pod's logs so Leo knows what to fix, then roll back. One command.",
      brief: "Check the logs, then undo the rollout back to 1.1.",
      hints: ["kubectl logs deploy/menu-api", "kubectl rollout undo deployment/menu-api", "kubectl rollout history deployment/menu-api"],
      learn: "`rollout undo` goes back to the previous pod template (Kubernetes keeps old ReplicaSets for exactly this). Rollback first, debug later: users get a working menu in seconds, and Leo has the stack trace.",
      check: (s) => menu(s)?.image === IMG("1.1") && settled(s),
    },
    {
      id: "helm", act: 5, title: "Install a whole app with Helm", xp: 25,
      say: "Last thing: we need a Redis cache. Nobody hand-writes 400 lines of Redis YAML. Use the Helm chart.",
      brief: "Add the bitnami repo and install Redis as release `cache`.",
      hints: ["helm repo add bitnami https://charts.bitnami.com/bitnami", "helm install cache bitnami/redis --set architecture=standalone", "helm list"],
      learn: "A chart = templates + default values; `--set` (or a values.yaml) overrides them. Helm renders the YAML, applies it, and records a numbered release so you can upgrade and roll back as one unit.",
      check: (s) => s.rels.some((r) => r.name === "cache") && readyPods(s, "pizza", "cache-redis-master").length === 1,
    },
    {
      id: "helmback", act: 5, title: "Helm rollback", xp: 40, boss: true,
      setup: (s) => {
        const r = runK8s(s, "helm upgrade cache bitnami/redis --set image.tag=8.9.9");
        return { state: r.state, out: [L.warn("✎ Leo tried an upgrade: helm upgrade cache bitnami/redis --set image.tag=8.9.9 · the cache pod looks unhappy…")] };
      },
      say: "Leo's upgrade used a Redis tag that doesn't exist. Look at the release history and roll the cache back to revision 1.",
      brief: "Roll the `cache` release back to revision 1 and get Redis ready again.",
      hints: ["kubectl get pods", "helm history cache", "helm rollback cache 1", "kubectl get pods"],
      learn: "helm history = every version of the release with its values. helm rollback = re-apply an old revision as a NEW revision (3), so history is never lost. Charts make installs repeatable; revisions make them reversible.",
      check: (s) => (s.rels.find((r) => r.name === "cache")?.rev ?? 0) >= 3 && readyPods(s, "pizza", "cache-redis-master").length === 1,
    },
  ],
};
