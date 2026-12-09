// A flat 2D diagram renderer for lab scenes. Same contract as the old three.js
// Stage (apply / fx / celebrate / recenter), drawn as plain SVG + HTML labels.
import type { Fx, SceneSpec, SNode } from "./scene";
import { depth, fit, flat, labelAnchor, nodeRect, planeRect, type P, type Rect, type View } from "./flat";

const NS = "http://www.w3.org/2000/svg";
const GLIDE = 450;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type NodeObj = { spec: SNode; g: SVGGElement; inner: SVGGElement; shape: SVGElement; ring?: SVGElement; label?: HTMLDivElement; from: P; to: P; t0: number; dying?: number };
type EdgeObj = { el: SVGLineElement; a: string; b: string; dying?: number };
type TagObj = { el: HTMLDivElement; at: string; stack: number };
type PlaneObj = { rect: SVGRectElement; label?: HTMLDivElement; r: Rect };
type Spark = { el: SVGCircleElement; from: P; to?: string; vel?: P; t0: number; dur: number };

export type Pad = { top: number; right: number; bottom: number; left: number };

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

export class FlatStage {
  private svg: SVGSVGElement;
  private grid: SVGPatternElement;
  private layers: Record<"planes" | "edges" | "nodes" | "fx", SVGGElement>;
  private labels: HTMLDivElement;
  private nodes = new Map<string, NodeObj>();
  private edges = new Map<string, EdgeObj>();
  private tags = new Map<string, TagObj>();
  private planes = new Map<string, PlaneObj>();
  private sparks: Spark[] = [];
  private spec: SceneSpec | null = null;
  private view: View = { u: 30, ox: 0, oy: 0 };
  private goal: View = { u: 30, ox: 0, oy: 0 };
  private manual = false;
  private first = true;
  private pad: Pad = { top: 56, right: 0, bottom: 16, left: 0 };
  private bottomFrac = 0;
  private busyUntil = 0;
  private dirty = true;
  private raf = 0;
  private visible = true;
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  private dragFrom: { x: number; y: number; ox: number; oy: number; id: number } | null = null;

  /** wheel: scroll zooms the diagram (off for showcase stages so the page still scrolls) */
  constructor(private host: HTMLElement, opts: { wheel?: boolean } = {}) {
    this.svg = el("svg", { class: "flat-svg", role: "img", "aria-label": "Live diagram of the lab" });
    const defs = el("defs");
    this.grid = el("pattern", { id: `fg${Math.random().toString(36).slice(2, 8)}`, patternUnits: "userSpaceOnUse", width: 30, height: 30 });
    this.grid.appendChild(el("circle", { cx: 1, cy: 1, r: 1, class: "flat-dot" }));
    defs.appendChild(this.grid);
    this.svg.appendChild(defs);
    this.svg.appendChild(el("rect", { width: "100%", height: "100%", fill: `url(#${this.grid.id})` }));
    this.layers = { planes: el("g"), edges: el("g"), nodes: el("g"), fx: el("g") };
    Object.values(this.layers).forEach((g) => this.svg.appendChild(g));
    host.appendChild(this.svg);
    this.labels = document.createElement("div");
    this.labels.className = "s-labels";
    host.appendChild(this.labels);

    this.svg.addEventListener("pointerdown", this.onDown);
    this.svg.addEventListener("pointermove", this.onMove);
    this.svg.addEventListener("pointerup", this.onUp);
    this.svg.addEventListener("pointercancel", this.onUp);
    if (opts.wheel !== false) this.svg.addEventListener("wheel", this.onWheel, { passive: false });
    this.ro = new ResizeObserver(() => this.refit(this.first));
    this.ro.observe(host);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); });
    this.io.observe(host);
    this.loop();
  }

  /** px kept clear on each side (stage UI, legend, overlapping panels); bottomFrac is a share of the height */
  setPad(pad: Pad, bottomFrac = 0) {
    this.pad = pad;
    this.bottomFrac = bottomFrac;
    this.refit(false);
  }

  private box(): Rect {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const bottom = this.pad.bottom + h * this.bottomFrac;
    return { x: this.pad.left, y: this.pad.top, w: Math.max(80, w - this.pad.left - this.pad.right), h: Math.max(80, h - this.pad.top - bottom) };
  }

  private refit(jump: boolean) {
    if (!this.spec || this.manual) return;
    this.goal = fit(this.spec, this.box());
    if (jump) this.view = { ...this.goal };
    this.kick();
  }

  /** keep drawing for `ms`; `dirty` guarantees at least one draw even if frames were paused (background tab) */
  private kick(ms = GLIDE + 400) { this.busyUntil = Math.max(this.busyUntil, performance.now() + ms); this.dirty = true; }

  apply(spec: SceneSpec) {
    const now = performance.now();
    this.spec = spec;
    const seen = new Set<string>();
    for (const n of [...spec.nodes].sort((a, b) => depth(a) - depth(b))) {
      seen.add(n.key);
      const to = flat(n.pos);
      let o = this.nodes.get(n.key);
      if (o?.dying) { o.g.remove(); o.label?.remove(); this.nodes.delete(n.key); o = undefined; }
      if (!o) {
        const g = el("g", { class: "f-node" });
        const inner = el("g", { class: "f-in f-pop" });
        const shape = n.shape === "orb" ? el("circle") : el("rect");
        inner.appendChild(shape);
        g.appendChild(inner);
        o = { spec: n, g, inner, shape, from: to, to, t0: now };
        this.nodes.set(n.key, o);
      } else {
        const cur = this.pos(o, now);
        if (cur.x !== to.x || cur.y !== to.y) { o.from = cur; o.to = to; o.t0 = now; }
        if (o.spec.color !== n.color) this.pop(o.inner);
      }
      this.layers.nodes.appendChild(o.g); // keeps back-to-front order
      o.spec = n;
      o.g.setAttribute("class", `f-node f-${n.shape}${n.dim ? " dim" : ""}`);
      o.inner.classList.toggle("f-pulse", !!n.pulse);
      o.shape.setAttribute("fill", n.color);
      o.shape.setAttribute("stroke", n.color);
      if (n.ring && !o.ring) { o.ring = el(n.shape === "orb" ? "circle" : "rect", { class: "f-ring" }); o.inner.insertBefore(o.ring, o.shape); }
      else if (!n.ring && o.ring) { o.ring.remove(); o.ring = undefined; }
      o.ring?.setAttribute("stroke", n.ring!);
      const html = n.label || n.sub ? `${n.label ? `<b>${esc(n.label)}</b>` : ""}${n.sub ? `<i>${esc(n.sub)}</i>` : ""}` : "";
      if (html && !o.label) { o.label = this.label("s-label"); }
      else if (!html && o.label) { o.label.remove(); o.label = undefined; }
      if (o.label) {
        if (o.label.innerHTML !== html) o.label.innerHTML = html;
        o.label.classList.toggle("dim", !!n.dim);
        o.label.classList.toggle("big", !!n.big);
      }
    }
    for (const o of this.nodes.values()) if (!seen.has(o.spec.key) && !o.dying) {
      o.dying = now;
      o.g.classList.add("f-out");
      if (o.label) o.label.style.opacity = "0";
    }

    const eseen = new Set<string>();
    for (const e of spec.edges) {
      eseen.add(e.key);
      let o = this.edges.get(e.key);
      if (!o) { o = { el: el("line", { class: "f-edge" }), a: e.a, b: e.b }; this.edges.set(e.key, o); this.layers.edges.appendChild(o.el); }
      o.a = e.a; o.b = e.b; o.dying = undefined;
      o.el.classList.remove("f-out");
      o.el.setAttribute("stroke", e.color);
      o.el.setAttribute("stroke-opacity", String(e.opacity ?? 0.9));
      o.el.setAttribute("stroke-width", String(1.6 * (e.thick ?? 1)));
    }
    for (const [k, o] of this.edges) if (!eseen.has(k) && !o.dying) { o.dying = now; o.el.classList.add("f-out"); }

    const tseen = new Set<string>();
    for (const t of spec.tags) {
      tseen.add(t.key);
      let o = this.tags.get(t.key);
      if (!o) { o = { el: this.label("s-tag"), at: t.at, stack: 0 }; this.tags.set(t.key, o); }
      o.at = t.at; o.stack = t.stack ?? 0;
      o.el.textContent = t.text;
      o.el.style.setProperty("--tc", t.color);
    }
    for (const [k, o] of this.tags) if (!tseen.has(k)) { o.el.remove(); this.tags.delete(k); }

    const pseen = new Set<string>();
    for (const p of spec.planes) {
      pseen.add(p.key);
      let o = this.planes.get(p.key);
      if (!o) { o = { rect: el("rect", { class: "f-plane", rx: 14 }), r: planeRect(p) }; this.planes.set(p.key, o); this.layers.planes.appendChild(o.rect); }
      o.r = planeRect(p);
      o.rect.setAttribute("stroke", p.color);
      o.rect.setAttribute("fill", p.color);
      if (p.label && !o.label) o.label = this.label("s-plane");
      if (o.label) o.label.textContent = p.label ?? "";
    }
    for (const [k, o] of this.planes) if (!pseen.has(k)) { o.rect.remove(); o.label?.remove(); this.planes.delete(k); }

    this.refit(this.first);
    this.first = false;
    this.kick();
  }

  fx(list: Fx[]) {
    const now = performance.now();
    list.forEach((f, i) => {
      if (f.kind === "burst") { this.burst(f.at, f.color); return; }
      const src = this.nodes.get(f.from), dst = this.nodes.get(f.to);
      const from = src ? this.pos(src, now) : dst ? { x: dst.to.x, y: dst.to.y - 6 } : null;
      if (!from) return;
      const c = el("circle", { r: 5, fill: f.color, class: "f-spark" });
      this.layers.fx.appendChild(c);
      this.sparks.push({ el: c, from, to: f.to, t0: now + i * 140, dur: 900 });
    });
    this.kick(list.length * 140 + 1400);
  }

  burst(at: string, color: string) {
    const o = this.nodes.get(at);
    const now = performance.now();
    const b = this.box();
    const origin = o ? this.pos(o, now) : { x: (b.x + b.w / 2 - this.view.ox) / this.view.u, y: (b.y + b.h / 2 - this.view.oy) / this.view.u };
    if (o) this.pop(o.inner);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
      const sp = 1.6 + Math.random() * 1.6;
      const c = el("circle", { r: 3, fill: i % 3 ? color : "#ffffff", class: "f-spark" });
      this.layers.fx.appendChild(c);
      this.sparks.push({ el: c, from: origin, vel: { x: Math.cos(a) * sp, y: Math.sin(a) * sp }, t0: now, dur: 900 });
    }
    this.kick(1200);
  }

  celebrate() {
    ["#f59e0b", "#f43f7f", "#a78bfa", "#22d3ee", "#4ade80"].forEach((c, i) => setTimeout(() => this.burst("", c), i * 90));
  }

  recenter() {
    this.manual = false;
    this.refit(false);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    this.svg.removeEventListener("wheel", this.onWheel);
    this.svg.remove();
    this.labels.remove();
  }

  // ── internals ─────────────────────────────────────────

  private pos(o: NodeObj, now: number): P {
    const t = ease(Math.min(1, (now - o.t0) / GLIDE));
    return { x: lerp(o.from.x, o.to.x, t), y: lerp(o.from.y, o.to.y, t) };
  }

  private pop(g: SVGGElement) {
    g.classList.remove("f-pop");
    void g.getBoundingClientRect();
    g.classList.add("f-pop");
  }

  private label(cls: string) {
    const d = document.createElement("div");
    d.className = cls;
    this.labels.appendChild(d);
    return d;
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    if (!this.visible || (now > this.busyUntil && !this.dirty)) return;
    this.dirty = false;
    const v = this.view, g = this.goal;
    const k = this.dragFrom ? 1 : 0.16;
    v.u = lerp(v.u, g.u, k); v.ox = lerp(v.ox, g.ox, k); v.oy = lerp(v.oy, g.oy, k);
    if (Math.abs(v.u - g.u) > 0.01 || Math.abs(v.ox - g.ox) > 0.3 || Math.abs(v.oy - g.oy) > 0.3) this.kick(200);
    this.draw(now);
  };

  private draw(now: number) {
    const { u, ox, oy } = this.view;
    const X = (x: number) => ox + x * u, Y = (y: number) => oy + y * u;
    const step = u >= 22 ? u : u * 2;
    this.grid.setAttribute("width", String(step));
    this.grid.setAttribute("height", String(step));
    this.grid.setAttribute("patternTransform", `translate(${ox % step} ${oy % step})`);

    for (const o of this.planes.values()) {
      const r = o.r;
      o.rect.setAttribute("x", String(X(r.x))); o.rect.setAttribute("y", String(Y(r.y)));
      o.rect.setAttribute("width", String(r.w * u)); o.rect.setAttribute("height", String(r.h * u));
      if (o.label) {
        o.label.style.transform = `translate(${X(r.x) + 4}px, ${Y(r.y + r.h) + 7}px)`;
        o.label.style.maxWidth = `${Math.max(40, r.w * u - 4)}px`;
      }
    }

    const centre = new Map<string, P>();
    for (const [key, o] of this.nodes) {
      if (o.dying && now - o.dying > 340) { o.g.remove(); o.label?.remove(); this.nodes.delete(key); continue; }
      const p = this.pos(o, now);
      centre.set(key, p);
      const r0 = nodeRect(o.spec);
      const w = r0.w * u, h = r0.h * u;
      o.g.setAttribute("transform", `translate(${X(p.x)} ${Y(p.y)})`);
      if (o.spec.shape === "orb") {
        o.shape.setAttribute("r", String(w / 2));
        o.ring?.setAttribute("r", String(w / 2 + 5));
      } else {
        const rx = o.spec.shape === "island" ? Math.min(14, h / 3) : o.spec.shape === "tower" ? 2.5 : 4;
        for (const [s, pad] of [[o.shape, 0], [o.ring, 5]] as const) {
          if (!s) continue;
          s.setAttribute("x", String(-w / 2 - pad)); s.setAttribute("y", String(-h / 2 - pad));
          s.setAttribute("width", String(w + pad * 2)); s.setAttribute("height", String(h + pad * 2));
          s.setAttribute("rx", String(rx + pad));
        }
      }
      if (o.label) {
        // slabs (files, ports) come in tight columns: their label sits beside them, not below
        const side = o.spec.shape === "slab" && !o.spec.lo;
        o.label.classList.toggle("side", side);
        if (side) o.label.style.transform = `translate(${X(p.x) + w / 2 + 6}px, ${Y(p.y)}px) translate(0, -50%)`;
        else {
          const a = labelAnchor(o.spec, r0);
          const dx = a.x - o.spec.pos[0], dy = a.y - flat(o.spec.pos).y;
          o.label.style.transform = `translate(${X(p.x + dx)}px, ${Y(p.y + dy) + 3}px) translate(-50%, 0)`;
        }
        o.label.style.opacity = o.dying ? "0" : u < 20 && o.spec.shape === "slab" ? "0.55" : "1";
        // small labels get the width of roughly one neighbour gap, so rows of commits don't collide
        o.label.style.maxWidth = o.spec.big ? "" : `${Math.max(64, u * 2.1)}px`;
      }
    }

    for (const [key, o] of this.edges) {
      if (o.dying && now - o.dying > 340) { o.el.remove(); this.edges.delete(key); continue; }
      const a = centre.get(o.a), b = centre.get(o.b);
      o.el.style.display = a && b ? "" : "none";
      if (!a || !b) continue;
      o.el.setAttribute("x1", String(X(a.x))); o.el.setAttribute("y1", String(Y(a.y)));
      o.el.setAttribute("x2", String(X(b.x))); o.el.setAttribute("y2", String(Y(b.y)));
    }

    for (const t of this.tags.values()) {
      const n = this.nodes.get(t.at), p = centre.get(t.at);
      if (!n || !p) { t.el.style.opacity = "0"; continue; }
      const top = p.y - nodeRect(n.spec).h / 2;
      t.el.style.opacity = "1";
      t.el.style.transform = `translate(${X(p.x)}px, ${Y(top) - 7 - t.stack * 24}px) translate(-50%, -100%)`;
    }

    this.sparks = this.sparks.filter((s) => {
      const t = (now - s.t0) / s.dur;
      if (t < 0) { s.el.style.opacity = "0"; return true; }
      if (t >= 1) { s.el.remove(); if (s.to) { const n = this.nodes.get(s.to); if (n) this.pop(n.inner); } return false; }
      let p: P;
      if (s.vel) {
        const e = ease(t);
        p = { x: s.from.x + s.vel.x * e, y: s.from.y + s.vel.y * e + t * t * 0.8 };
        s.el.style.opacity = String(1 - t);
      } else {
        const dst = s.to ? centre.get(s.to) : undefined;
        if (!dst) { s.el.remove(); return false; }
        const e = ease(t);
        p = { x: lerp(s.from.x, dst.x, e), y: lerp(s.from.y, dst.y, e) - Math.sin(Math.PI * e) * 0.8 };
        s.el.style.opacity = "1";
      }
      s.el.setAttribute("cx", String(X(p.x))); s.el.setAttribute("cy", String(Y(p.y)));
      return true;
    });
    if (this.sparks.length) this.kick(100);
  }

  // ── pan & zoom ────────────────────────────────────────
  private onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.dragFrom = { x: e.clientX, y: e.clientY, ox: this.goal.ox, oy: this.goal.oy, id: e.pointerId };
    this.svg.setPointerCapture(e.pointerId);
    this.svg.classList.add("dragging");
  };
  private onMove = (e: PointerEvent) => {
    const d = this.dragFrom;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!this.manual && Math.hypot(dx, dy) < 3) return;
    this.manual = true;
    this.goal = { ...this.goal, ox: d.ox + dx, oy: d.oy + dy };
    this.kick(300);
  };
  private onUp = (e: PointerEvent) => {
    if (this.dragFrom?.id !== e.pointerId) return;
    this.dragFrom = null;
    this.svg.classList.remove("dragging");
  };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const rect = this.svg.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const g = this.goal;
    const u = Math.max(6, Math.min(120, g.u * Math.exp(-e.deltaY * 0.0015)));
    this.manual = true;
    this.goal = { u, ox: mx - ((mx - g.ox) / g.u) * u, oy: my - ((my - g.oy) / g.u) * u };
    this.kick(400);
  };
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
