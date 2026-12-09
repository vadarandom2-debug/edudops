import type { FDir, ShellState } from "./shell";
import type { Files, Repo } from "./git";
import type { PR } from "./github";

export type Vec = [number, number, number];
export type Shape = "orb" | "cube" | "slab" | "island" | "tower";
export type SNode = {
  key: string; pos: Vec; shape: Shape; color: string;
  size?: number; scale?: Vec; label?: string; sub?: string; ring?: string; dim?: boolean;
  /** label anchor offset from the node position */
  lo?: Vec; big?: boolean; pulse?: boolean;
};
export type SEdge = { key: string; a: string; b: string; color: string; opacity?: number; thick?: number };
export type STag = { key: string; at: string; text: string; color: string; stack?: number };
export type SPlane = { key: string; center: Vec; size: [number, number]; color: string; label?: string };
export type SceneSpec = { nodes: SNode[]; edges: SEdge[]; tags: STag[]; planes: SPlane[]; focus: Vec; dist: number; empty?: string };
export type Fx = { kind: "travel"; from: string; to: string; color: string } | { kind: "burst"; at: string; color: string };

export const PALETTE = { amber: "#f59e0b", pink: "#f43f7f", violet: "#a78bfa", cyan: "#22d3ee", green: "#4ade80", white: "#ece9f5", dim: "#5b566b", red: "#fb7185", gold: "#fcd34d" };
const LANES = [PALETTE.amber, PALETTE.pink, PALETTE.cyan, PALETTE.violet, PALETTE.green];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ── Linux: the filesystem as a floating city ───────────
const fileColor = (name: string, mode: string, size: number) =>
  size > 1e8 ? PALETTE.red : mode[3] === "x" ? PALETTE.green : name.endsWith(".log") ? PALETTE.amber : /\.(conf|json|ya?ml|env)$|^id_/.test(name) ? PALETTE.cyan : name.startsWith(".") ? PALETTE.dim : PALETTE.white;

export function fsScene(s: ShellState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [];
  const onPath = (p: string) => s.cwd === p || s.cwd.startsWith(p === "/" ? "/" : p + "/");
  let cursor = 0;
  const DZ = 5.2;

  const place = (n: FDir, path: string, depth: number, name: string): number => {
    const entries = Object.entries(n.children).sort(([a], [b]) => a.localeCompare(b));
    const dirs = entries.filter(([, c]) => c.type === "dir");
    const files = entries.filter(([, c]) => c.type === "file");
    const cols = Math.max(1, Math.ceil(Math.sqrt(files.length)));
    const r = Math.max(1.25, cols * 0.42 + 0.75);
    let x: number;
    const childXs = dirs.map(([k, c]) => {
      const cp = (path === "/" ? "" : path) + "/" + k;
      const cx = place(c as FDir, cp, depth + 1, k);
      const lit = onPath(cp);
      edges.push({ key: `e:${cp}`, a: path, b: cp, color: lit ? PALETTE.amber : "#4b4566", opacity: lit ? 1 : 0.75, thick: lit ? 2.2 : 1.4 });
      return cx;
    });
    if (childXs.length) x = (Math.min(...childXs) + Math.max(...childXs)) / 2;
    else { x = cursor + r; cursor += 2 * r + 1.1; }
    const z = -depth * DZ;
    const here = s.cwd === path;
    const hidden = name.startsWith(".");
    nodes.push({
      key: path, pos: [x, 0, z], shape: "island", scale: [r, 1, r],
      color: here ? PALETTE.amber : path === s.home ? PALETTE.cyan : onPath(path) ? "#f4a340" : hidden ? PALETTE.dim : n.group && n.group !== n.owner && n.group !== "root" ? PALETTE.green : PALETTE.violet,
      label: path === "/" ? "/  (root)" : name + "/", lo: [0, -0.25, r + 0.2], ring: here ? PALETTE.amber : undefined, big: true, dim: hidden && !here,
    });
    files.forEach(([k, c], i) => {
      if (c.type !== "file") return;
      const size = c.size ?? c.content.length;
      const h = size > 1e8 ? 3.6 : 0.3 + clamp(Math.log10(size + 1) / 3.2, 0, 0.9);
      const gx = (i % cols) - (cols - 1) / 2, gz = Math.floor(i / cols) - (Math.ceil(files.length / cols) - 1) / 2;
      const fp = (path === "/" ? "" : path) + "/" + k;
      nodes.push({
        key: fp, pos: [x + gx * 0.82, 0.16 + h / 2, z + gz * 0.82], shape: "tower", scale: [1, h, 1],
        color: fileColor(k, c.mode, size), dim: k.startsWith("."), pulse: size > 1e8,
        label: here || size > 1e8 || s.ran === fp ? k + (c.mode[3] === "x" ? "*" : "") : undefined,
        lo: [0, -h / 2 - 0.15, 0.3], ring: s.ran === fp ? PALETTE.green : undefined,
      });
      if (size > 1e8) tags.push({ key: `t:big:${fp}`, at: fp, text: `⚠ ${(size / 1e9).toFixed(1)} GB`, color: PALETTE.red });
    });
    if (here) tags.push({ key: "t:here", at: path, text: "📍 you are here", color: PALETTE.amber });
    else if (path === s.home) tags.push({ key: "t:home", at: path, text: "~ home", color: PALETTE.cyan });
    return x;
  };
  place(s.root, "/", 0, "/");

  // processes orbit above the root island; the service is a beacon
  const root = nodes.find((n) => n.key === "/")!;
  const [rx, , rz] = root.pos;
  s.procs.forEach((p, i) => {
    const a = (i / s.procs.length) * Math.PI * 2;
    const hot = p.cpu > 50;
    nodes.push({ key: `proc:${p.pid}`, pos: [rx + Math.cos(a) * 2.4, 3.4 + (hot ? 0.6 : 0), rz + Math.sin(a) * 2.4], shape: "orb", size: hot ? 1.5 : 0.62, color: hot ? PALETTE.red : p.cmd.startsWith("node") ? PALETTE.green : PALETTE.cyan, pulse: hot, label: hot || p.cmd.startsWith("node") ? `${p.pid} ${p.cmd.split(" ")[0]}` : undefined, lo: [0, -0.45, 0] });
  });
  if ("rocket-pizza" in s.svc) {
    const up = s.svc["rocket-pizza"] === "active";
    nodes.push({ key: "svc", pos: [rx, 5.4, rz], shape: "cube", size: 0.75, color: up ? PALETTE.green : PALETTE.red, ring: up ? PALETTE.green : PALETTE.red, pulse: !up });
    tags.push({ key: "t:svc", at: "svc", text: up ? "🍕 rocket-pizza: active" : "🔥 rocket-pizza: down", color: up ? PALETTE.green : PALETTE.red });
  }
  // sysadmin world: people float above their home islands, crowned gold when they're in a team group
  Object.entries(s.users ?? {}).filter(([n]) => n !== "root").forEach(([name, u], i) => {
    const home = nodes.find((n) => n.key === `/home/${name}`);
    const team = u.groups.find((g) => g !== name && g !== "sudo");
    const [hx, , hz] = home?.pos ?? [rx + 3 + i * 1.6, 0, rz];
    nodes.push({ key: `user:${name}`, pos: [hx, 3.1, hz], shape: "orb", size: 0.85, color: name === s.env.USER ? PALETTE.amber : PALETTE.cyan, ring: team ? PALETTE.gold : undefined, label: `👤 ${name}`, sub: team ? `@${team}` : u.groups.includes("sudo") ? "sudo" : undefined, lo: [0, -0.55, 0] });
  });
  if (s.cron?.length) tags.push({ key: "t:cron", at: "/", text: `⏰ ${s.cron.length} cron job${s.cron.length > 1 ? "s" : ""}`, color: PALETTE.gold, stack: 1 });

  const xs = nodes.filter((n) => n.shape === "island").map((n) => n.pos[0]);
  const cwdNode = nodes.find((n) => n.key === s.cwd) ?? root;
  const mid = (Math.max(...xs) + Math.min(...xs)) / 2;
  const span = Math.max(...xs) - Math.min(...xs);
  return { nodes, edges, tags, planes: [], focus: [cwdNode.pos[0] * 0.75 + mid * 0.25, 0.8, cwdNode.pos[2] - 1], dist: clamp(span * 0.6 + 14, 24, 34) };
}

// ── Git / GitHub: commit graphs on floating platforms ─
type RepoView = { repo: Repo; y: number; title: string; prefix?: string; remote?: boolean; prs?: PR[] };

export function gitScene(views: RepoView[], work?: Files): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [], planes: SPlane[] = [];
  const zones = views.length <= 1;
  let focus: Vec = [0, 0, 0];
  const order = new Map<string, number>();
  for (const v of views) for (const c of Object.values(v.repo.commits)) if (!order.has(c.id)) order.set(c.id, c.n);
  const rank = new Map([...order.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([id], i) => [id, i]));
  const X = (id: string) => (rank.get(id) ?? 0) * 2.1;
  const laneOrder: string[] = ["main"];
  for (const v of views) for (const c of Object.values(v.repo.commits).sort((a, b) => a.n - b.n)) if (!laneOrder.includes(c.lane)) laneOrder.push(c.lane);
  const laneZ = (lane: string) => { const i = laneOrder.indexOf(lane); return i === 0 ? 0 : (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 2.2; };
  const laneColor = (lane: string) => LANES[Math.max(0, laneOrder.indexOf(lane)) % LANES.length];
  let maxX = 0;

  for (const v of views) {
    const r = v.repo;
    const p = v.prefix ? v.prefix + ":" : "";
    const commits = Object.values(r.commits).sort((a, b) => a.n - b.n);
    const tipIds = new Set([...Object.values(r.branches), ...Object.values(r.tags ?? {})]);
    for (const c of commits) {
      maxX = Math.max(maxX, X(c.id));
      nodes.push({
        key: p + c.id, pos: [X(c.id), v.y, laneZ(c.lane)], shape: "orb", color: laneColor(c.lane), size: c.parents.length > 1 ? 1.3 : 1.05,
        sub: c.id, label: tipIds.has(c.id) || commits.length <= 4 ? (c.msg.length > 24 ? c.msg.slice(0, 23) + "…" : c.msg) : undefined,
        ring: !v.remote && r.branches[r.head] === c.id ? PALETTE.white : undefined,
      });
      c.parents.forEach((pid, i) => edges.push({ key: `e:${p}${pid}-${c.id}`, a: p + pid, b: p + c.id, color: laneColor(i === 0 ? c.lane : r.commits[pid]?.lane ?? c.lane), opacity: i ? 0.65 : 1, thick: 1.6 }));
    }
    const stack: Record<string, number> = {};
    const tag = (at: string, text: string, color: string, key: string) => {
      stack[at] = (stack[at] ?? -1) + 1;
      tags.push({ key, at: p + at, text, color, stack: stack[at] });
    };
    for (const [b, id] of Object.entries(r.branches).sort(([a]) => (a === r.head ? -1 : 1))) {
      const head = !v.remote && b === r.head;
      tag(id, head ? `HEAD → ${b}` : b, head ? PALETTE.white : laneOrder.includes(b) ? laneColor(b) : PALETTE.amber, `t:${p}b:${b}`);
    }
    for (const [b, id] of Object.entries(r.remotes)) tag(id, b, "#9b95b3", `t:${p}r:${b}`);
    for (const [t, id] of Object.entries(r.tags ?? {})) tag(id, `🏷 ${t}`, PALETTE.gold, `t:${p}tag:${t}`);
    for (const pr of v.prs ?? []) {
      const at = pr.state === "merged" ? r.branches[pr.base] : r.branches[pr.head];
      if (!at) continue;
      tag(at, `PR #${pr.n} · ${pr.state === "merged" ? "merged ✓" : pr.ci === "fail" ? "CI ✗" : pr.approved ? "approved ✓" : pr.ci === "pass" ? "CI ✓" : "open"}`, pr.state === "merged" ? PALETTE.violet : pr.ci === "fail" ? PALETTE.red : pr.approved || pr.ci === "pass" ? PALETTE.green : PALETTE.pink, `t:${p}pr:${pr.n}`);
      if (pr.state === "open" && r.branches[pr.base]) edges.push({ key: `pr:${pr.n}`, a: p + r.branches[pr.head], b: p + r.branches[pr.base], color: pr.ci === "fail" ? PALETTE.red : PALETTE.pink, opacity: 0.55, thick: 1 });
    }
    const xs = commits.map((c) => X(c.id)), zs = commits.map((c) => laneZ(c.lane));
    const minX = Math.min(0, ...xs) - 1.7, mX = Math.max(3, ...xs) + 1.7;
    const minZ = Math.min(0, ...zs) - 1.5, mZ = Math.max(0, ...zs) + 1.5;
    planes.push({ key: `p:${p}repo`, center: [(minX + mX) / 2, v.y - 0.8, (minZ + mZ) / 2], size: [mX - minX, mZ - minZ], color: v.remote ? PALETTE.violet : PALETTE.amber, label: v.title });
    const head = r.branches[r.head];
    if (!v.remote) focus = head ? [X(head) - 1, v.y + 0.6, 0] : [-2, v.y, 0];
    else if (views.length === 1) focus = [maxX / 2, v.y, 0];
  }
  if (views.length > 1) focus = [views.some((v) => !v.remote) ? focus[0] : maxX / 2, 1.0, 0];

  if (zones && work) {
    const r = views[0]?.repo;
    const headTree = r && r.branches[r.head] ? r.commits[r.branches[r.head]].files : {};
    const names = [...new Set([...Object.keys(work), ...Object.keys(r?.index ?? {})])].sort();
    const zx = { work: -7.6, stage: -4.4 };
    const depth = Math.max(3.2, names.length * 1.1 + 1.2);
    planes.push({ key: "p:work", center: [zx.work, -0.8, 0], size: [2.5, depth], color: PALETTE.red, label: "working dir" });
    if (r) planes.push({ key: "p:stage", center: [zx.stage, -0.8, 0], size: [2.5, depth], color: PALETTE.green, label: "staging" });
    names.forEach((f, i) => {
      const inWork = f in work;
      const staged = r ? r.index[f] !== headTree[f] : false;
      const dirty = r ? work[f] !== r.index[f] : true;
      const untracked = r ? !(f in r.index) : true;
      const color = staged && !dirty ? PALETTE.green : untracked ? PALETTE.red : dirty ? PALETTE.amber : PALETTE.white;
      nodes.push({ key: `F:${f}`, pos: [staged && !dirty ? zx.stage : zx.work, 0, (i - (names.length - 1) / 2) * 1.1], shape: "slab", color, label: f, sub: !inWork ? "deleted" : untracked ? "untracked" : staged && !dirty ? "staged" : dirty ? "modified" : "clean", dim: !inWork });
    });
    if (!r || !r.branches[r.head]) focus = [-4, 0, 0];
  }
  const span = maxX + (zones ? 8 : 0);
  return { nodes, edges, tags, planes, focus, dist: clamp(span * 0.55 + 10, 12, 24) + (views.length > 1 ? 8 : 0), empty: views.length ? undefined : "run  git init  to create a repository" };
}
