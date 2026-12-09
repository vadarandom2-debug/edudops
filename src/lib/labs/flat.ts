// Flattens a lab SceneSpec (authored in 3D world units) into a 2D diagram.
// Across stays across (x). Height (y) and depth (z) both become up/down on
// the page, so ground layouts (filesystems, networks) and stacked layouts
// (git remotes over locals) both stay readable without any perspective.
import type { SceneSpec, SNode, SPlane, Vec } from "./scene";

export const KY = 1;    // world height → page units
export const KZ = 0.55; // world depth  → page units

export type P = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

/** world point → page point (y grows downwards) */
export const flat = (v: Vec): P => ({ x: v[0], y: v[2] * KZ - v[1] * KY });

// footprint of each shape in world units (matches the old 3D geometry)
const DIMS: Record<SNode["shape"], Vec> = {
  orb: [0.68, 0.68, 0.68],
  cube: [0.78, 0.78, 0.78],
  slab: [0.62, 0.16, 0.82],
  island: [2, 0.32, 2],
  tower: [0.5, 1, 0.5],
};

/** the node's outline on the page, in page units, centred on its position */
export function nodeRect(n: SNode): Rect {
  const c = flat(n.pos);
  const [dx, dy, dz] = DIMS[n.shape];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const k = n.size ?? 1;
  let w: number, h: number;
  if (n.shape === "orb") { w = h = dx * k * Math.max(sx, sz); }
  else { w = dx * sx * k; h = (dy * sy * KY + dz * sz * KZ) * k; }
  if (n.shape === "island") h = Math.max(h, w * 0.42);
  return { x: c.x - w / 2, y: c.y - h / 2, w, h };
}

export function planeRect(p: SPlane): Rect {
  const c = flat(p.center);
  const w = p.size[0], h = p.size[1] * KZ;
  return { x: c.x - w / 2, y: c.y - h / 2, w, h };
}

/** where a node's label hangs: under the node (or its `lo` anchor if lower) */
export function labelAnchor(n: SNode, r: Rect): P {
  const base = { x: r.x + r.w / 2, y: r.y + r.h };
  if (!n.lo) return base;
  const lo = flat([n.pos[0] + n.lo[0], n.pos[1] + n.lo[1], n.pos[2] + n.lo[2]]);
  return { x: lo.x, y: Math.max(base.y, lo.y) };
}

/** page-space box around everything worth framing; null when the scene is empty */
export function bounds(spec: SceneSpec): Rect | null {
  const rs: Rect[] = [...spec.nodes.map(nodeRect), ...spec.planes.map(planeRect)];
  if (!rs.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rs) {
    x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h);
  }
  // room for labels under the lowest row and tags over the top one
  return { x: x0 - 1.4, y: y0 - 1.2, w: x1 - x0 + 2.8, h: y1 - y0 + 2 };
}

export type View = { u: number; ox: number; oy: number };

/**
 * Fit the scene into the visible box (px). Zoom is clamped so text stays
 * legible; when the scene is too big at that zoom, centre on spec.focus.
 */
export function fit(spec: SceneSpec, box: Rect, minU = 15, maxU = 58): View {
  const b = bounds(spec);
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  if (!b) return { u: 30, ox: cx, oy: cy };
  const u = Math.max(minU, Math.min(maxU, box.w / b.w, box.h / b.h));
  const f = flat(spec.focus);
  // centre on the bounds, or on the focus (kept inside the bounds) if it overflows
  const pick = (lo: number, size: number, avail: number, fc: number) =>
    size * u <= avail ? lo + size / 2 : Math.max(lo + avail / u / 2, Math.min(lo + size - avail / u / 2, fc));
  const mx = pick(b.x, b.w, box.w, f.x);
  const my = pick(b.y, b.h, box.h, f.y);
  return { u, ox: cx - mx * u, oy: cy - my * u };
}

/** sort key so things further back are drawn first */
export const depth = (n: SNode) => n.pos[2] + n.pos[1] * 0.01;
