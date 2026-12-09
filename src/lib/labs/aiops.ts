import { PALETTE, type Fx, type SceneSpec, type SEdge, type SNode, type SPlane, type STag } from "./scene";

/** AI On Call: Rocket Pizza's ops console at 3 a.m. An AI assistant (Pepper) helps triage,
 *  but every suggestion has to be checked, and every prod action goes through people + guardrails. */
export type Svc = { name: string; ver: string; err: number; p95: number; pods: number };
export type Inc = { id: string; title: string; alerts: number; svc: string; state: "open" | "resolved" | "suppressed" };
export type PR = { title: string; author: string; reviewed: boolean; blocked?: boolean };
export type AiState = {
  /** minutes after 03:00 */
  t: number;
  grouped: boolean;
  incs: Inc[];
  svcs: Record<string, Svc>;
  explained: string[];
  /** you told Pepper its INC-1 guess was wrong */
  feedback?: boolean;
  evidence: { metrics: boolean; logs: boolean };
  pending?: { id: string; action: string; svc: string; to: string };
  audit: string[];
  disk: { used: number; level: "debug" | "info"; retention: number };
  dynamic: boolean;
  prs: Record<number, PR>;
  ai: { auth: "api-key" | "managed-identity"; budget: number | null; used: number; redact: boolean };
  summary?: boolean;
  files: Record<string, string>;
  /** transient, for the scene: what Pepper read this turn, and whether a guardrail fired */
  read: string[];
  guard?: "blocked" | "ok";
  fx: Fx[];
};

export const clock = (s: AiState) => `03:${String(4 + s.t).padStart(2, "0")}`;
export const ORDERS_BAD = "2.8.0";

/** GB/h of log growth: debug logging from `menu` is the big writer; 14-day retention lets cleanup keep up. */
export const growth = (s: AiState) => (s.disk.level === "debug" ? 4.8 : 1.1) - (s.disk.retention <= 14 ? 1.1 : 0);
export function hoursToFull(s: AiState): number | null {
  const g = growth(s);
  return g <= 0.05 ? null : (100 - s.disk.used) / g;
}
export const diskSafe = (s: AiState) => { const h = hoursToFull(s); return h === null || h > 48; };

export function initAi(): AiState {
  return {
    t: 0, grouped: false, explained: [], evidence: { metrics: false, logs: false }, audit: [], dynamic: false, read: [], fx: [],
    incs: [
      { id: "INC-1", title: "orders: checkout 5xx spike", alerts: 387, svc: "orders", state: "open" },
      { id: "INC-2", title: "logs-01: disk filling", alerts: 21, svc: "logs-01", state: "open" },
      { id: "INC-3", title: "synthetic check eu-west flapping", alerts: 4, svc: "synthetic", state: "open" },
    ],
    svcs: {
      web: { name: "web", ver: "5.2.1", err: 0.4, p95: 120, pods: 3 },
      orders: { name: "orders", ver: ORDERS_BAD, err: 38.2, p95: 2900, pods: 4 },
      payments: { name: "payments", ver: "3.1.0", err: 0.1, p95: 85, pods: 3 },
      menu: { name: "menu", ver: "1.9.3", err: 0.2, p95: 40, pods: 2 },
      postgres: { name: "postgres", ver: "16.4", err: 0, p95: 11, pods: 1 },
    },
    disk: { used: 71, level: "debug", retention: 90 },
    prs: {},
    ai: { auth: "api-key", budget: null, used: 0, redact: false },
    files: {
      "pager.txt": "PAGE · 03:04 · Rocket Pizza · P1\n412 alerts in 14 minutes. Checkout is failing for some customers.\nYou are on call. Pepper (the ops AI) is in #ops-ai to help.\nRule of the house: the AI suggests, humans decide.\n",
      "policy.yaml": "# guardrails for AI and ChatOps (read by the ops bot)\nprod_changes:\n  require_approval: true        # a second human must approve\n  allow_self_approval: false\nai:\n  may_execute_in_prod: false     # Pepper suggests, it never acts on prod\n  redact_pii_before_prompt: true\n  block_prompt_injection: true\n  log_every_action: true\n",
      "ai-config.yaml": "# Pepper's connection to the Azure OpenAI resource\nendpoint: https://aoai-rocketpizza.openai.azure.com\ndeployment: rp-ops-assistant\nauth: api-key                  # reads AOAI_KEY from .env\ndaily_token_budget: none\n",
      ".env": "AOAI_KEY=demo-key-do-not-use-0000\n",
      "incident-notes.txt": "03:06 customer anna.k@example.com: 'paid twice?'\n03:07 customer +1 555 0142 called support, order 88121 stuck\n03:09 driver ravi@example.com: app shows no orders\n",
      "runbook-orders.md": "# orders runbook\n1. Check error rate and latency: /status, metrics orders\n2. Read the logs: kubectl logs deploy/orders\n3. Recent deploy? Roll back via ChatOps: /rollback orders\n   (prod needs a second human to approve)\n",
    },
  };
}

// ── scene ───────────────────────────────────────────────
const SVC_X: Record<string, number> = { web: -6, orders: -3, payments: 0, menu: 3, postgres: 6 };
const INC_POS: Record<string, [number, number, number]> = { "INC-1": [-3.5, 7.2, 0.5], "INC-2": [6.5, 7.2, -3.5], "INC-3": [1.5, 8.4, 3] };
const SIGNALS: [string, string, number][] = [["sig:logs", "logs", -1.8], ["sig:metrics", "metrics", 0.4], ["sig:deploys", "deploys", 2.6]];
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export function aiScene(s: AiState): SceneSpec {
  const nodes: SNode[] = [], edges: SEdge[] = [], tags: STag[] = [];
  const planes: SPlane[] = [
    { key: "p:prod", center: [0, -0.3, 2], size: [15.5, 4], color: PALETTE.violet, label: "AKS · prod" },
    { key: "p:ops", center: [0, -0.3, -5], size: [19, 4.4], color: PALETTE.cyan, label: "signals · pipeline · logs" },
  ];

  // services in prod
  for (const v of Object.values(s.svcs)) {
    const sick = v.err > 5;
    nodes.push({ key: `svc:${v.name}`, pos: [SVC_X[v.name], 0.7, 2], shape: "cube", size: 1.15, color: sick ? PALETTE.red : PALETTE.green, pulse: sick, label: v.name, sub: `v${v.ver} · ${v.err}% err`, lo: [0, -0.9, 0.7], big: true });
  }
  edges.push({ key: "e:web-orders", a: "svc:web", b: "svc:orders", color: PALETTE.dim, opacity: 0.7, thick: 1.4 });
  edges.push({ key: "e:orders-pay", a: "svc:orders", b: "svc:payments", color: s.svcs.orders.err > 5 ? PALETTE.red : PALETTE.green, opacity: 0.8, thick: 2 });
  edges.push({ key: "e:orders-db", a: "svc:orders", b: "svc:postgres", color: PALETTE.dim, opacity: 0.5, thick: 1.2 });

  // the AI and the signals it reads
  const guard = s.guard === "blocked" ? PALETTE.red : s.feedback ? PALETTE.green : undefined;
  nodes.push({ key: "ai", pos: [0.4, 4.2, -3], shape: "orb", size: 1.5, color: PALETTE.violet, ring: guard, label: "🤖 Pepper", sub: s.ai.auth === "managed-identity" ? "managed identity" : "api key ⚠", lo: [0, -1, 0] });
  if (s.guard === "blocked") tags.push({ key: "t:guard", at: "ai", text: "🛡 guardrail blocked it", color: PALETTE.red });
  else if (s.ai.redact) tags.push({ key: "t:redact", at: "ai", text: "🔒 PII redaction on", color: PALETTE.green });
  for (const [key, label, x] of SIGNALS) {
    nodes.push({ key, pos: [x, 0.5, -5], shape: "slab", size: 0.8, color: PALETTE.cyan, label, lo: [0, -0.55, 0.5] });
    const lit = s.read.includes(label);
    edges.push({ key: `e:${key}`, a: "ai", b: key, color: lit ? PALETTE.amber : PALETTE.cyan, opacity: lit ? 1 : 0.25, thick: lit ? 2.2 : 1 });
  }

  // the alert storm: 36 sparks stand in for 412 alerts; grouping pulls them into incident clusters
  const share: [string, number][] = [["INC-1", 30], ["INC-2", 4], ["INC-3", 2]];
  let i = 0;
  for (const [id, n] of share) {
    const inc = s.incs.find((x) => x.id === id)!;
    if (inc.state === "resolved") { i += n; continue; }
    for (let k = 0; k < n; k++, i++) {
      const [cx, cy, cz] = INC_POS[id];
      const pos: [number, number, number] = s.grouped
        ? [cx + (rnd(i, 1) - 0.5) * 2.4, cy + (rnd(i, 2) - 0.5) * 1.6, cz + (rnd(i, 3) - 0.5) * 2.4]
        : [(rnd(i, 1) - 0.5) * 17, 5.6 + rnd(i, 2) * 4.2, (rnd(i, 3) - 0.5) * 9];
      nodes.push({ key: `al:${i}`, pos, shape: "orb", size: 0.26, color: id === "INC-1" ? PALETTE.red : PALETTE.amber, dim: inc.state === "suppressed" });
    }
  }
  if (!s.grouped) tags.push({ key: "t:storm", at: "al:0", text: "⚡ 412 alerts · 14 min", color: PALETTE.red });
  if (s.grouped) for (const inc of s.incs) {
    const done = inc.state === "resolved";
    nodes.push({ key: `inc:${inc.id}`, pos: INC_POS[inc.id], shape: "orb", size: done ? 0.9 : 1.1, color: done ? PALETTE.green : inc.state === "suppressed" ? PALETTE.dim : inc.id === "INC-1" ? PALETTE.red : PALETTE.amber, dim: inc.state === "suppressed", label: inc.id, sub: done ? "resolved ✓" : inc.state === "suppressed" ? "suppressed · noise" : `${inc.alerts} alerts`, lo: [0, -0.9, 0] });
    const target = inc.svc === "logs-01" ? "disk" : inc.svc === "orders" ? "svc:orders" : null;
    if (target && !done) edges.push({ key: `e:inc:${inc.id}`, a: `inc:${inc.id}`, b: target, color: PALETTE.red, opacity: 0.35, thick: 1 });
  }

  // logs-01's disk as a tower rising toward the 90% line
  const h = (s.disk.used / 100) * 4.4;
  const left = hoursToFull(s);
  nodes.push({ key: "disk", pos: [7.4, 0.16 + h / 2, -5], shape: "tower", scale: [1.3, h, 1.3], color: diskSafe(s) ? PALETTE.green : left !== null && left < 12 ? PALETTE.red : PALETTE.amber, pulse: !diskSafe(s), label: "logs-01 disk", sub: `${s.disk.used}% used`, lo: [0, -h / 2 - 0.2, 0.9] });
  planes.push({ key: "p:limit", center: [7.4, 0.16 + 0.9 * 4.4, -5], size: [2.6, 2.6], color: PALETTE.red, label: "90% · alert line" });
  tags.push({ key: "t:disk", at: "disk", text: left === null ? "forecast: stable ✓" : `forecast: full in ${left.toFixed(1)} h`, color: diskSafe(s) ? PALETTE.green : PALETTE.red });

  // pull requests waiting for the AI reviewer
  Object.entries(s.prs).forEach(([n, pr], k) => {
    const key = `pr:${n}`;
    nodes.push({ key, pos: [-8 + k * 2.6, 0.6, -5], shape: "cube", size: 0.9, color: pr.blocked ? PALETTE.red : pr.reviewed ? PALETTE.green : PALETTE.white, ring: pr.blocked ? PALETTE.red : undefined, label: `PR #${n}`, sub: pr.blocked ? "injection blocked" : pr.reviewed ? "reviewed" : pr.author, lo: [0, -0.8, 0.6] });
    edges.push({ key: `e:${key}`, a: "ai", b: key, color: pr.blocked ? PALETTE.red : PALETTE.dim, opacity: 0.5, thick: 1.2 });
  });

  // a ChatOps request waiting for a second human
  if (s.pending) tags.push({ key: "t:pending", at: "svc:orders", text: `⏳ ${s.pending.id}: rollback awaits approval`, color: PALETTE.amber });
  else if (s.svcs.orders.ver !== ORDERS_BAD) tags.push({ key: "t:rolled", at: "svc:orders", text: "↩ rolled back via ChatOps", color: PALETTE.green });

  return { nodes, edges, tags, planes, focus: [0, 3, -1], dist: 31 };
}
