import { PALETTE, type SceneSpec, type SNode, type SEdge, type STag, type SPlane } from "./scene";
import { diff, liveOf, status, tag, type ArgoState } from "./argo";

/** Left: Git. Middle: ArgoCD and its apps. Right: the cluster, one island per namespace. */
export function argoScene(s: ArgoState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [];
  const planes: SPlane[] = [
    { key: "p:git", center: [-11.5, -0.6, 0], size: [8, 6], color: PALETTE.violet, label: "Git · rocket-pizza-gitops (the truth)" },
    { key: "p:k8s", center: [9.5, -0.6, 0], size: [8, 14], color: PALETTE.green, label: "AKS cluster (what's running)" },
  ];
  const g = s.repo;

  // Git: the newest commits on the server's main, and your laptop
  const chain: string[] = [];
  for (let id: string | undefined = g.remote.main; id && chain.length < 4; id = g.commits[id]?.parent) chain.unshift(id);
  chain.forEach((id, i) => {
    const c = g.commits[id];
    nodes.push({ key: `c:${id}`, pos: [-14 + i * 1.7, 0.2, 0.8], shape: "orb", size: 0.7, color: /^Revert/.test(c.msg) ? PALETTE.gold : c.author.includes("bot") ? PALETTE.cyan : PALETTE.violet, label: c.msg.length > 18 ? c.msg.slice(0, 17) + "…" : c.msg, sub: id, lo: [0, -0.5, 0.4] });
    if (i) edges.push({ key: `e:c${i}`, a: `c:${chain[i - 1]}`, b: `c:${id}`, color: PALETTE.violet, thick: 1.4 });
  });
  nodes.push({ key: "git", pos: [-11.5, 2.8, -1.6], shape: "cube", size: 1, color: PALETTE.violet, label: "🗂 main", sub: g.remote.main, lo: [0, -0.8, 0] });
  if (chain.length) edges.push({ key: "e:git", a: "git", b: `c:${chain[chain.length - 1]}`, color: PALETTE.violet, opacity: 0.6, thick: 1.2 });
  const ahead = g.branches[g.head] !== g.remote[g.head];
  nodes.push({ key: "local", pos: [-15.5, 2.2, 2.6], shape: "orb", size: 0.8, color: ahead ? PALETTE.amber : PALETTE.dim, label: "💻 your laptop", sub: ahead ? `${g.head} · not pushed` : g.head, lo: [0, -0.6, 0] });
  const openPr = s.prs.find((p) => p.status === "active");
  if (openPr) tags.push({ key: "t:pr", at: "git", text: `PR ${openPr.id} open: ${openPr.source}`, color: PALETTE.pink });

  // ArgoCD itself
  nodes.push({ key: "argo", pos: [-4.5, 1.6, 0], shape: "orb", size: 1.4, color: !s.installed ? PALETTE.dim : s.loggedIn ? PALETTE.cyan : PALETTE.violet, dim: !s.installed, pulse: s.installed && !s.loggedIn, label: "🐙 Argo CD", sub: !s.nsArgo ? "not installed" : !s.installed ? "namespace ready" : s.loggedIn ? "logged in" : "installed", lo: [0, -1, 0] });
  if (s.installed) edges.push({ key: "e:watch", a: "git", b: "argo", color: PALETTE.violet, opacity: 0.55, thick: 1.4 });

  // Applications and their namespaces
  const apps = Object.values(s.apps);
  const leaves = apps.filter((a) => !apps.some((k) => k.parent === a.name));
  const roots = apps.filter((a) => apps.some((k) => k.parent === a.name));
  leaves.forEach((a, i) => {
    const z = (i - (leaves.length - 1) / 2) * 3.4;
    const st = status(s, a);
    const drift = diff(s, a).length > 0 && a.synced === g.remote.main;
    const color = st.health === "Degraded" ? PALETTE.red : st.sync === "OutOfSync" ? PALETTE.amber : st.health === "Missing" ? PALETTE.dim : PALETTE.green;
    nodes.push({ key: `app:${a.name}`, pos: [1.2, 0.4, z], shape: "cube", size: 0.95, color, pulse: st.health === "Degraded" || drift, label: a.name, sub: `${st.sync} · ${st.health}`, lo: [0, -0.75, 0.6], big: true });
    edges.push({ key: `e:a:${a.name}`, a: "argo", b: `app:${a.name}`, color: a.auto ? PALETTE.cyan : PALETTE.dim, opacity: 0.6, thick: a.auto ? 1.8 : 1 });
    if (a.auto) tags.push({ key: `t:auto:${a.name}`, at: `app:${a.name}`, text: `🔄 auto${a.selfHeal ? " · self-heal" : ""}${a.prune ? " · prune" : ""}`, color: PALETTE.cyan });
    if (drift) tags.push({ key: `t:drift:${a.name}`, at: `app:${a.name}`, text: "⚠ drift: cluster ≠ Git", color: PALETTE.red, stack: 1 });
    // the namespace island with its live objects
    const live = liveOf(s, a);
    nodes.push({ key: `ns:${a.ns}`, pos: [9.5, 0, z], shape: "island", scale: [2.8, 1, 1.4], color: a.ns === "pizza-prod" || a.ns === "pizza" ? PALETTE.green : PALETTE.cyan, label: `ns/${a.ns}`, lo: [0, -0.25, 1.6], big: true, dim: !live.length });
    edges.push({ key: `e:n:${a.name}`, a: `app:${a.name}`, b: `ns:${a.ns}`, color, opacity: 0.55, thick: 1.4 });
    live.forEach((o, j) => {
      const k = `obj:${a.ns}:${o.kind}/${o.name}`;
      const x = 7.9 + j * 1.15;
      const sick = o.kind === "Deployment" && !s.acr.includes(tag(o.image));
      const oc = sick ? PALETTE.red : o.kind === "Deployment" ? PALETTE.green : o.kind === "ConfigMap" ? PALETTE.gold : o.kind === "CronJob" ? PALETTE.pink : PALETTE.violet;
      if (o.kind === "Deployment") {
        nodes.push({ key: k, pos: [x, 0.75, z], shape: "tower", scale: [0.55, 1.1, 0.55], color: oc, pulse: sick, label: `menu-api:${tag(o.image)}`, lo: [0, 0.9, 0] });
        for (let p = 0; p < (o.replicas ?? 1); p++) nodes.push({ key: `${k}:pod${p}`, pos: [x - 0.6 + (p % 3) * 0.6, 1.7 + Math.floor(p / 3) * 0.55, z + 0.8], shape: "orb", size: 0.38, color: sick ? PALETTE.red : PALETTE.green, pulse: sick });
      } else nodes.push({ key: k, pos: [x, 0.45, z], shape: o.kind === "ConfigMap" ? "slab" : "cube", size: 0.5, color: oc, label: o.kind === "CronJob" ? "🎃 promo" : o.kind === "Service" ? "svc" : "config" });
    });
  });
  roots.forEach((r) => {
    const st = status(s, r);
    nodes.push({ key: `app:${r.name}`, pos: [-1.2, 3.6, 0], shape: "cube", size: 1.1, color: st.health === "Degraded" ? PALETTE.red : PALETTE.gold, label: `🌳 ${r.name}`, sub: "app of apps", lo: [0, -0.8, 0] });
    edges.push({ key: `e:root`, a: "argo", b: `app:${r.name}`, color: PALETTE.gold, opacity: 0.6, thick: 1.4 });
    apps.filter((k) => k.parent === r.name).forEach((k) => edges.push({ key: `e:r:${k.name}`, a: `app:${r.name}`, b: `app:${k.name}`, color: PALETTE.gold, opacity: 0.5, thick: 1.2 }));
  });
  return { nodes, edges, tags, planes, focus: [-1.5, 0.8, 0], dist: leaves.length > 2 ? 36 : 31 };
}
