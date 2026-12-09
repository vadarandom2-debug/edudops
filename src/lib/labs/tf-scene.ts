import { PALETTE, type SceneSpec, type SEdge, type SNode, type SPlane, type STag, type Shape } from "./scene";
import { config, topo, type TfState } from "./tf";

const SHAPE: Record<string, { shape: Shape; size: number; label: string }> = {
  azurerm_resource_group: { shape: "island", size: 1, label: "resource group" },
  azurerm_virtual_network: { shape: "slab", size: 1.25, label: "vnet" },
  azurerm_subnet: { shape: "slab", size: 0.85, label: "subnet" },
  azurerm_container_registry: { shape: "cube", size: 0.95, label: "registry" },
};
const ACT: Record<string, [string, string]> = { create: ["+ create", PALETTE.green], update: ["~ update", PALETTE.amber], replace: ["-/+ replace", PALETTE.red], delete: ["- destroy", PALETTE.red] };
const short = (addr: string) => addr.replace(/^module\.(\w+)\./, "$1/").replace(/^azurerm_/, "").replace(/\.azurerm_/, ".");

/**
 * Blueprint vs reality: your .tf files float at the back as dim ghosts, real Azure
 * resources sit on a plane per workspace in front, and the state file is the vault between them.
 */
export function tfScene(s: TfState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [], planes: SPlane[] = [];
  const cfg = config(s);
  const wants = topo(cfg.wants);
  const n = Math.max(wants.length, 1);
  const X = (i: number, cx = 0, gap = 3) => cx + (i - (n - 1) / 2) * gap;

  // the blueprint (code)
  planes.push({ key: "p:code", center: [0, -0.5, -6.5], size: [Math.max(10, n * 3.2 + 2), 3.6], color: PALETTE.violet, label: "📜 your .tf files · the blueprint" });
  wants.forEach((w, i) => {
    const sh = SHAPE[w.type] ?? { shape: "cube" as Shape, size: 0.9, label: w.type };
    const act = s.planned?.[w.addr];
    nodes.push({ key: `c:${w.addr}`, pos: [X(i), 0.4, -6.5], shape: sh.shape === "island" ? "slab" : sh.shape, size: sh.size * 0.8, color: act ? ACT[act][1] : PALETTE.violet, dim: !act, label: short(w.addr), lo: [0, -0.7, 0.5] });
    if (act) tags.push({ key: `t:plan:${w.addr}`, at: `c:${w.addr}`, text: ACT[act][0], color: ACT[act][1] });
  });
  if (cfg.errors.length) tags.push({ key: "t:err", at: wants[0] ? `c:${wants[0].addr}` : "vault", text: "✗ config error: terraform validate", color: PALETTE.red, stack: 1 });

  // the state file: on your laptop, or in Azure Blob with a lock
  const remote = s.backend === "azurerm";
  nodes.push({ key: "laptop", pos: [-11, 0.4, -2], shape: "cube", size: 0.9, color: PALETTE.white, dim: remote, label: "💻 laptop", lo: [0, -0.7, 0.5] });
  nodes.push({ key: "vault", pos: remote ? [11, 1.2, -2] : [-11, 2.2, -2], shape: "tower", scale: [1.2, 1.8, 1.2], color: s.lock ? PALETTE.red : remote ? PALETTE.cyan : PALETTE.gold, ring: s.lock ? PALETTE.red : undefined, pulse: !!s.lock, label: remote ? "🗄 state · Azure Blob" : "🗄 state · terraform.tfstate", sub: `${Object.keys(s.states[s.ws] ?? {}).length} resources · ${s.ws}`, lo: [0, -1.4, 0.6] });
  if (s.lock) tags.push({ key: "t:lock", at: "vault", text: `🔒 locked by ${s.lock.who}`, color: PALETTE.red });
  else if (remote) tags.push({ key: "t:lock", at: "vault", text: "🔓 shared + lockable", color: PALETTE.cyan });
  else tags.push({ key: "t:lock", at: "vault", text: "⚠ only on this laptop", color: PALETTE.amber });

  // reality: one plane per workspace you've used
  const shown = s.workspaces.filter((w) => w !== "default" || w === s.ws);
  shown.forEach((ws, wi) => {
    const cx = shown.length === 1 ? 0 : (wi - (shown.length - 1) / 2) * (n * 3.2 + 4);
    const cur = ws === s.ws;
    planes.push({ key: `p:ws:${ws}`, center: [cx, -0.5, 4], size: [Math.max(10, n * 3.2 + 2), 5], color: cur ? PALETTE.amber : PALETTE.dim, label: `☁️ Azure · workspace ${ws}${cur ? " (selected)" : ""}` });
    const real = s.real[ws] ?? {}, state = s.states[ws] ?? {};
    wants.forEach((w, i) => {
      const r = real[w.addr];
      if (!r) return;
      const sh = SHAPE[w.type] ?? { shape: "cube" as Shape, size: 0.9, label: w.type };
      const drift = state[w.addr] && JSON.stringify(state[w.addr].attrs) !== JSON.stringify(r.attrs);
      const key = `r:${ws}:${w.addr}`;
      nodes.push({ key, pos: [X(i, cx), sh.shape === "island" ? 0 : 0.7, 4], shape: sh.shape, size: sh.size, scale: sh.shape === "island" ? [1.3, 1, 1.3] : undefined, color: drift ? PALETTE.red : cur ? PALETTE.green : PALETTE.violet, ring: drift ? PALETTE.red : undefined, pulse: drift, dim: !cur, label: String(r.attrs.name ?? w.name), sub: sh.label, lo: [0, -0.8, 0.8] });
      if (drift) tags.push({ key: `t:drift:${key}`, at: key, text: "⚠ drift: changed outside Terraform", color: PALETTE.red });
      for (const d of w.deps) if (real[d]) edges.push({ key: `e:${key}:${d}`, a: `r:${ws}:${d}`, b: key, color: cur ? PALETTE.green : PALETTE.dim, opacity: 0.7, thick: 1.4 });
      if (cur && state[w.addr]) edges.push({ key: `e:m:${w.addr}`, a: `c:${w.addr}`, b: key, color: PALETTE.violet, opacity: 0.25, thick: 1 });
    });
    // resources that exist but aren't in your code any more
    Object.keys(real).filter((a) => !wants.some((w) => w.addr === a)).forEach((a, i) => {
      nodes.push({ key: `r:${ws}:${a}`, pos: [cx + (n / 2 + 1 + i) * 2.4, 0.7, 4], shape: "cube", size: 0.8, color: PALETTE.red, dim: !cur, label: short(a), sub: "not in code", lo: [0, -0.8, 0.8] });
    });
  });
  if (!Object.keys(s.real[s.ws] ?? {}).length) tags.push({ key: "t:empty", at: "vault", text: `nothing built in ${s.ws} yet`, color: PALETTE.dim, stack: 1 });
  edges.push({ key: "e:vault", a: "laptop", b: "vault", color: remote ? PALETTE.cyan : PALETTE.gold, opacity: 0.5, thick: 1.2 });

  return { nodes, edges, tags, planes, focus: [0, 0.4, -0.8], dist: Math.min(36, 22 + n * 1.6 + (shown.length > 1 ? 8 : 0)) };
}
