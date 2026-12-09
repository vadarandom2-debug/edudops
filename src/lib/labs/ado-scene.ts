import { PALETTE, type SceneSpec, type SNode, type SEdge, type STag, type SPlane } from "./scene";
import { latest, selfHosted, PIPE, type AdoState, type StageStatus } from "./ado";

const tone = (st?: StageStatus | "none") =>
  st === "succeeded" ? PALETTE.green : st === "failed" ? PALETTE.red : st === "waiting" ? PALETTE.gold : st === "skipped" ? PALETTE.dim : PALETTE.violet;

/** Left: the repo. Middle: a conveyor of stages. Right: the AKS cluster. */
export function adoScene(s: AdoState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [];
  const planes: SPlane[] = [
    { key: "p:repo", center: [-13, -0.6, 0], size: [7, 5.4], color: PALETTE.violet, label: "Azure Repos · menu-api" },
    { key: "p:pipe", center: [1.5, -0.6, 0], size: [17, 5.4], color: PALETTE.cyan, label: "Azure Pipelines · menu-api" },
    { key: "p:aks", center: [15.5, -0.6, 0], size: [6, 9], color: PALETTE.green, label: "AKS · aks-rocketpizza" },
  ];
  const g = s.repo;

  // repo: the last commits on main (pushed = violet, only on your laptop = amber)
  const chain: string[] = [];
  for (let id: string | undefined = g.branches[g.head]; id && chain.length < 4; id = g.commits[id]?.parent) chain.unshift(id);
  chain.forEach((id, i) => {
    const c = g.commits[id];
    const pushed = Object.values(g.remote).includes(id) || chain.slice(i + 1).some((x) => Object.values(g.remote).includes(x));
    nodes.push({ key: `c:${id}`, pos: [-15.6 + i * 1.75, 0.2, 0.6], shape: "orb", size: 0.75, color: pushed ? PALETTE.violet : PALETTE.amber, label: c.msg.length > 20 ? c.msg.slice(0, 19) + "…" : c.msg, sub: id, ring: id === g.branches[g.head] ? PALETTE.white : undefined, lo: [0, -0.5, 0.4] });
    if (i) edges.push({ key: `e:c${i}`, a: `c:${chain[i - 1]}`, b: `c:${id}`, color: PALETTE.violet, thick: 1.6 });
  });
  nodes.push({ key: "wi", pos: [-13, 2.8, -2.2], shape: "cube", size: 0.8, color: s.wi.state === "Resolved" ? PALETTE.green : PALETTE.pink, label: "📋 Story #4711", sub: s.wi.state, lo: [0, -0.7, 0] });
  s.wi.links.filter((c) => chain.includes(c)).forEach((c) => edges.push({ key: `e:wi:${c}`, a: "wi", b: `c:${c}`, color: PALETTE.pink, opacity: 0.6, thick: 1 }));

  // the conveyor: one slab per stage of the newest run
  const run = latest(s);
  const names = ["Build", "Deploy_Staging", "Deploy_Prod"];
  const X: Record<string, number> = { Build: -4.6, Deploy_Staging: 1.6, Deploy_Prod: 8.4 };
  for (const n of names) {
    const st = run?.stages.find((x) => x.name === n);
    const status: StageStatus | "none" = run?.error && n === "Build" ? "failed" : st?.status ?? "none";
    nodes.push({ key: `st:${n}`, pos: [X[n], 0, 0], shape: "slab", scale: [2.6, 0.35, 2], color: st || (run?.error && n === "Build") ? tone(status) : PALETTE.dim, dim: !st && !(run?.error && n === "Build"), label: n.replace("_", " "), sub: st ? `${status}${st.attempt > 1 ? ` · try ${st.attempt}` : ""}` : n === "Build" && run?.error ? "rejected" : "not in YAML yet", lo: [0, -0.4, 1.3], big: true, pulse: status === "failed" || status === "waiting" });
    st?.steps.forEach((x, i) => nodes.push({ key: `sp:${n}:${i}`, pos: [X[n] + (i - (st.steps.length - 1) / 2) * 0.55, 0.85, 0], shape: "cube", size: 0.32, color: x.ok === null ? PALETTE.dim : x.ok ? PALETTE.green : PALETTE.red, pulse: x.ok === false }));
  }
  edges.push({ key: "e:b-s", a: "st:Build", b: "st:Deploy_Staging", color: PALETTE.cyan, opacity: 0.5, thick: 1.4 });
  edges.push({ key: "e:s-g", a: "st:Deploy_Staging", b: "gate", color: PALETTE.cyan, opacity: 0.5, thick: 1.4 });
  edges.push({ key: "e:g-p", a: "gate", b: "st:Deploy_Prod", color: PALETTE.cyan, opacity: 0.5, thick: 1.4 });
  if (chain.length && run) edges.push({ key: "e:trig", a: `c:${run.sha in g.commits && chain.includes(run.sha) ? run.sha : chain[chain.length - 1]}`, b: "st:Build", color: PALETTE.cyan, opacity: 0.8, thick: 2 });
  if (run?.error) tags.push({ key: "t:err", at: "st:Build", text: "✗ YAML rejected at queue time", color: PALETTE.red });
  if (run?.status === "notStarted") tags.push({ key: "t:q", at: "st:Build", text: "○ queued · no agent online", color: PALETTE.gold });

  // the approval gate between staging and prod
  const prod = run?.stages.find((x) => x.name === "Deploy_Prod");
  nodes.push({ key: "gate", pos: [5, 1.1, 0], shape: "tower", scale: [0.55, 2.4, 0.55], color: prod?.status === "waiting" ? PALETTE.gold : prod?.status === "succeeded" ? PALETTE.green : PALETTE.dim, pulse: prod?.status === "waiting" });
  tags.push({ key: "t:gate", at: "gate", text: prod?.status === "waiting" ? "🚦 waiting for Leo" : prod?.status === "succeeded" ? "🚦 approved" : "🚦 approval: production", color: prod?.status === "waiting" ? PALETTE.gold : prod?.status === "succeeded" ? PALETTE.green : "#9b95b3" });

  // who runs the jobs
  const tree = g.commits[g.remote.main]?.files ?? {};
  const hosted = !selfHosted(tree[PIPE] ?? "");
  nodes.push({ key: "agent", pos: [-4.6, 3.2, -2.2], shape: "orb", size: 0.9, color: hosted || s.agentOnline ? PALETTE.cyan : PALETTE.red, pulse: !hosted && !s.agentOnline, label: hosted ? "🤖 Microsoft-hosted" : "🖥 rp-agent-01", sub: hosted ? "fresh VM per job" : s.agentOnline ? "online" : "offline", lo: [0, -0.7, 0] });
  edges.push({ key: "e:agent", a: "agent", b: "st:Build", color: hosted || s.agentOnline ? PALETTE.cyan : PALETTE.red, opacity: 0.45, thick: 1 });

  // registry and vault
  nodes.push({ key: "acr", pos: [-1.5, 0.3, -4.4], shape: "cube", size: 1, color: PALETTE.amber, label: "📦 ACR rocketpizza", sub: `menu-api:${s.acr[s.acr.length - 1]}`, lo: [0, -0.8, 0] });
  s.acr.slice(-3).forEach((t, i) => nodes.push({ key: `img:${t}`, pos: [-2.7 + i * 1.2, 1.4, -4.4], shape: "slab", size: 0.38, color: PALETTE.amber, label: t, lo: [0, 0.35, 0] }));
  edges.push({ key: "e:acr", a: "st:Build", b: "acr", color: PALETTE.amber, opacity: 0.45, thick: 1 });
  const linked = /^\s*- group: rocket-secrets/m.test(tree[PIPE] ?? "");
  const secret = s.vars.DB_PASSWORD?.secret;
  nodes.push({ key: "kv", pos: [4.8, 3.4, -3.6], shape: "cube", size: 0.85, color: linked || secret ? PALETTE.gold : PALETTE.dim, ring: linked ? PALETTE.gold : undefined, label: "🔐 kv-rocketpizza", sub: linked ? "group linked" : "not linked", lo: [0, -0.7, 0] });
  if (linked) edges.push({ key: "e:kv", a: "kv", b: "st:Deploy_Staging", color: PALETTE.gold, opacity: 0.6, thick: 1.2 });
  if (!secret) tags.push({ key: "t:pw", at: "st:Build", text: "⚠ DB_PASSWORD in plain text", color: PALETTE.red, stack: 1 });

  // the cluster: staging and production, two pods each, labelled with the image tag
  (["staging", "production"] as const).forEach((env, k) => {
    const z = k ? -2.6 : 2.6;
    nodes.push({ key: `env:${env}`, pos: [15.5, 0, z], shape: "island", scale: [2.2, 1, 1.7], color: env === "production" ? PALETTE.green : PALETTE.cyan, label: `${env} · menu-api:${s.aks[env]}`, lo: [0, -0.25, 1.9], big: true });
    [0, 1].forEach((i) => nodes.push({ key: `pod:${env}:${i}`, pos: [14.8 + i * 1.4, 0.75, z], shape: "orb", size: 0.6, color: s.aks[env] === "399" ? PALETTE.violet : PALETTE.green, label: i ? undefined : `:${s.aks[env]}` }));
    edges.push({ key: `e:${env}`, a: env === "staging" ? "st:Deploy_Staging" : "st:Deploy_Prod", b: `env:${env}`, color: env === "staging" ? PALETTE.cyan : PALETTE.green, opacity: 0.5, thick: 1.4 });
  });
  return { nodes, edges, tags, planes, focus: [1.2, 0.8, 0], dist: 33 };
}
