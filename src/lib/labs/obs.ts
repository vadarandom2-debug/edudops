import { PALETTE, type Fx, type SceneSpec, type SEdge, type SNode, type SPlane, type STag } from "./scene";
import { BAD, evalMetric, labelStr, logs, type Clock } from "./obs-logql";

/** Friday Night Lights: Rocket Pizza's checkout is failing at 19:42, and the team just got Loki + Grafana. */
export type Alert = { name: string; expr: string; above: number; forSec: number; notify: string; since: number | null; state: "normal" | "pending" | "firing"; fired: boolean; resolved: boolean };
export type ObsState = Clock & {
  up: { loki: boolean; alloy: boolean; grafana: boolean; orders: boolean };
  ready: boolean;
  files: Record<string, string>;
  /** config.alloy was edited but Alloy hasn't been restarted */
  dirty: boolean;
  did: string[];
  ds: boolean;
  panels: string[];
  contacts: string[];
  alert: Alert | null;
  slack: string[];
  ordersVer: string;
  read: string[];
  fx: Fx[];
};

export const COMPOSE = `services:
  loki:
    image: grafana/loki:3.5
    command: -config.file=/etc/loki/config.yaml
    ports: ["3100:3100"]
    volumes: ["./loki.yaml:/etc/loki/config.yaml:ro"]
  alloy:
    image: grafana/alloy:latest
    command: run --server.http.listen-addr=0.0.0.0:12345 /etc/alloy/config.alloy
    volumes: ["./config.alloy:/etc/alloy/config.alloy:ro", "/var/log/pods:/var/log/pods:ro"]
    depends_on: [loki]
  grafana:
    image: grafana/grafana:latest
    ports: ["3000:3000"]
    depends_on: [loki]
`;

export const ALLOY = `// ship every Rocket Pizza pod's logs to Loki
local.file_match "pods" {
  path_targets = [{"__path__" = "/var/log/pods/*/*.log", "env" = "prod"}]
}

loki.source.file "pods" {
  targets    = local.file_match.pods.targets
  forward_to = [loki.process.pizza.receiver]
}

loki.process "pizza" {
  stage.json {
    expressions = { app = "app", level = "level" }
  }
  stage.labels {
    values = { app = "", level = "" }
  }
  forward_to = [loki.write.local.receiver]
}

loki.write "local" {
  endpoint {
    url = "http://loki:3100/loki/api/v1/push"
  }
}
`;

export const LEO_ALLOY = ALLOY
  .replace('expressions = { app = "app", level = "level" }', 'expressions = { app = "app", level = "level", order_id = "order" }')
  .replace('values = { app = "", level = "" }', 'values = { app = "", level = "", order_id = "" }');

/** does this Alloy config turn order_id into a Loki label? */
export const labelsOrderId = (cfg: string) => /values\s*=\s*\{[^}]*order_id/.test(cfg);

export function initObs(): ObsState {
  return {
    now: 720, rollbackAt: null, orderIdLabel: false,
    up: { loki: false, alloy: false, grafana: false, orders: true }, ready: false, dirty: false,
    did: [], ds: false, panels: [], contacts: [], alert: null, slack: [], ordersVer: BAD, read: [], fx: [],
    files: {
      "docker-compose.yml": COMPOSE,
      "config.alloy": ALLOY,
      "PAGE.txt": "19:42 · #checkout-help is on fire: 'checkout spins forever'.\nOld dashboard: CPU fine, memory fine, all green.\nThe team set up Loki + Grafana this week but never turned it on.\nStart it, then find out what is actually failing.\n",
    },
  };
}

/** % of orders lines that are errors over the last 5 minutes (what the alert and the scene show) */
export function errShare(s: ObsState): number {
  const v = evalMetric(s, 'sum(rate({app="orders", level="error"}[5m])) / sum(rate({app="orders"}[5m]))');
  return typeof v === "string" || !v.length ? 0 : v[0].value;
}
export const streamCount = (s: ObsState) => new Set(logs(s, s.now - 300, s.now).map((e) => labelStr(e.labels))).size;

// ── scene ───────────────────────────────────────────────
const APP_Z: Record<string, number> = { web: -6.5, orders: 0, payments: 6.5 };

export function obsScene(s: ObsState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [];
  const planes: SPlane[] = [
    { key: "p:prod", center: [-8, -0.3, 0], size: [4.4, 19], color: PALETTE.violet, label: "AKS · prod" },
    { key: "p:obs", center: [1.6, -0.3, 0], size: [15.6, 19], color: PALETTE.cyan, label: "docker compose · observability" },
  ];
  const share = errShare(s);
  // until you query the logs, the old view is all you have: everything looks green
  const seen = s.did.includes("query");
  const sick = seen && share > 0.05;
  for (const [app, z] of Object.entries(APP_Z)) {
    const bad = app === "orders" && sick;
    nodes.push({ key: `app:${app}`, pos: [-8, 0.6, z], shape: "cube", size: 1.05, color: bad ? PALETTE.red : PALETTE.green, pulse: bad, label: app, sub: app === "orders" ? (seen ? `v${s.ordersVer} · ${(share * 100).toFixed(1)}% err` : "CPU fine?") : app === "web" ? "front end" : "card payments", lo: [0, -0.8, 0.7], big: true });
    if (s.up.alloy) edges.push({ key: `e:${app}`, a: `app:${app}`, b: "alloy", color: s.dirty ? PALETTE.amber : PALETTE.violet, opacity: 0.7, thick: 1.4 });
  }
  edges.push({ key: "e:web-orders", a: "app:web", b: "app:orders", color: PALETTE.dim, opacity: 0.5, thick: 1 });
  edges.push({ key: "e:orders-pay", a: "app:orders", b: "app:payments", color: sick ? PALETTE.red : PALETTE.dim, opacity: 0.7, thick: sick ? 2 : 1 });

  const on = (b: boolean) => (b ? undefined : true);
  nodes.push({ key: "alloy", pos: [-4.2, 0.6, 0], shape: "orb", size: 1.3, color: PALETTE.violet, dim: on(s.up.alloy), ring: s.dirty ? PALETTE.amber : undefined, label: "Alloy", sub: !s.up.alloy ? "stopped" : s.dirty ? "config changed" : s.orderIdLabel ? "4 labels ⚠" : "3 labels", lo: [0, -0.9, 0.6] });
  const streams = s.up.loki && s.up.alloy ? streamCount(s) : 0;
  const bomb = streams > 50;
  nodes.push({ key: "loki", pos: [0.2, 0.6, 0], shape: "cube", size: 1.5, color: bomb ? PALETTE.red : PALETTE.amber, dim: on(s.up.loki), pulse: bomb, label: "Loki", sub: s.up.loki ? `${streams.toLocaleString("en-US")} streams` : "stopped", lo: [0, -1.1, 0.9], big: true });
  if (s.up.alloy && s.up.loki) edges.push({ key: "e:alloy-loki", a: "alloy", b: "loki", color: PALETTE.amber, opacity: 0.85, thick: 2 });
  // streams as sparks around Loki; a label with endless values makes a swarm
  const sparks = !s.up.loki ? 0 : bomb ? 46 : Math.min(streams, 8);
  for (let i = 0; i < sparks; i++) {
    const a = (i / sparks) * Math.PI * 2, r = bomb ? 2.1 + (i % 3) * 0.45 : 2;
    nodes.push({ key: `st:${i}`, pos: [0.2 + Math.cos(a) * r, 0.6, Math.sin(a) * r * 1.5], shape: "orb", size: 0.22, color: bomb ? PALETTE.red : PALETTE.gold });
  }
  if (bomb) tags.push({ key: "t:bomb", at: "loki", text: "💥 cardinality bomb: one stream per order", color: PALETTE.red });
  else if (s.ready) tags.push({ key: "t:ready", at: "loki", text: "✓ ready · :3100", color: PALETTE.green });

  nodes.push({ key: "grafana", pos: [5.2, 0.6, -3], shape: "cube", size: 1.3, color: PALETTE.green, dim: on(s.up.grafana), label: "Grafana", sub: s.up.grafana ? (s.ds ? "→ Loki" : "no data source") : "stopped", lo: [0, -1, 0.8], big: true });
  if (s.ds) edges.push({ key: "e:loki-graf", a: "loki", b: "grafana", color: PALETTE.green, opacity: 0.85, thick: 1.8 });
  s.panels.forEach((p, i) => {
    nodes.push({ key: `panel:${p}`, pos: [3 + i * 2.4, 0.3, -7.6], shape: "slab", size: 1, color: p === "Errors" && sick ? PALETTE.red : PALETTE.cyan, label: p, lo: [0, -0.4, 0.6] });
    edges.push({ key: `e:panel:${p}`, a: "grafana", b: `panel:${p}`, color: PALETTE.cyan, opacity: 0.5, thick: 1 });
  });

  if (s.alert) {
    const st = s.alert.state;
    nodes.push({ key: "alert", pos: [5.2, 0.6, 4.4], shape: "orb", size: 1.1, color: st === "firing" ? PALETTE.red : st === "pending" ? PALETTE.amber : PALETTE.green, pulse: st === "firing", label: "🔔 Alert", sub: st === "pending" ? `pending · ${Math.round((s.now - (s.alert.since ?? s.now)) / 60)}/${s.alert.forSec / 60} min` : st, lo: [0, -0.85, 0.6] });
    edges.push({ key: "e:graf-alert", a: "grafana", b: "alert", color: PALETTE.dim, opacity: 0.6, thick: 1.2 });
  }
  if (s.contacts.length) {
    nodes.push({ key: "slack", pos: [8.4, 0.4, 4.4], shape: "slab", size: 1.1, color: PALETTE.pink, label: "💬 Slack", sub: s.slack.length ? `${s.slack.length} msg` : "quiet", lo: [0, -0.5, 0.7] });
    if (s.alert) edges.push({ key: "e:alert-slack", a: "alert", b: "slack", color: s.alert.state === "firing" ? PALETTE.red : PALETTE.dim, opacity: 0.7, thick: 1.4 });
  }
  if (s.ordersVer !== BAD) tags.push({ key: "t:rolled", at: "app:orders", text: `↩ rolled back to v${s.ordersVer}`, color: PALETTE.green });
  else if (s.did.includes("cause")) tags.push({ key: "t:cause", at: "app:orders", text: "🔎 every error is v2.8.0", color: PALETTE.amber });

  return { nodes, edges, tags, planes, focus: [-0.6, 0, 0], dist: 30 };
}
