import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Fx, SceneSpec, SNode, Vec } from "./scene";

type NodeObj = { spec: SNode; group: THREE.Group; mesh: THREE.Mesh; ring?: THREE.Mesh; target: THREE.Vector3; born: number; dying?: number; label?: HTMLDivElement; pulse: number };
type EdgeObj = { mesh: THREE.Mesh; a: string; b: string; dying?: number };
type TagObj = { el: HTMLDivElement; at: string; stack: number };
type PlaneObj = { mesh: THREE.Mesh; edge: THREE.LineSegments; label?: HTMLDivElement; center: THREE.Vector3 };
type Particle = { mesh: THREE.Mesh; from: THREE.Vector3; to: string; toPos?: THREE.Vector3; t0: number; dur: number; burst?: THREE.Vector3; vel?: THREE.Vector3 };

const easeOutBack = (t: number) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const UP = new THREE.Vector3(0, 1, 0);

/** A small, dependency-light three.js stage that diffs a declarative SceneSpec. */
export class Stage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private labels: HTMLDivElement;
  private nodes = new Map<string, NodeObj>();
  private edges = new Map<string, EdgeObj>();
  private tags = new Map<string, TagObj>();
  private planes = new Map<string, PlaneObj>();
  private particles: Particle[] = [];
  private focus = new THREE.Vector3();
  private focusGoal = new THREE.Vector3();
  private raf = 0;
  private visible = true;
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  private geo = {
    orb: new THREE.SphereGeometry(0.34, 32, 20),
    cube: new THREE.BoxGeometry(0.78, 0.78, 0.78),
    slab: new THREE.BoxGeometry(0.62, 0.16, 0.82),
    island: new THREE.CylinderGeometry(1, 0.9, 0.32, 6),
    tower: new THREE.BoxGeometry(0.5, 1, 0.5),
    edge: new THREE.CylinderGeometry(0.035, 0.035, 1, 8, 1),
    ring: new THREE.TorusGeometry(0.62, 0.035, 8, 48),
    spark: new THREE.SphereGeometry(0.11, 12, 8),
  };
  private stars: THREE.Points;
  private dist = 14;
  private first = true;
  private inset = { right: 0, bottom: 0 };

  constructor(private host: HTMLElement, opts: { autoRotate?: boolean } = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    this.labels = document.createElement("div");
    this.labels.className = "s-labels";
    host.appendChild(this.labels);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    this.camera.position.set(4, 6, 14);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 46;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.autoRotate = !!opts.autoRotate;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    this.scene.fog = new THREE.Fog(0x0c0a13, 28, 70);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(6, 12, 8);
    this.scene.add(key);
    const p1 = new THREE.PointLight(0xf43f7f, 30, 40); p1.position.set(-10, 4, 6); this.scene.add(p1);
    const p2 = new THREE.PointLight(0x22d3ee, 30, 40); p2.position.set(12, -2, -6); this.scene.add(p2);

    // starfield
    const pts = new Float32Array(900 * 3);
    for (let i = 0; i < pts.length; i++) pts[i] = (Math.random() - 0.5) * 120;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x8a84a3, size: 0.09, transparent: true, opacity: 0.55 }));
    this.scene.add(this.stars);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; });
    this.io.observe(host);
    this.resize();
    this.loop();
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < 520 ? 52 : 42;
    const ox = this.inset.right / 2, oy = (this.inset.bottom * h) / 2;
    if (ox || oy) this.camera.setViewOffset(w, h, ox, oy, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  setInsets(right: number, bottom: number) {
    this.inset = { right, bottom };
    this.resize();
  }

  private mat(color: string, dim?: boolean, shape?: string) {
    const c = new THREE.Color(color);
    const island = shape === "island";
    return new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: dim ? 0.06 : island ? 0.18 : 0.5, roughness: island ? 0.6 : 0.35, metalness: 0.25, transparent: true, opacity: dim ? 0.5 : island ? 0.88 : 1 });
  }

  private label(cls: string, html: string) {
    const el = document.createElement("div");
    el.className = cls;
    el.innerHTML = html;
    this.labels.appendChild(el);
    return el;
  }

  apply(spec: SceneSpec) {
    const now = performance.now();
    const seen = new Set<string>();
    for (const n of spec.nodes) {
      seen.add(n.key);
      let o = this.nodes.get(n.key);
      if (!o || o.dying) {
        if (o) this.kill(n.key, o, true);
        const group = new THREE.Group();
        const mesh = new THREE.Mesh(this.geo[n.shape], this.mat(n.color, n.dim, n.shape));
        group.add(mesh);
        if (n.shape === "island") {
          const rim = new THREE.LineSegments(new THREE.EdgesGeometry(this.geo.island), new THREE.LineBasicMaterial({ color: n.color, transparent: true, opacity: 0.9 }));
          mesh.add(rim);
          mesh.userData.rim = rim;
        }
        group.position.set(...n.pos);
        group.scale.setScalar(0.001);
        this.scene.add(group);
        o = { spec: n, group, mesh, target: new THREE.Vector3(...n.pos), born: now, pulse: 0 };
        this.nodes.set(n.key, o);
      }
      const prev = o.spec;
      o.spec = n;
      o.target.set(...n.pos);
      o.mesh.scale.set(...(n.scale ?? [1, 1, 1]));
      if (prev.color !== n.color || prev.dim !== n.dim) {
        (o.mesh.material as THREE.Material).dispose();
        o.mesh.material = this.mat(n.color, n.dim, n.shape);
        const rim = o.mesh.userData.rim as THREE.LineSegments | undefined;
        if (rim) (rim.material as THREE.LineBasicMaterial).color.set(n.color);
        o.pulse = 1;
      }
      if (n.ring && !o.ring) {
        o.ring = new THREE.Mesh(this.geo.ring, new THREE.MeshBasicMaterial({ color: n.ring, transparent: true, opacity: 0.9 }));
        o.ring.rotation.x = Math.PI / 2;
        o.group.add(o.ring);
      } else if (!n.ring && o.ring) { o.group.remove(o.ring); (o.ring.material as THREE.Material).dispose(); o.ring = undefined; }
      else if (n.ring && o.ring) (o.ring.material as THREE.MeshBasicMaterial).color.set(n.ring);
      const html = n.label || n.sub ? `${n.label ? `<b>${esc(n.label)}</b>` : ""}${n.sub ? `<i>${esc(n.sub)}</i>` : ""}` : "";
      if (html && !o.label) o.label = this.label("s-label", html);
      else if (o.label && !html) { o.label.remove(); o.label = undefined; }
      else if (o.label && o.label.innerHTML !== html) o.label.innerHTML = html;
      if (o.label) { o.label.classList.toggle("dim", !!n.dim); o.label.classList.toggle("big", !!n.big); }
    }
    for (const [k, o] of this.nodes) if (!seen.has(k) && !o.dying) o.dying = now;

    const eseen = new Set<string>();
    for (const e of spec.edges) {
      eseen.add(e.key);
      let o = this.edges.get(e.key);
      if (!o) {
        const mesh = new THREE.Mesh(this.geo.edge, new THREE.MeshBasicMaterial({ color: e.color, transparent: true, opacity: 0 }));
        this.scene.add(mesh);
        o = { mesh, a: e.a, b: e.b };
        this.edges.set(e.key, o);
      }
      o.dying = undefined;
      (o.mesh.material as THREE.MeshBasicMaterial).color.set(e.color);
      o.mesh.userData.opacity = e.opacity ?? 0.9;
      o.mesh.userData.thick = e.thick ?? 1;
    }
    for (const [k, o] of this.edges) if (!eseen.has(k)) o.dying = now;

    const tseen = new Set<string>();
    for (const t of spec.tags) {
      tseen.add(t.key);
      let o = this.tags.get(t.key);
      if (!o) { o = { el: this.label("s-tag", ""), at: t.at, stack: 0 }; this.tags.set(t.key, o); }
      o.at = t.at; o.stack = t.stack ?? 0;
      o.el.textContent = t.text;
      o.el.style.setProperty("--tc", t.color);
    }
    for (const [k, o] of this.tags) if (!tseen.has(k)) { o.el.remove(); this.tags.delete(k); }

    const pseen = new Set<string>();
    for (const p of spec.planes) {
      pseen.add(p.key);
      let o = this.planes.get(p.key);
      if (!o) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 1), new THREE.MeshStandardMaterial({ color: p.color, transparent: true, opacity: 0.1, roughness: 0.9 }));
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.08, 1)), new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: 0.5 }));
        this.scene.add(mesh, edge);
        o = { mesh, edge, center: new THREE.Vector3(...p.center) };
        mesh.position.set(...p.center); edge.position.set(...p.center);
        mesh.scale.set(p.size[0], 1, p.size[1]); edge.scale.copy(mesh.scale);
        this.planes.set(p.key, o);
      }
      o.center.set(...p.center);
      o.mesh.userData.size = p.size;
      if (p.label && !o.label) o.label = this.label("s-plane", esc(p.label));
    }
    for (const [k, o] of this.planes) if (!pseen.has(k)) {
      this.scene.remove(o.mesh, o.edge); o.mesh.geometry.dispose(); o.edge.geometry.dispose(); o.label?.remove(); this.planes.delete(k);
    }

    this.focusGoal.set(...(spec.focus as Vec));
    if (this.first) {
      this.first = false;
      this.dist = spec.dist;
      this.focus.copy(this.focusGoal);
      this.controls.target.copy(this.focus);
      const narrow = this.host.clientWidth < 520 ? 1.35 : 1;
      this.camera.position.copy(this.focus).add(new THREE.Vector3(spec.dist * 0.28, spec.dist * 0.42, spec.dist * 0.86).multiplyScalar(narrow));
    }
  }

  fx(list: Fx[]) {
    const now = performance.now();
    list.forEach((f, i) => {
      if (f.kind === "travel") {
        const from = this.nodes.get(f.from)?.group.position.clone() ?? this.nodes.get(f.to)?.target.clone().add(new THREE.Vector3(0, 6, 0));
        if (!from) return;
        const mesh = new THREE.Mesh(this.geo.spark, new THREE.MeshBasicMaterial({ color: f.color }));
        mesh.position.copy(from);
        this.scene.add(mesh);
        this.particles.push({ mesh, from, to: f.to, t0: now + i * 140, dur: 900 });
      } else this.burst(f.at, f.color);
    });
  }

  burst(at: string, color: string) {
    const o = this.nodes.get(at);
    const origin = o ? o.target.clone() : this.focus.clone();
    if (o) o.pulse = 1;
    const now = performance.now();
    for (let i = 0; i < 26; i++) {
      const mesh = new THREE.Mesh(this.geo.spark, new THREE.MeshBasicMaterial({ color: i % 3 ? color : "#ffffff", transparent: true }));
      mesh.position.copy(origin);
      mesh.scale.setScalar(0.6);
      this.scene.add(mesh);
      const vel = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.6 + 0.4, (Math.random() - 0.5) * 2).multiplyScalar(4.2);
      this.particles.push({ mesh, from: origin, to: "", t0: now, dur: 1100, burst: origin.clone(), vel });
    }
  }

  celebrate() {
    const colors = ["#f59e0b", "#f43f7f", "#a78bfa", "#22d3ee", "#4ade80"];
    colors.forEach((c, i) => setTimeout(() => this.burst("", c), i * 90));
  }

  recenter() {
    this.focus.copy(this.focusGoal);
    this.controls.target.copy(this.focus);
    this.camera.position.copy(this.focus).add(new THREE.Vector3(this.dist * 0.28, this.dist * 0.42, this.dist * 0.86));
  }

  private kill(key: string, o: NodeObj, now = false) {
    if (!now) return;
    this.scene.remove(o.group);
    (o.mesh.material as THREE.Material).dispose();
    if (o.ring) (o.ring.material as THREE.Material).dispose();
    o.label?.remove();
    this.nodes.delete(key);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.visible) return;
    const now = performance.now();
    const t = now / 1000;

    // follow focus without fighting the user's orbit
    const delta = this.focusGoal.clone().sub(this.focus).multiplyScalar(0.06);
    if (delta.lengthSq() > 1e-6) { this.focus.add(delta); this.controls.target.add(delta); this.camera.position.add(delta); }

    for (const [k, o] of this.nodes) {
      const age = Math.min(1, (now - o.born) / 520);
      let s = easeOutBack(age) * (o.spec.size ?? 1);
      if (o.dying) {
        const d = Math.min(1, (now - o.dying) / 320);
        s *= 1 - d;
        if (d >= 1) { this.kill(k, o, true); continue; }
      }
      if (o.pulse > 0) { s *= 1 + o.pulse * 0.45; o.pulse = Math.max(0, o.pulse - 0.035); }
      if (o.spec.pulse) {
        s *= 1 + Math.sin(t * 5) * 0.06;
        (o.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + Math.sin(t * 5) * 0.35;
      }
      o.group.scale.setScalar(Math.max(0.001, s));
      o.group.position.lerp(o.target, 0.12);
      if (o.spec.shape === "orb") o.mesh.position.y = Math.sin(t * 1.6 + o.target.x) * 0.06;
      if (o.spec.shape === "cube") o.mesh.rotation.y = Math.sin(t * 0.6 + o.target.x) * 0.25;
      if (o.ring) { o.ring.rotation.z = t * 1.4; o.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.08); }
    }
    for (const [k, e] of this.edges) {
      const a = this.nodes.get(e.a), b = this.nodes.get(e.b);
      const m = e.mesh.material as THREE.MeshBasicMaterial;
      const goal = e.dying || !a || !b ? 0 : (e.mesh.userData.opacity as number);
      m.opacity += (goal - m.opacity) * 0.12;
      if (e.dying && m.opacity < 0.02) { this.scene.remove(e.mesh); m.dispose(); this.edges.delete(k); continue; }
      if (!a || !b) continue;
      const pa = a.group.position, pb = b.group.position;
      const dir = pb.clone().sub(pa);
      const len = dir.length();
      e.mesh.position.copy(pa).add(pb).multiplyScalar(0.5);
      const th = (e.mesh.userData.thick as number) ?? 1;
      e.mesh.scale.set(th, Math.max(0.001, len), th);
      if (len > 1e-4) e.mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    }
    for (const p of this.planes.values()) {
      const size = p.mesh.userData.size as [number, number];
      p.mesh.position.lerp(p.center, 0.1); p.edge.position.copy(p.mesh.position);
      p.mesh.scale.x += (size[0] - p.mesh.scale.x) * 0.1; p.mesh.scale.z += (size[1] - p.mesh.scale.z) * 0.1;
      p.edge.scale.copy(p.mesh.scale);
    }
    this.particles = this.particles.filter((p) => {
      const k = (now - p.t0) / p.dur;
      if (k < 0) { p.mesh.visible = false; return true; }
      p.mesh.visible = true;
      if (k >= 1) {
        this.scene.remove(p.mesh); (p.mesh.material as THREE.Material).dispose();
        const target = this.nodes.get(p.to); if (target) target.pulse = 1;
        return false;
      }
      if (p.burst && p.vel) {
        const tt = k * 1.1;
        p.mesh.position.set(p.burst.x + p.vel.x * tt, p.burst.y + p.vel.y * tt - 4.5 * tt * tt, p.burst.z + p.vel.z * tt);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      } else {
        const to = this.nodes.get(p.to)?.target ?? p.from;
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        p.mesh.position.lerpVectors(p.from, to, e);
        p.mesh.position.y += Math.sin(Math.PI * k) * 2.2;
        p.mesh.scale.setScalar(1.4 - Math.abs(0.5 - k));
      }
      return true;
    });
    this.stars.rotation.y = t * 0.01;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  };

  private project(v: THREE.Vector3) {
    const p = v.clone().project(this.camera);
    const w = this.host.clientWidth, h = this.host.clientHeight;
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, hidden: p.z > 1 || p.z < -1 };
  }

  private placeLabels() {
    const camDist = this.camera.position.distanceTo(this.controls.target);
    const small = camDist > 24;
    for (const o of this.nodes.values()) {
      if (!o.label) continue;
      const below = o.group.position.clone();
      if (o.spec.lo) below.add(new THREE.Vector3(...o.spec.lo));
      else below.y -= o.spec.shape === "orb" ? 0.55 : 0.6;
      const q = this.project(below);
      o.label.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, 0)`;
      o.label.style.opacity = q.hidden || o.dying ? "0" : small && o.spec.shape === "slab" ? "0.55" : "1";
    }
    for (const t of this.tags.values()) {
      const n = this.nodes.get(t.at);
      if (!n) { t.el.style.opacity = "0"; continue; }
      const top = n.group.position.clone();
      const sc = n.spec.scale ?? [1, 1, 1];
      top.y += n.spec.shape === "tower" ? sc[1] / 2 + 0.25 : n.spec.shape === "island" ? 0.5 : 0.55 * (n.spec.size ?? 1);
      const q = this.project(top);
      t.el.style.transform = `translate(${q.x}px, ${q.y - t.stack * 24}px) translate(-50%, -100%)`;
      t.el.style.opacity = q.hidden ? "0" : "1";
    }
    for (const p of this.planes.values()) {
      if (!p.label) continue;
      const size = p.mesh.userData.size as [number, number];
      const corner = p.mesh.position.clone().add(new THREE.Vector3(-size[0] / 2 + 0.1, -0.12, size[1] / 2));
      const q = this.project(corner);
      p.label.style.transform = `translate(${q.x}px, ${q.y}px)`;
      p.label.style.opacity = q.hidden ? "0" : "1";
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
    });
    Object.values(this.geo).forEach((g) => g.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.remove();
  }
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
