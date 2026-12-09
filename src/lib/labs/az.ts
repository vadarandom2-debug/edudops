import { PALETTE, type SceneSpec, type SEdge, type SNode, type SPlane, type STag } from "./scene";

/** Azure lab core: a pretend Azure tenant driven by the az CLI from Cloud Shell. */
export type AzKind = "vm" | "acr" | "aks" | "kv" | "law" | "identity";
export type AzRes = { kind: AzKind; name: string; rg: string; state?: string; extra: Record<string, string> };
export type Role = { who: string; role: string; scope: string };
export type AzState = {
  logged: boolean;
  sub: string;
  groups: Record<string, { location: string; tags: Record<string, string>; sub: string; managedBy?: string }>;
  res: AzRes[];
  roles: Role[];
  secrets: Record<string, string[]>;
  images: string[];
  kube?: string;
  attached: boolean;
  deploys: { name: string; image: string }[];
  budget?: { name: string; amount: number };
  queried: boolean;
  cwd: string;
  pending?: { kind: "group-delete"; rg: string };
};

export const ME = "maya@rocketpizza.example";
export const TENANT = "rocketpizza.example";
export const SUBS = [
  { name: "Leo's Free Trial", id: "00000000-0000-0000-0000-0000000000a1" },
  { name: "Rocket Pizza Dev", id: "00000000-0000-0000-0000-000000000042" },
];
export const MI_PRINCIPAL = "11111111-2222-4333-8444-000000000001";
export const LAW_ID = "a5f3c0de-0000-4000-8000-0000000000aa";
export const subId = (name: string) => SUBS.find((x) => x.name === name)?.id ?? SUBS[0].id;
export const rgId = (s: AzState, rg: string) => `/subscriptions/${subId(s.groups[rg]?.sub ?? s.sub)}/resourceGroups/${rg}`;
const PROVIDER: Record<AzKind, string> = { vm: "Microsoft.Compute/virtualMachines", acr: "Microsoft.ContainerRegistry/registries", aks: "Microsoft.ContainerService/managedClusters", kv: "Microsoft.KeyVault/vaults", law: "Microsoft.OperationalInsights/workspaces", identity: "Microsoft.ManagedIdentity/userAssignedIdentities" };
export const resId = (s: AzState, r: AzRes) => `${rgId(s, r.rg)}/providers/${PROVIDER[r.kind]}/${r.name}`;
export const KV_SCOPE = `/subscriptions/${SUBS[1].id}/resourceGroups/rg-rocketpizza/providers/Microsoft.KeyVault/vaults/kv-rocketpizza-42`;

export function initAz(): AzState {
  return { logged: false, sub: SUBS[0].name, groups: {}, res: [], roles: [], secrets: {}, images: [], attached: false, deploys: [], queried: false, cwd: "~" };
}

/** rough monthly cost in EUR, so the scene can show what things cost */
export function cost(r: AzRes): number {
  if (r.kind === "vm") return r.state === "deallocated" ? 3 : 35;
  return ({ acr: 5, aks: 130, kv: 1, law: 12, identity: 0 } as Record<string, number>)[r.kind] ?? 0;
}

export const podStatus = (s: AzState, image: string) => (/\.azurecr\.io\//.test(image) ? (s.attached && s.images.some((i) => image.endsWith("/" + i)) ? "Running" : "ImagePullBackOff") : "Running");

// ── scene: subscriptions are floors, resource groups islands, resources sit on top ──
const SLOT: Record<AzKind, [number, number]> = { vm: [-3, -1.4], acr: [0, -1.4], aks: [3, -1.4], kv: [-3, 1.6], law: [0, 1.6], identity: [3, 1.6] };
const LOOK: Record<AzKind, { shape: SNode["shape"]; color: string; icon: string }> = {
  vm: { shape: "tower", color: PALETTE.green, icon: "🖥" }, acr: { shape: "cube", color: PALETTE.cyan, icon: "📦" }, aks: { shape: "slab", color: PALETTE.violet, icon: "☸" },
  kv: { shape: "cube", color: PALETTE.gold, icon: "🔐" }, law: { shape: "slab", color: PALETTE.cyan, icon: "📈" }, identity: { shape: "orb", color: PALETTE.pink, icon: "🪪" },
};

export function azScene(s: AzState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [], planes: SPlane[] = [];
  if (!s.logged) return { nodes, edges, tags, planes, focus: [0, 0, 0], dist: 24, empty: "run  az login  to connect to Azure" };
  const X: Record<string, number> = { [SUBS[0].name]: -11, [SUBS[1].name]: 4 };
  for (const sub of SUBS) {
    const cur = sub.name === s.sub;
    planes.push({ key: `p:${sub.name}`, center: [X[sub.name], -0.6, 0], size: sub.name === SUBS[0].name ? [8, 8] : [18, 11], color: cur ? PALETTE.cyan : PALETTE.dim, label: `🔑 subscription · ${sub.name}${cur ? " (selected)" : ""}` });
    nodes.push({ key: `sub:${sub.name}`, pos: [X[sub.name] + (sub.name === SUBS[0].name ? -2.6 : -7.4), 0.4, -3.6], shape: "cube", size: 0.6, color: cur ? PALETTE.cyan : PALETTE.dim, dim: !cur });
  }
  nodes.push({ key: "me", pos: [-3.5, 5.2, -5], shape: "orb", size: 1, color: PALETTE.amber, label: `👤 ${ME.split("@")[0]}`, sub: "you, in Cloud Shell", lo: [0, -0.7, 0] });
  edges.push({ key: "e:me", a: "me", b: `sub:${s.sub}`, color: PALETTE.amber, opacity: 0.9, thick: 2 });

  let total = 0;
  for (const [name, g] of Object.entries(s.groups)) {
    const managed = !!g.managedBy;
    const gx = (X[g.sub] ?? 4) + (managed ? 6.6 : -1.2);
    nodes.push({ key: `rg:${name}`, pos: [gx, 0, managed ? -2.6 : 0], shape: "island", scale: managed ? [1.7, 1, 1.7] : [5.2, 1, 3.9], color: managed ? PALETTE.violet : PALETTE.cyan, label: managed ? "MC_ node group" : `📁 ${name}`, sub: managed ? "made by AKS" : `${g.location}${Object.keys(g.tags).length ? " · " + Object.entries(g.tags).map(([k, v]) => `${k}=${v}`).join(" ") : ""}`, lo: managed ? [0, -0.3, 1.9] : [0, -0.3, 4.1], big: !managed, dim: managed });
    const inside = s.res.filter((r) => r.rg === name);
    for (const r of inside) {
      const [dx, dz] = SLOT[r.kind];
      const look = LOOK[r.kind];
      const c = cost(r);
      total += c;
      const key = `res:${r.kind}:${r.name}`;
      const color = r.kind === "vm" ? (r.state === "deallocated" ? PALETTE.dim : r.state === "stopped" ? PALETTE.amber : PALETTE.green) : look.color;
      nodes.push({
        key, pos: [gx + dx, r.kind === "vm" ? 0.2 + (c / 35) * 1.1 : 0.7, dz], shape: look.shape, size: r.kind === "aks" ? 1.5 : 0.95,
        scale: r.kind === "vm" ? [0.9, Math.max(0.25, (c / 35) * 2.2), 0.9] : undefined, color, pulse: r.kind === "vm" && r.state === "stopped",
        dim: r.kind === "vm" && r.state === "deallocated", label: `${look.icon} ${r.name}`, sub: c ? `~€${c}/mo` : "free", lo: [0, -0.75, 0.9],
      });
      if (r.kind === "vm" && r.state === "stopped") tags.push({ key: `t:${key}`, at: key, text: "⚠ stopped, still billing", color: PALETTE.amber });
      if (r.kind === "vm" && r.state === "deallocated") tags.push({ key: `t:${key}`, at: key, text: "💤 deallocated", color: PALETTE.dim });
      if (r.kind === "aks") {
        for (let i = 0; i < Number(r.extra.nodes ?? 2); i++) {
          const nk = `node:${r.name}:${i}`;
          nodes.push({ key: nk, pos: [gx + dx - 0.6 + i * 1.2, 1.8, dz], shape: "orb", size: 0.45, color: PALETTE.violet, sub: `node ${i + 1}`, lo: [0, -0.35, 0] });
        }
        s.deploys.forEach((d, i) => {
          const st = podStatus(s, d.image);
          const pk = `pod:${d.name}`;
          nodes.push({ key: pk, pos: [gx + dx + (i - (s.deploys.length - 1) / 2) * 0.9, 3.0, dz], shape: "orb", size: 0.42, color: st === "Running" ? PALETTE.green : PALETTE.red, pulse: st !== "Running", label: `pod ${d.name}`, sub: st, lo: [0, -0.4, 0] });
          edges.push({ key: `e:pod:${d.name}`, a: key, b: pk, color: PALETTE.dim, opacity: 0.5, thick: 1 });
          const acr = s.res.find((x) => x.kind === "acr" && d.image.startsWith(x.name + ".azurecr.io"));
          if (acr) edges.push({ key: `e:pull:${d.name}`, a: `res:acr:${acr.name}`, b: pk, color: st === "Running" ? PALETTE.green : PALETTE.red, opacity: 0.9, thick: 1.8 });
        });
      }
    }
    if (!managed) tags.push({ key: `t:cost:${name}`, at: `rg:${name}`, text: `💶 ~€${inside.reduce((a, r) => a + cost(r), 0)} / month`, color: PALETTE.gold });
    if (!managed && s.budget) tags.push({ key: `t:budget:${name}`, at: `rg:${name}`, text: `🎯 budget €${s.budget.amount}/mo · alerts on`, color: PALETTE.green, stack: 1 });
  }
  // permissions: who can do what, drawn as lines from the person/identity to the thing
  const aks = s.res.find((r) => r.kind === "aks"), acr = s.res.find((r) => r.kind === "acr");
  if (aks && acr && s.attached) edges.push({ key: "e:attach", a: `res:aks:${aks.name}`, b: `res:acr:${acr.name}`, color: PALETTE.green, opacity: 0.6, thick: 1.4 });
  for (const r of s.roles) {
    const target = s.res.find((x) => r.scope.endsWith("/" + x.name));
    if (!target) continue;
    const from = r.who === ME ? "me" : s.res.find((x) => x.kind === "identity" && x.extra.principalId === r.who) ? `res:identity:${s.res.find((x) => x.extra.principalId === r.who)!.name}` : null;
    if (from) edges.push({ key: `e:role:${r.who}:${r.role}`, a: from, b: `res:${target.kind}:${target.name}`, color: PALETTE.gold, opacity: 0.85, thick: 1.6 });
  }
  if (!Object.keys(s.groups).length) tags.push({ key: "t:empty", at: `sub:${s.sub}`, text: "nothing here yet · €0", color: PALETTE.dim });
  return { nodes, edges, tags, planes, focus: [1, 0.6, 0], dist: 30 };
}
