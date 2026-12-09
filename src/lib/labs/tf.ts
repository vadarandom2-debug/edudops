/** Terraform lab core: a tiny HCL reader, plan/apply engine and fmt, all simulated. */

export type Val = string | number | boolean | Record<string, string>;
export type Res = { type: string; name: string; attrs: Record<string, Val> };
export type World = Record<string, Res>; // addr -> resource
export type Pending =
  | { kind: "apply" | "destroy"; vars: Record<string, string>; varFile?: string }
  | { kind: "migrate" }
  | { kind: "unlock" };

export type TfState = {
  files: Record<string, string>;
  inited: boolean;
  modulesInstalled: string[];
  backend: "local" | "azurerm";
  ws: string;
  workspaces: string[];
  states: Record<string, World>; // what Terraform remembers, per workspace
  real: Record<string, World>; // what actually exists in Azure, per workspace
  lock?: { id: string; who: string; when: string };
  pending?: Pending;
  lastPlan?: { add: number; change: number; destroy: number; drift: boolean; ok: boolean; ws: string };
  applies: number;
  /** what the last plan wanted to do to each address (shown in the 3D blueprint) */
  planned?: Record<string, string>;
};

export const SUB = "00000000-0000-0000-0000-000000000042";
export const LOCK_ID = "8c0ffee0-0000-4b1d-a5e5-000000000482";
export const UNKNOWN = "(known after apply)";
export const HOME = "~/pizza-infra";
const FORCE = new Set(["name", "location", "resource_group_name", "virtual_network_name"]);

const MAIN_TF = [
  "terraform {",
  "  required_providers {",
  "    azurerm = {",
  '      source  = "hashicorp/azurerm"',
  '      version = "~> 4.0"',
  "    }",
  "  }",
  "}",
  "",
  'provider "azurerm" {',
  "  features {}",
  "}",
  "",
  'resource "azurerm_resource_group" "main" {',
  '  name = "${var.prefix}-${terraform.workspace}-rg"',
  "      location = var.location",
  "  tags = {",
  "    owner = var.owner",
  "    env = terraform.workspace",
  "  }",
  "}",
  "",
  'resource "azurerm_virtual_network" "main" {',
  '  name                = "${var.prefix}-${terraform.workspace}-vnet"',
  "  location            = azurerm_resource_group.main.location",
  "  resource_group_name = azurerm_resource_group.mian.name",
  '  address_space       = ["10.10.0.0/16"]',
  "}",
  "",
  "# the subnet can only be built after the network exists",
  'resource "azurerm_subnet" "app" {',
  '  name                 = "snet-app"',
  "  resource_group_name  = azurerm_resource_group.main.name",
  "  virtual_network_name = azurerm_virtual_network.main.name",
  '  address_prefixes     = ["10.10.1.0/24"]',
  "}",
  "",
].join("\n");

const VARIABLES_TF = [
  'variable "prefix" {',
  '  description = "Short name used in every resource name"',
  "  type        = string",
  '  default     = "rocketpizza"',
  "}",
  "",
  'variable "location" {',
  '  description = "Azure region"',
  "  type        = string",
  '  default     = "westeurope"',
  "}",
  "",
  'variable "owner" {',
  '  description = "Who to call about these resources"',
  "  type        = string",
  '  default     = "nobody"',
  "}",
  "",
].join("\n");

const OUTPUTS_TF = ['output "resource_group_name" {', "  value = azurerm_resource_group.main.name", "}", "", 'output "vnet_id" {', "  value = azurerm_virtual_network.main.id", "}", ""].join("\n");

const BACKEND_EXAMPLE = [
  "# Keep state in Azure Blob Storage: shared, versioned, and locked while someone runs terraform.",
  "terraform {",
  '  backend "azurerm" {',
  '    resource_group_name  = "rg-tfstate"',
  '    storage_account_name = "strocketpizzatfstate"',
  '    container_name       = "tfstate"',
  '    key                  = "pizza-infra.tfstate"',
  "  }",
  "}",
  "",
].join("\n");

const REGISTRY_TF = [
  "# A container registry, built from our own reusable module.",
  'module "registry" {',
  '  source   = "./modules/registry"',
  '  name     = "rocketpizza${terraform.workspace}cr"',
  "  location = azurerm_resource_group.main.location",
  "  rg_name  = azurerm_resource_group.main.name",
  "}",
  "",
].join("\n");

const MODULE_TF = [
  'variable "name" {}',
  'variable "location" {}',
  'variable "rg_name" {}',
  "",
  'resource "azurerm_container_registry" "this" {',
  "  name                = var.name",
  "  location            = var.location",
  "  resource_group_name = var.rg_name",
  '  sku                 = "Basic"',
  "}",
  "",
  'output "login_server" {',
  "  value = azurerm_container_registry.this.login_server",
  "}",
  "",
].join("\n");

export const PIPELINE_LOG = [
  "2026-12-07 21:09:12  terraform apply -auto-approve   (pipeline run 482, agent azure-pipelines-3)",
  "2026-12-07 21:09:14  Acquiring state lock. This may take a few moments...",
  "2026-12-07 21:14:00  ##[error] The job ran longer than the maximum time of 5 minutes.",
  "2026-12-07 21:14:00  ##[section] Run cancelled. Agent process killed.",
  "2026-12-07 21:14:01  Agent azure-pipelines-3 is idle. No terraform process is running.",
  "",
].join("\n");

export function initTf(): TfState {
  return {
    files: {
      "main.tf": MAIN_TF,
      "variables.tf": VARIABLES_TF,
      "terraform.tfvars": ['location = "westeurope"', 'owner    = "maya"', ""].join("\n"),
      "outputs.tf": OUTPUTS_TF,
      "backend.tf.example": BACKEND_EXAMPLE,
      "registry.tf.disabled": REGISTRY_TF,
      "modules/registry/main.tf": MODULE_TF,
      "README.md": "# pizza-infra\nRocket Pizza's Azure kitchen, as code.\nRun: terraform init → plan → apply\n",
    },
    inited: false,
    modulesInstalled: [],
    backend: "local",
    ws: "dev",
    workspaces: ["default", "dev"],
    states: { dev: {}, default: {} },
    real: { dev: {}, default: {} },
    applies: 0,
  };
}

// ── HCL (just enough of it) ─────────────────────────────
export type Block = { kind: string; labels: string[]; attrs: Record<string, string>; line: number; file: string; sub: string[] };

export function parse(src: string, file: string): Block[] {
  const lines = src.split("\n");
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const head = lines[i].trim();
    const m = /^(resource|variable|output|module|provider|terraform|locals|data)((?:\s+"[^"]*")*)\s*\{\s*(\})?\s*$/.exec(head);
    if (!m) { i++; continue; }
    const b: Block = { kind: m[1], labels: [...m[2].matchAll(/"([^"]*)"/g)].map((x) => x[1]), attrs: {}, line: i + 1, file, sub: [] };
    out.push(b);
    if (m[3]) { i++; continue; }
    let depth = 1;
    i++;
    while (i < lines.length && depth > 0) {
      const t = lines[i].trim();
      if (depth === 1) {
        const a = /^(\w+)\s*=\s*(.*)$/.exec(t);
        if (a) {
          let val = a[2];
          const opens = (s: string) => (s.match(/[{[]/g) ?? []).length - (s.match(/[}\]]/g) ?? []).length;
          let d = opens(stripStrings(val));
          while (d > 0 && i + 1 < lines.length) { i++; val += "\n" + lines[i].trim(); d += opens(stripStrings(lines[i])); }
          b.attrs[a[1]] = val.trim();
          i++;
          continue;
        }
        const nb = /^(\w+)((?:\s+"[^"]*")*)\s*\{/.exec(t);
        if (nb) b.sub.push((nb[1] + " " + nb[2].trim()).trim());
      }
      const s = stripStrings(t);
      depth += (s.match(/\{/g) ?? []).length - (s.match(/\}/g) ?? []).length;
      i++;
    }
  }
  return out;
}

const stripStrings = (s: string) => s.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/#.*$/, "");

/** references used by an expression, e.g. var.owner, azurerm_resource_group.main */
export function refsOf(expr: string): string[] {
  const code = expr.replace(/"((?:[^"\\]|\\.)*)"/g, (_, inner: string) => [...inner.matchAll(/\$\{([^}]*)\}/g)].map((x) => x[1]).join(" "));
  return [...code.matchAll(/\b([a-z_][a-z0-9_]*)\.([a-z0-9_]+)(?:\.([a-z0-9_]+))?/g)].map((x) => x[0]);
}

export type Ctx = { vars: Record<string, Val>; ws: string; lookup(addr: string, attr: string): Val | undefined; prefix: string };

export function evaluate(expr: string, c: Ctx): Val {
  const e = expr.trim();
  if (/^"[\s\S]*"$/.test(e)) {
    let unknown = false;
    const s = e.slice(1, -1).replace(/\$\{([^}]*)\}/g, (_, inner: string) => {
      const v = evaluate(inner, c);
      if (v === UNKNOWN) unknown = true;
      return String(v);
    });
    return unknown ? UNKNOWN : s;
  }
  if (/^-?\d+(\.\d+)?$/.test(e)) return Number(e);
  if (e === "true" || e === "false") return e === "true";
  if (e.startsWith("[")) return e.replace(/\s+/g, " ").replace(/\[\s/, "[").replace(/\s\]/, "]");
  if (e.startsWith("{")) {
    const map: Record<string, string> = {};
    for (const m of e.slice(1, -1).matchAll(/(\w+)\s*=\s*("(?:[^"\\]|\\.)*"|[\w.]+)/g)) map[m[1]] = String(evaluate(m[2], c));
    return map;
  }
  if (e === "terraform.workspace") return c.ws;
  const v = /^var\.(\w+)$/.exec(e);
  if (v) return c.vars[v[1]] ?? UNKNOWN;
  const r = /^((?:module\.\w+\.)?[a-z_][a-z0-9_]*\.[a-z0-9_]+)\.([a-z0-9_]+)$/.exec(e);
  if (r) return c.lookup(c.prefix + r[1], r[2]) ?? UNKNOWN;
  return e;
}

// ── Config → desired resources ─────────────────────────
export type Want = { addr: string; type: string; name: string; exprs: Record<string, string>; deps: string[]; mod: string; vars: Record<string, string> };
export type Config = { blocks: Block[]; wants: Want[]; outputs: Record<string, string>; vars: Block[]; backend: boolean; modules: Block[]; errors: string[] };

export function config(s: TfState): Config {
  const blocks = Object.entries(s.files).filter(([f]) => f.endsWith(".tf") && !f.includes("/")).flatMap(([f, src]) => parse(src, f));
  const wants: Want[] = [];
  const outputs: Record<string, string> = {};
  const errors: string[] = [];
  const declared = new Set(blocks.filter((b) => b.kind === "resource").map((b) => `${b.labels[0]}.${b.labels[1]}`));
  const varNames = new Set(blocks.filter((b) => b.kind === "variable").map((b) => b.labels[0]));
  const modules = blocks.filter((b) => b.kind === "module");
  const check = (b: Block, expr: string, vars: Set<string>, res: Set<string>, mods: Set<string>) => {
    for (const ref of refsOf(expr)) {
      const [root, name] = ref.split(".");
      if (root === "var" && !vars.has(name)) errors.push(`Error: Reference to undeclared input variable\n\n  on ${b.file} line ${b.line}:\n\nAn input variable with the name "${name}" has not been declared.`);
      else if (root === "module" && !mods.has(name)) errors.push(`Error: Reference to undeclared module\n\n  on ${b.file} line ${b.line}:\n\nNo module call named "${name}" is declared in the root module.`);
      else if (root.startsWith("azurerm_") && !res.has(`${root}.${name}`)) errors.push(`Error: Reference to undeclared resource\n\n  on ${b.file} line ${b.line}, in resource "${b.labels[0]}" "${b.labels[1] ?? ""}":\n  ${expr}\n\nA managed resource "${root}" "${name}" has not been declared in the root module.`);
    }
  };
  const modNames = new Set(modules.map((m) => m.labels[0]));
  for (const b of blocks) {
    if (b.kind === "resource") {
      for (const ex of Object.values(b.attrs)) check(b, ex, varNames, declared, modNames);
      wants.push({ addr: `${b.labels[0]}.${b.labels[1]}`, type: b.labels[0], name: b.labels[1], exprs: b.attrs, deps: depsOf(b.attrs, ""), mod: "", vars: {} });
    }
    if (b.kind === "output") outputs[b.labels[0]] = b.attrs.value ?? "null";
    if (b.kind === "module") for (const [k, ex] of Object.entries(b.attrs)) if (k !== "source") check(b, ex, varNames, declared, modNames);
  }
  for (const m of modules) {
    const src = (m.attrs.source ?? "").replace(/^"|"$/g, "").replace(/^\.\//, "");
    const files = Object.entries(s.files).filter(([f]) => f.startsWith(src + "/") && f.endsWith(".tf"));
    for (const b of files.flatMap(([f, t]) => parse(t, f))) {
      if (b.kind !== "resource") continue;
      const prefix = `module.${m.labels[0]}.`;
      wants.push({ addr: prefix + `${b.labels[0]}.${b.labels[1]}`, type: b.labels[0], name: b.labels[1], exprs: b.attrs, deps: [...depsOf(b.attrs, prefix), ...Object.values(m.attrs).flatMap((ex) => depsOf({ x: ex }, ""))], mod: m.labels[0], vars: m.attrs });
    }
  }
  return { blocks, wants, outputs, vars: blocks.filter((b) => b.kind === "variable"), backend: blocks.some((b) => b.kind === "terraform" && b.sub.some((x) => x.startsWith("backend"))), modules, errors: [...new Set(errors)] };
}

function depsOf(attrs: Record<string, string>, prefix: string): string[] {
  return [...new Set(Object.values(attrs).flatMap(refsOf).filter((r) => r.startsWith("azurerm_")).map((r) => prefix + r.split(".").slice(0, 2).join(".")))];
}

/** variable values: defaults < terraform.tfvars < -var-file < -var */
export function resolveVars(s: TfState, cfg: Config, cli: Record<string, string>, varFile?: string): Record<string, Val> {
  const vars: Record<string, Val> = {};
  const noCtx: Ctx = { vars: {}, ws: s.ws, lookup: () => undefined, prefix: "" };
  for (const b of cfg.vars) if (b.attrs.default) vars[b.labels[0]] = evaluate(b.attrs.default, noCtx);
  const readTfvars = (src?: string) => { for (const m of (src ?? "").matchAll(/^\s*(\w+)\s*=\s*(.+)$/gm)) vars[m[1]] = evaluate(m[2], noCtx); };
  readTfvars(s.files["terraform.tfvars"]);
  if (varFile) readTfvars(s.files[varFile]);
  Object.assign(vars, cli);
  return vars;
}

// ── Plan ───────────────────────────────────────────────
export type Action = { addr: string; type: string; name: string; act: "create" | "update" | "replace" | "delete"; before?: Record<string, Val>; after?: Record<string, Val>; why?: string[] };
export type Plan = { actions: Action[]; drift: { addr: string; before: Record<string, Val>; now?: Record<string, Val> }[]; outputs: Record<string, string> };

const same = (a: Val | undefined, b: Val | undefined) => JSON.stringify(sortObj(a)) === JSON.stringify(sortObj(b));
const sortObj = (v: Val | undefined) => (v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y))) : v);

/** evaluate one wanted resource against a world (state) */
export function desired(w: Want, cfg: Config, vars: Record<string, Val>, ws: string, world: World): Record<string, Val> {
  const lookup = (addr: string, attr: string) => world[addr]?.attrs[attr];
  const root: Ctx = { vars, ws, lookup, prefix: "" };
  let ctx = root;
  if (w.mod) {
    const mvars: Record<string, Val> = {};
    for (const [k, ex] of Object.entries(w.vars)) if (k !== "source") mvars[k] = evaluate(ex, root);
    ctx = { vars: mvars, ws, lookup, prefix: `module.${w.mod}.` };
  }
  const out: Record<string, Val> = {};
  for (const [k, ex] of Object.entries(w.exprs)) out[k] = evaluate(ex, ctx);
  return out;
}

export function topo(wants: Want[]): Want[] {
  const done = new Set<string>(), out: Want[] = [];
  const visit = (w: Want, seen: Set<string>) => {
    if (done.has(w.addr) || seen.has(w.addr)) return;
    seen.add(w.addr);
    for (const d of w.deps) { const x = wants.find((y) => y.addr === d); if (x) visit(x, seen); }
    done.add(w.addr); out.push(w);
  };
  for (const w of wants) visit(w, new Set());
  return out;
}

export function plan(s: TfState, cfg: Config, vars: Record<string, Val>, destroy = false): Plan {
  const state = s.states[s.ws] ?? {}, real = s.real[s.ws] ?? {};
  const drift: Plan["drift"] = [];
  const refreshed: World = {};
  for (const [addr, r] of Object.entries(state)) {
    const now = real[addr];
    if (!now) { drift.push({ addr, before: r.attrs }); continue; }
    if (!same(now.attrs as Val, r.attrs as Val)) drift.push({ addr, before: r.attrs, now: now.attrs });
    refreshed[addr] = JSON.parse(JSON.stringify(now));
  }
  const actions: Action[] = [];
  if (destroy) {
    for (const w of topo(cfg.wants).reverse()) if (refreshed[w.addr]) actions.push({ addr: w.addr, type: w.type, name: w.name, act: "delete", before: refreshed[w.addr].attrs });
    for (const [addr, r] of Object.entries(refreshed)) if (!actions.some((a) => a.addr === addr)) actions.push({ addr, type: r.type, name: r.name, act: "delete", before: r.attrs });
    return { actions, drift, outputs: cfg.outputs };
  }
  const replaced = new Set<string>();
  // values already known from config flow into later resources, like real Terraform; only ids wait for Azure
  const world: World = { ...refreshed };
  for (const w of topo(cfg.wants)) {
    const cur = refreshed[w.addr];
    const want = desired(w, cfg, vars, s.ws, world);
    const keep = (attrs: Record<string, Val>) => { world[w.addr] = { type: w.type, name: w.name, attrs }; };
    if (!cur) {
      const after = { ...want, id: UNKNOWN, ...computed(w.type) };
      actions.push({ addr: w.addr, type: w.type, name: w.name, act: "create", after }); replaced.add(w.addr); keep(after); continue;
    }
    const changed = Object.keys({ ...want }).filter((k) => want[k] !== UNKNOWN && !same(want[k], cur.attrs[k]));
    const viaDep = w.deps.some((d) => replaced.has(d)) && Object.entries(want).some(([k, v]) => v === UNKNOWN && FORCE.has(k));
    if (!changed.length && !viaDep) continue;
    const forcing = changed.filter((k) => FORCE.has(k));
    if (forcing.length || viaDep) {
      replaced.add(w.addr);
      const after = { ...want, id: UNKNOWN, ...computed(w.type) };
      actions.push({ addr: w.addr, type: w.type, name: w.name, act: "replace", before: cur.attrs, after, why: forcing.length ? forcing : Object.keys(want).filter((k) => want[k] === UNKNOWN && FORCE.has(k)) });
      keep(after);
    } else {
      const after = { ...cur.attrs, ...want };
      actions.push({ addr: w.addr, type: w.type, name: w.name, act: "update", before: cur.attrs, after });
      keep(after);
    }
  }
  for (const [addr, r] of Object.entries(refreshed)) if (!cfg.wants.some((w) => w.addr === addr)) actions.push({ addr, type: r.type, name: r.name, act: "delete", before: r.attrs });
  return { actions, drift, outputs: cfg.outputs };
}

const computed = (type: string): Record<string, Val> => (type === "azurerm_container_registry" ? { login_server: UNKNOWN } : {});

export const counts = (p: Plan) => ({
  add: p.actions.filter((a) => a.act === "create" || a.act === "replace").length,
  change: p.actions.filter((a) => a.act === "update").length,
  destroy: p.actions.filter((a) => a.act === "delete" || a.act === "replace").length,
});

/** run a plan for real: updates both what exists (real) and what Terraform remembers (state) */
export function applyPlan(s: TfState, cfg: Config, vars: Record<string, Val>, p: Plan): { log: string[]; changed: string[] } {
  const ws = s.ws;
  const state = (s.states[ws] = { ...(s.states[ws] ?? {}) });
  const real = (s.real[ws] = { ...(s.real[ws] ?? {}) });
  for (const d of p.drift) { if (d.now) state[d.addr] = { ...state[d.addr], attrs: d.now }; else delete state[d.addr]; }
  const log: string[] = [];
  const secs = (t: string) => ({ azurerm_resource_group: 2, azurerm_virtual_network: 6, azurerm_subnet: 4, azurerm_container_registry: 31 })[t] ?? 3;
  const dels = p.actions.filter((a) => a.act === "delete" || a.act === "replace").reverse();
  for (const a of dels) {
    log.push(`${a.addr}: Destroying... [id=${state[a.addr]?.attrs.id}]`, `${a.addr}: Destruction complete after ${secs(a.type)}s`);
    delete state[a.addr]; delete real[a.addr];
  }
  for (const a of p.actions.filter((x) => x.act !== "delete")) {
    const w = cfg.wants.find((x) => x.addr === a.addr)!;
    const attrs = desired(w, cfg, vars, ws, state);
    if (a.act === "update") {
      log.push(`${a.addr}: Modifying... [id=${state[a.addr].attrs.id}]`, `${a.addr}: Modifications complete after 1s [id=${state[a.addr].attrs.id}]`);
      state[a.addr] = { ...state[a.addr], attrs: { ...state[a.addr].attrs, ...attrs } };
    } else {
      const full = { ...attrs, id: idFor(a.type, attrs), ...(a.type === "azurerm_container_registry" ? { login_server: `${attrs.name}.azurecr.io` } : {}) };
      log.push(`${a.addr}: Creating...`);
      if (secs(a.type) > 10) log.push(`${a.addr}: Still creating... [10s elapsed]`);
      log.push(`${a.addr}: Creation complete after ${secs(a.type)}s [id=${full.id}]`);
      state[a.addr] = { type: a.type, name: a.name, attrs: full };
    }
    real[a.addr] = JSON.parse(JSON.stringify(state[a.addr]));
  }
  s.applies++;
  return { log, changed: p.actions.map((a) => a.addr) };
}

function idFor(type: string, a: Record<string, Val>): string {
  const rg = `/subscriptions/${SUB}/resourceGroups/${a.resource_group_name ?? a.name}`;
  if (type === "azurerm_resource_group") return rg;
  if (type === "azurerm_virtual_network") return `${rg}/providers/Microsoft.Network/virtualNetworks/${a.name}`;
  if (type === "azurerm_subnet") return `${rg}/providers/Microsoft.Network/virtualNetworks/${a.virtual_network_name}/subnets/${a.name}`;
  if (type === "azurerm_container_registry") return `${rg}/providers/Microsoft.ContainerRegistry/registries/${a.name}`;
  return `${rg}/providers/${type}/${a.name}`;
}

export function outputValues(s: TfState, cfg: Config, vars: Record<string, Val>): Record<string, Val> {
  const world = s.states[s.ws] ?? {};
  const ctx: Ctx = { vars, ws: s.ws, lookup: (addr, attr) => world[addr]?.attrs[attr], prefix: "" };
  return Object.fromEntries(Object.entries(cfg.outputs).map(([k, ex]) => [k, evaluate(ex, ctx)]));
}

// ── fmt: re-indent by depth and line up the = signs ─────
export function fmt(src: string): string {
  const lines = src.split("\n");
  const out: string[] = [];
  let depth = 0;
  for (const raw of lines) {
    const t = raw.trim();
    const s = stripStrings(t);
    if (/^[}\]]/.test(s)) depth = Math.max(0, depth - 1);
    out.push(t ? "  ".repeat(depth) + t.replace(/\s*=\s*/, " = ").replace(/^(\w+) = $/, "$1 =") : "");
    depth += (s.match(/[{[]/g) ?? []).length - (s.match(/[}\]]/g) ?? []).length + (/^[}\]]/.test(s) ? 1 : 0);
    depth = Math.max(0, depth);
  }
  // align consecutive `key = value` lines at the same indent
  let i = 0;
  while (i < out.length) {
    const ind = (l: string) => l.length - l.trimStart().length;
    const isAttr = (l: string) => /^\s*\w+ = /.test(l) && !/^\s*(resource|variable|output|module) /.test(l);
    if (!isAttr(out[i])) { i++; continue; }
    const group = [i];
    let j = i + 1;
    while (j < out.length) {
      if (isAttr(out[j]) && ind(out[j]) === ind(out[i])) { group.push(j); j++; continue; }
      if (out[j].trim() && ind(out[j]) > ind(out[i])) { j++; continue; }
      break;
    }
    const w = Math.max(...group.map((k) => /^\s*(\w+)/.exec(out[k])![1].length));
    for (const k of group) out[k] = out[k].replace(/^(\s*)(\w+) = /, (_, sp: string, key: string) => `${sp}${key.padEnd(w)} = `);
    i = j;
  }
  return out.join("\n");
}

// ── pretty printing ─────────────────────────────────────
export function show(v: Val): string {
  if (typeof v === "string") return v === UNKNOWN || v.startsWith("[") ? v : JSON.stringify(v);
  if (typeof v === "object") return "{ " + Object.entries(v).map(([k, x]) => `${k} = ${JSON.stringify(x)}`).join(", ") + " }";
  return String(v);
}
