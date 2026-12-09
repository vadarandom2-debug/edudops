import { PALETTE, type SceneSpec, type SEdge, type SNode, type SPlane, type STag } from "./scene";
import { ACR, HUB, MB, fmtSize, type DockerState } from "./docker";

const HUB_STEPS = new Set(Object.values(HUB).flatMap((h) => h.layers.map((l) => l.step)));

// The Docker Shipyard: images are cargo stacks (one slab per layer), containers are glowing
// boxes on the host dock, volumes are towers, the registry is the ship on the horizon.
export function dockerScene(s: DockerState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [];
  const planes: SPlane[] = [
    { key: "p:reg", center: [0, -0.4, -10], size: [16, 3.6], color: PALETTE.violet, label: "registries · Docker Hub + rocketpizza.azurecr.io" },
    { key: "p:img", center: [-6.5, -0.4, 0.5], size: [9, 8], color: PALETTE.amber, label: "images (read-only templates)" },
    { key: "p:host", center: [6.5, -0.4, 0.5], size: [10, 8], color: PALETTE.green, label: "containers (running copies)" },
  ];

  nodes.push({ key: "reg", pos: [0, 0.6, -10], shape: "orb", size: 1.8, color: PALETTE.violet, label: "🚢 registry", sub: s.acrLogin ? "logged in to ACR" : "docker hub", lo: [0, -0.9, 0], ring: s.acrLogin ? PALETTE.gold : undefined });
  s.pushed.forEach((p, i) => {
    const k = `reg:${p}`;
    nodes.push({ key: k, pos: [3 + i * 1.6, 0.4, -10], shape: "cube", size: 0.8, color: PALETTE.gold, label: p.replace(ACR + "/", "acr/"), lo: [0, -0.7, 0] });
    edges.push({ key: `e:${k}`, a: "reg", b: k, color: PALETTE.gold, opacity: 0.6, thick: 1.2 });
  });

  // images: a stack of slabs, one per layer that has bytes; tall = heavy
  const imgs = s.images.slice(0, 9);
  imgs.forEach((img, i) => {
    const ref = `${img.repo}:${img.tag}`;
    const x = -9.5 + (i % 3) * 3, z = -2 + Math.floor(i / 3) * 3;
    let y = 0;
    const layers = img.layers.filter((l) => l.size > 0);
    layers.forEach((l, j) => {
      const th = Math.max(0.6, Math.min(7, Math.log10(l.size / MB + 1) * 2.4));
      const h = 0.16 * th;
      const fromBase = HUB_STEPS.has(l.step);
      nodes.push({ key: `img:${ref}:L${j}`, pos: [x, y + h / 2, z], shape: "slab", scale: [2.4, th, 2], color: l.size > 300 * MB ? PALETTE.red : fromBase ? PALETTE.violet : PALETTE.amber, dim: false });
      y += h + 0.04;
    });
    const hot = img.size > 900 * MB;
    nodes.push({ key: `img:${ref}`, pos: [x, y + 0.25, z], shape: "orb", size: 0.55, color: hot ? PALETTE.red : PALETTE.amber, label: ref.length > 26 ? "…" + ref.slice(-24) : ref, sub: fmtSize(img.size), lo: [0, 0.55, 0], pulse: s.lastBuild?.ref === ref && s.ev.some((e) => e.kind === "build") });
    if (hot) tags.push({ key: `t:fat:${ref}`, at: `img:${ref}`, text: `⚠ ${fmtSize(img.size)}`, color: PALETTE.red });
  });

  // containers on the host dock
  s.containers.slice(0, 12).forEach((c, i) => {
    const x = 3 + (i % 4) * 2.3, z = -2.2 + Math.floor(i / 4) * 2.6;
    const up = c.status === "running", bad = !up && (c.exit ?? 0) !== 0;
    const k = `ctr:${c.name}`;
    nodes.push({ key: k, pos: [x, 0.6, z], shape: "cube", size: 1.1, color: up ? PALETTE.green : bad ? PALETTE.red : PALETTE.dim, ring: up ? PALETTE.green : undefined, pulse: bad, dim: !up && !bad, label: c.name, sub: `${c.image.replace(ACR + "/", "acr/")} · ${up ? "up" : `exited (${c.exit ?? 0})`}`, lo: [0, -0.75, 0.6] });
    if (s.images.some((im) => `${im.repo}:${im.tag}` === c.image)) edges.push({ key: `e:from:${c.name}`, a: `img:${c.image}`, b: k, color: PALETTE.dim, opacity: 0.35, thick: 1 });
    c.ports.forEach(([h, p], j) => tags.push({ key: `t:port:${c.name}:${h}`, at: k, text: `🌐 localhost:${h} → ${p}`, color: up ? PALETTE.cyan : PALETTE.dim, stack: j }));
    for (const m of c.mounts) {
      const v = m.split(":")[0];
      if (s.volumes[v]) edges.push({ key: `e:vol:${c.name}:${v}`, a: k, b: `vol:${v}`, color: PALETTE.cyan, opacity: 0.8, thick: 1.6 });
    }
  });

  // volumes: towers in front of the dock that outlive any container
  Object.entries(s.volumes).forEach(([v, d], i) => {
    nodes.push({ key: `vol:${v}`, pos: [3.5 + i * 2.6, 1, 4.8], shape: "tower", scale: [1.6, 2, 1.6], color: PALETTE.cyan, label: `💾 ${v}`, sub: d.orders ? `${d.orders} orders saved` : "volume", lo: [0, -1.2, 0.5] });
  });

  // user-defined networks: containers on the same one can call each other by name
  for (const n of s.networks.filter((x) => !["bridge", "host", "none"].includes(x))) {
    const members = s.containers.filter((c) => c.nets.includes(n) && c.status === "running");
    for (let i = 1; i < members.length; i++) edges.push({ key: `e:net:${n}:${i}`, a: `ctr:${members[i - 1].name}`, b: `ctr:${members[i].name}`, color: PALETTE.violet, opacity: 0.9, thick: 2.2 });
    if (members[0]) tags.push({ key: `t:net:${n}`, at: `ctr:${members[0].name}`, text: `🔗 ${n}`, color: PALETTE.violet, stack: 2 });
  }

  const empty = !s.images.length && !s.containers.length ? "run  docker run hello-world  to launch your first container" : undefined;
  return { nodes, edges, tags, planes, focus: [0, 0.5, -1.5], dist: 27, empty };
}
