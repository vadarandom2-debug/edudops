import { PALETTE, type SceneSpec, type SEdge, type SNode, type SPlane, type STag } from "./scene";
import { findDep, nodeUse, readyPods, shortNode, type K8sState, type Pod } from "./k8s";

const podColor = (p: Pod) =>
  p.phase === "Running" ? (p.ready ? PALETTE.green : PALETTE.amber)
  : p.phase === "Pending" ? PALETTE.dim
  : p.phase === "ImagePullBackOff" || p.phase === "ErrImagePull" ? PALETTE.pink
  : PALETTE.red;

// The cluster as a little city: the control plane floats above, worker nodes are platforms,
// pods are boxes coloured by health, the Service is a beacon that routes traffic to READY pods.
export function k8sScene(s: K8sState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [], planes: SPlane[] = [];
  const W = 5.2;
  const xs = (i: number) => (i - (s.nodes.length - 1) / 2) * W;

  // control plane
  nodes.push({ key: "cp", pos: [0, 4.2, -8], shape: "island", scale: [3.6, 1, 2.2], color: PALETTE.violet, label: "control plane (managed by Azure)", lo: [0, -0.4, 2.6], big: true });
  nodes.push({ key: "cp:api", pos: [0, 5.1, -8], shape: "orb", size: 1.3, color: PALETTE.violet, label: "api-server", lo: [0, 0.75, 0], ring: PALETTE.white });
  nodes.push({ key: "cp:etcd", pos: [-2.4, 5.0, -8], shape: "tower", scale: [1, 1.4, 1], color: PALETTE.gold, label: "etcd", lo: [0, -0.9, 0.4] });
  nodes.push({ key: "cp:sched", pos: [2.4, 4.9, -8.4], shape: "orb", size: 0.8, color: PALETTE.cyan, label: "scheduler", lo: [0, -0.5, 0] });
  nodes.push({ key: "cp:ctrl", pos: [1.3, 4.9, -6.6], shape: "orb", size: 0.8, color: PALETTE.cyan, label: "controllers", lo: [0, -0.5, 0] });
  for (const k of ["cp:etcd", "cp:sched", "cp:ctrl"]) edges.push({ key: `e:${k}`, a: "cp:api", b: k, color: PALETTE.violet, opacity: 0.7, thick: 1.4 });
  tags.push({ key: "t:ns", at: "cp:api", text: `namespace: ${s.ns}`, color: s.ns === "pizza" ? PALETTE.amber : PALETTE.dim });

  // worker nodes
  s.nodes.forEach((n, i) => {
    const fresh = n.born > 0;
    planes.push({ key: `p:${n.name}`, center: [xs(i), -0.4, 0], size: [4.6, 4.6], color: fresh ? PALETTE.gold : PALETTE.cyan, label: `${shortNode(n.name)} · ${(nodeUse(s, n) / 1000).toFixed(1)}/${(n.alloc / 1000).toFixed(1)} cpu` });
    nodes.push({ key: `node:${n.name}`, pos: [xs(i) - 1.8, 0.3, -1.8], shape: "orb", size: 0.55, color: fresh ? PALETTE.gold : PALETTE.cyan, label: "kubelet", lo: [0, -0.45, 0] });
    edges.push({ key: `e:kubelet:${n.name}`, a: "cp:api", b: `node:${n.name}`, color: PALETTE.dim, opacity: 0.45, thick: 1 });
    if (fresh) tags.push({ key: `t:new:${n.name}`, at: `node:${n.name}`, text: "✨ added by autoscaler", color: PALETTE.gold });
  });

  // pods
  const slot: Record<string, number> = {};
  const pending: Pod[] = [];
  for (const p of s.pods) {
    if (!p.node) { pending.push(p); continue; }
    const i = s.nodes.findIndex((n) => n.name === p.node);
    const k = (slot[p.node] = (slot[p.node] ?? -1) + 1);
    const d = findDep(s, p.dep, p.ns);
    const bad = !(p.phase === "Running" && p.ready);
    nodes.push({
      key: `pod:${p.name}`, pos: [xs(i) - 0.9 + (k % 3) * 1.15, 0.55, -0.5 + Math.floor(k / 3) * 1.4], shape: "cube", size: 0.82, color: podColor(p),
      ring: d?.sts ? PALETTE.violet : undefined, pulse: bad && p.phase !== "Pending", label: p.name.length > 16 ? "…" + p.name.slice(-11) : p.name,
      sub: p.phase === "Running" ? (p.ready ? (d?.image.split(":").pop() ?? "") : "not ready") : p.last === "OOMKilled" ? "OOMKilled" : p.phase, lo: [0, -0.62, 0.5],
    });
  }
  pending.forEach((p, i) => nodes.push({ key: `pod:${p.name}`, pos: [(i - (pending.length - 1) / 2) * 1.2, 2.6, -4.4], shape: "cube", size: 0.7, color: PALETTE.dim, pulse: true, label: "Pending", lo: [0, -0.55, 0] }));
  if (pending.length) tags.push({ key: "t:pending", at: `pod:${pending[0].name}`, text: `⏳ ${pending.length} pod${pending.length > 1 ? "s" : ""} waiting for room`, color: PALETTE.pink });

  // services route only to READY pods
  for (const x of s.svcs) {
    nodes.push({ key: "svc", pos: [0, 1.4, 5.6], shape: "orb", size: 1.4, color: PALETTE.cyan, label: `Service ${x.name}`, sub: `:${x.port} → :${x.target}`, lo: [0, -0.9, 0], ring: PALETTE.cyan });
    for (const p of readyPods(s, x.ns, x.app)) edges.push({ key: `e:svc:${p.name}`, a: "svc", b: `pod:${p.name}`, color: PALETTE.cyan, opacity: 0.75, thick: 1.5 });
    if (s.pf) tags.push({ key: "t:pf", at: "svc", text: `🔌 localhost:${s.pf.port}`, color: PALETTE.cyan });
    if (!readyPods(s, x.ns, x.app).length) tags.push({ key: "t:noep", at: "svc", text: "⚠ no ready endpoints", color: PALETTE.red, stack: 1 });
  }
  if (s.hpa) {
    const d = findDep(s, s.hpa.dep, s.hpa.ns);
    const at = s.svcs.length ? "svc" : "cp:api";
    tags.push({ key: "t:hpa", at, text: `📈 HPA ${s.load ? "🔥 dinner rush" : "calm"} · ${d?.replicas ?? 0} pods (${s.hpa.min}–${s.hpa.max})`, color: s.load ? PALETTE.amber : PALETTE.green, stack: 2 });
  }
  for (const r of s.rels) tags.push({ key: `t:rel:${r.name}`, at: "cp:api", text: `⎈ helm: ${r.name} rev ${r.rev}`, color: PALETTE.violet, stack: 1 });

  return { nodes, edges, tags, planes, focus: [0, 1.2, -1], dist: Math.max(26, s.nodes.length * 6 + 8) };
}
