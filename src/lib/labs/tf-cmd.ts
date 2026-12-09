import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import type { Fx } from "./scene";
import { LOCK_ID, SUB, UNKNOWN, applyPlan, config, counts, fmt, initTf, outputValues, plan, resolveVars, show, type Action, type Config, type Plan, type TfState, type Val } from "./tf";
import { tfScene } from "./tf-scene";

type Out = Line[];
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

// ── plan rendering ──────────────────────────────────────
const pad = (rows: [string, string, string][], ind: string): Out => {
  const w = Math.max(0, ...rows.map(([, k]) => k.length));
  return rows.map(([sign, k, v]) => (sign === "+" ? L.ok : sign === "-" ? L.red : sign === "~" ? L.warn : L.dim)(`${ind}${sign === " " ? " " : sign} ${k.padEnd(w)} = ${v}`));
};
const q = (v: Val | undefined) => (v === undefined ? "null" : typeof v === "string" ? (v === UNKNOWN || v.startsWith("[") ? v : JSON.stringify(v)) : typeof v === "object" ? "{" : String(v));

function mapLines(sign: string, before: Record<string, string> | undefined, after: Record<string, string> | undefined, ind: string): Out {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].sort();
  const rows: [string, string, string][] = [];
  let hidden = 0;
  for (const k of keys) {
    const b = before?.[k], a = after?.[k];
    if (sign === "+") rows.push(["+", `"${k}"`, JSON.stringify(a)]);
    else if (sign === "-") rows.push(["-", `"${k}"`, `${JSON.stringify(b)} -> null`]);
    else if (b === a) hidden++;
    else if (b === undefined) rows.push(["+", `"${k}"`, JSON.stringify(a)]);
    else if (a === undefined) rows.push(["-", `"${k}"`, `${JSON.stringify(b)} -> null`]);
    else rows.push(["~", `"${k}"`, `${JSON.stringify(b)} -> ${JSON.stringify(a)}`]);
  }
  return [...pad(rows, ind), ...(hidden ? [L.dim(`${ind}  # (${hidden} unchanged element${hidden > 1 ? "s" : ""} hidden)`)] : [])];
}

function resourceLines(a: Action, header: string, sign: "+" | "-" | "~" | "-/+"): Out {
  const out: Out = [L.out(""), L.dim(`  # ${a.addr} ${header}`)];
  const lead = sign === "-/+" ? L.warn : sign === "+" ? L.ok : sign === "-" ? L.red : L.warn;
  out.push(lead(`${sign === "-/+" ? "-/+" : "  " + sign} resource "${a.type}" "${a.name}" {`));
  const keys = [...new Set([...Object.keys(a.before ?? {}), ...Object.keys(a.after ?? {})])].sort();
  const rows: [string, string, string, Val | undefined, Val | undefined][] = [];
  let hidden = 0;
  for (const k of keys) {
    const b = a.before?.[k], v = a.after?.[k];
    if (sign === "+") rows.push(["+", k, q(v), undefined, v]);
    else if (sign === "-") rows.push(["-", k, `${q(b)} -> null`, b, undefined]);
    else if (JSON.stringify(b) === JSON.stringify(v)) { if (k === "id" || k === "name") rows.push([" ", k, q(b), b, v]); else hidden++; }
    else rows.push(["~", k, typeof b === "object" || typeof v === "object" ? "{" : `${q(b)} -> ${q(v)}${a.why?.includes(k) ? " # forces replacement" : ""}`, b, v]);
  }
  const w = Math.max(0, ...rows.map((r) => r[1].length));
  for (const [s, k, txt, b, v] of rows) {
    const color = s === "+" ? L.ok : s === "-" ? L.red : s === "~" ? L.warn : L.dim;
    out.push(color(`      ${s === " " ? " " : s} ${k.padEnd(w)} = ${txt}`));
    if (txt === "{") {
      out.push(...mapLines(s, typeof b === "object" ? b : undefined, typeof v === "object" ? v : undefined, "          "));
      out.push(L.dim("        }"));
    }
  }
  if (hidden) out.push(L.dim(`        # (${hidden} unchanged attribute${hidden > 1 ? "s" : ""} hidden)`));
  out.push(L.dim("    }"));
  return out;
}

function renderPlan(p: Plan, destroy: boolean): Out {
  const out: Out = [];
  if (p.drift.length) {
    out.push(L.warn("Note: Objects have changed outside of Terraform"), L.out(""), L.out('Terraform detected the following changes made outside of Terraform since the last "terraform apply":'));
    for (const d of p.drift) {
      if (!d.now) { out.push(L.out(""), L.red(`  # ${d.addr} has been deleted`)); continue; }
      out.push(...resourceLines({ addr: d.addr, type: d.addr.split(".").slice(-2)[0], name: d.addr.split(".").slice(-1)[0], act: "update", before: d.before, after: d.now }, "has changed", "~"));
    }
    out.push(L.out(""), L.dim("Unless you have made equivalent changes to your configuration, Terraform will try to put things back the way the .tf files say."), L.out(""));
  }
  if (!p.actions.length) return [...out, L.ok("No changes. Your infrastructure matches the configuration."), L.out(""), L.dim("Terraform has compared your real infrastructure against your configuration and found no differences, so no changes are needed.")];
  const syms = [...new Set(p.actions.map((a) => a.act))];
  out.push(L.out("Terraform used the selected providers to generate the following execution plan. Resource actions are indicated with the following symbols:"));
  if (syms.includes("create")) out.push(L.ok("  + create"));
  if (syms.includes("update")) out.push(L.warn("  ~ update in-place"));
  if (syms.includes("delete")) out.push(L.red("  - destroy"));
  if (syms.includes("replace")) out.push(L.warn("-/+ destroy and then create replacement"));
  out.push(L.out(""), L.out("Terraform will perform the following actions:"));
  for (const a of p.actions) {
    if (a.act === "create") out.push(...resourceLines(a, "will be created", "+"));
    if (a.act === "update") out.push(...resourceLines(a, "will be updated in-place", "~"));
    if (a.act === "delete") out.push(...resourceLines(a, "will be destroyed", "-"));
    if (a.act === "replace") out.push(...resourceLines(a, "must be replaced", "-/+"));
  }
  const c = counts(p);
  out.push(L.out(""), L.info(destroy ? `Plan: 0 to add, 0 to change, ${c.destroy} to destroy.` : `Plan: ${c.add} to add, ${c.change} to change, ${c.destroy} to destroy.`));
  if (c.destroy && !destroy) out.push(L.warn("⚠ Read that again: this plan DELETES things. -/+ means destroy first, then create, so there is downtime in between."));
  return out;
}

// ── gates: things that stop plan/apply before they start ──
function gate(s: TfState, cfg: Config, lock: boolean): Out | null {
  if (!s.inited) return [L.err("Error: Inconsistent dependency lock file"), L.out(""), L.out("The following dependency selections recorded in the lock file are inconsistent with the current configuration:"), L.out('  - provider registry.terraform.io/hashicorp/azurerm: required by this configuration but no version is selected'), L.out(""), L.dim("To make the initial dependency selections that will initialize the dependency lock file, run:"), L.info("  terraform init")];
  if (cfg.backend !== (s.backend === "azurerm")) return [L.err('Error: Backend initialization required, please run "terraform init"'), L.out(""), L.dim(`Reason: ${cfg.backend ? 'Initial configuration of the requested backend "azurerm"' : 'Unsetting the previously set backend "azurerm"'}`)];
  const missing = cfg.modules.find((m) => !s.modulesInstalled.includes(m.labels[0]));
  if (missing) return [L.err("Error: Module not installed"), L.out(""), L.dim(`  on ${missing.file} line ${missing.line}:`), L.dim(`   ${missing.line}: module "${missing.labels[0]}" {`), L.out(""), L.out('This module is not yet installed. Run "terraform init" to install all modules required by this configuration.')];
  if (cfg.errors.length) return cfg.errors.flatMap((e) => [...e.split("\n").map((l, i) => (i === 0 ? L.err(l) : L.out(l))), L.out("")]);
  if (lock && s.backend === "azurerm" && s.lock) return [
    L.err("Error: Error acquiring the state lock"), L.out(""), L.out("Error message: state blob is already locked"), L.out("Lock Info:"),
    L.out(`  ID:        ${s.lock.id}`), L.out(`  Path:      tfstate/pizza-infra.tfstateenv:${s.ws}`), L.out("  Operation: OperationTypeApply"), L.out(`  Who:       ${s.lock.who}`), L.out("  Version:   1.10.3"), L.out(`  Created:   ${s.lock.when}`), L.out(""),
    L.dim("Terraform acquires a state lock to protect the state from being written by multiple users at the same time. Please resolve the issue above and try again."),
  ];
  return null;
}

function flags(args: string[]) {
  const vars: Record<string, string> = {};
  let varFile: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const v = /^-var(?:=(.*))?$/.exec(a);
    if (v) { const kv = v[1] ?? args[++i] ?? ""; const m = /^(\w+)=(.*)$/.exec(kv); if (m) vars[m[1]] = m[2].replace(/^"|"$/g, ""); }
    const f = /^-var-file=(.+)$/.exec(a);
    if (f) varFile = f[1];
  }
  return { vars, varFile, auto: args.includes("-auto-approve"), destroy: args.includes("-destroy") };
}

function stateJson(s: TfState): string {
  const res = Object.values(s.states[s.ws] ?? {});
  const body = res.map((r) => [
    "    {", '      "mode": "managed",', `      "type": "${r.type}",`, `      "name": "${r.name}",`, '      "provider": "provider[\\"registry.terraform.io/hashicorp/azurerm\\"]",', '      "instances": [ { "attributes": {',
    ...Object.entries(r.attrs).map(([k, v]) => `          "${k}": ${JSON.stringify(v)},`), "      } } ]", "    }",
  ].join("\n")).join(",\n");
  return `{\n  "version": 4,\n  "terraform_version": "1.10.3",\n  "serial": ${s.applies + 1},\n  "lineage": "5f0e0c2e-pizz-a000-0000-000000000001",\n  "resources": [\n${body}\n  ]\n}\n`;
}

function doApply(s: TfState, destroy: boolean, vars: Record<string, string>, varFile: string | undefined): { out: Out; fx: Fx[] } {
  const cfg = config(s);
  const v = resolveVars(s, cfg, vars, varFile);
  const p = plan(s, cfg, v, destroy);
  const { log, changed } = applyPlan(s, cfg, v, p);
  const c = counts(p);
  s.planned = undefined;
  s.lastPlan = undefined;
  const out: Out = log.map((l) => (/Destr/.test(l) ? L.red : /complete/.test(l) ? L.ok : L.out)(l));
  out.push(L.out(""), L.ok(destroy ? `Destroy complete! Resources: ${c.destroy} destroyed.` : `Apply complete! Resources: ${c.add} added, ${c.change} changed, ${c.destroy} destroyed.`));
  if (!destroy) {
    const o = outputValues(s, cfg, v);
    if (Object.keys(o).length) out.push(L.out(""), L.out("Outputs:"), L.out(""), ...Object.entries(o).map(([k, x]) => L.out(`${k} = ${show(x)}`)));
  }
  const fx: Fx[] = changed.map((addr) => (s.real[s.ws][addr] ? { kind: "travel", from: `c:${addr}`, to: `r:${s.ws}:${addr}`, color: "#4ade80" } : { kind: "burst", at: `c:${addr}`, color: "#fb7185" }) as Fx);
  fx.push({ kind: "burst", at: "vault", color: "#fcd34d" });
  return { out, fx };
}

function terraform(s: TfState, args: string[]): { out: Out; fx?: Fx[] } {
  const [verb, ...rest] = args;
  const cfg = config(s);
  switch (verb) {
    case undefined: case "-help": case "help":
      return { out: [L.out("Usage: terraform [global options] <subcommand> [args]"), L.out(""), L.out("Main commands:"), ...[["init", "Prepare your working directory for other commands"], ["validate", "Check whether the configuration is valid"], ["plan", "Show changes required by the current configuration"], ["apply", "Create or update infrastructure"], ["destroy", "Destroy previously-created infrastructure"]].map(([a, b]) => L.out(`  ${a.padEnd(10)}${b}`)), L.out(""), L.out("Other: fmt · output · state list|show · workspace list|new|select|show · force-unlock · version")] };
    case "version": case "-version":
      return { out: [L.out("Terraform v1.10.3"), L.out("on linux_amd64"), ...(s.inited ? [L.out("+ provider registry.terraform.io/hashicorp/azurerm v4.14.0")] : [])] };
    case "init": {
      const out: Out = [];
      if (cfg.backend && s.backend === "local") {
        const hasState = Object.values(s.states).some((w) => Object.keys(w).length);
        if (hasState && !rest.includes("-migrate-state")) return { out: [L.out("Initializing the backend..."), L.err("Error: Backend configuration changed"), L.out(""), L.out("A change in the backend configuration has been detected, which may require migrating existing state."), L.out(""), L.dim('If you wish to attempt automatic migration of the state, use "terraform init -migrate-state".')] };
        out.push(L.out("Initializing the backend..."));
        if (hasState) {
          s.pending = { kind: "migrate" };
          return { out: [...out, L.warn("Do you want to copy existing state to the new backend?"), L.out('  Pre-existing state was found while migrating the previous "local" backend to the'), L.out('  newly configured "azurerm" backend. No existing state was found in the newly'), L.out('  configured "azurerm" backend. Do you want to copy this state to the new "azurerm"'), L.out('  backend? Enter "yes" to copy and "no" to start with an empty state.'), L.out("")] };
        }
        s.backend = "azurerm";
        out.push(L.ok('Successfully configured the backend "azurerm"! Terraform will automatically use this backend unless the backend configuration changes.'));
      } else out.push(L.out("Initializing the backend..."));
      if (cfg.modules.length) {
        out.push(L.out("Initializing modules..."));
        for (const m of cfg.modules) { out.push(L.out(`- ${m.labels[0]} in ${(m.attrs.source ?? "").replace(/"/g, "").replace(/^\.\//, "")}`)); if (!s.modulesInstalled.includes(m.labels[0])) s.modulesInstalled.push(m.labels[0]); }
      }
      out.push(L.out("Initializing provider plugins..."));
      if (!s.inited) {
        out.push(L.out('- Finding hashicorp/azurerm versions matching "~> 4.0"...'), L.out("- Installing hashicorp/azurerm v4.14.0..."), L.out("- Installed hashicorp/azurerm v4.14.0 (signed by HashiCorp)"), L.out(""), L.out("Terraform has created a lock file .terraform.lock.hcl to record the provider selections it made above."));
        s.files[".terraform.lock.hcl"] = '# This file is maintained automatically by "terraform init".\nprovider "registry.terraform.io/hashicorp/azurerm" {\n  version     = "4.14.0"\n  constraints = "~> 4.0"\n  hashes      = ["h1:fakefakefakefakefakefakefakefakefakefake="]\n}\n';
      } else out.push(L.out("- Reusing previous version of hashicorp/azurerm from the dependency lock file"), L.out("- Using previously-installed hashicorp/azurerm v4.14.0"));
      s.inited = true;
      out.push(L.out(""), L.ok("Terraform has been successfully initialized!"), L.dim('You may now begin working with Terraform. Try running "terraform plan".'));
      return { out, fx: [{ kind: "burst", at: "vault", color: "#a78bfa" }] };
    }
    case "fmt": {
      const changed = Object.keys(s.files).filter((f) => f.endsWith(".tf") && fmt(s.files[f]) !== s.files[f]);
      if (!rest.includes("-check")) for (const f of changed) s.files[f] = fmt(s.files[f]);
      if (!changed.length) return { out: [L.dim("(no output: every file is already formatted)")] };
      return { out: [...changed.map((f) => L.out(f)), ...(rest.includes("-check") ? [L.warn("✗ these files need formatting (exit code 3) · run terraform fmt")] : [])] };
    }
    case "validate": {
      if (!s.inited) return { out: [L.err("Error: Missing required provider"), L.out(""), L.out("This configuration requires provider registry.terraform.io/hashicorp/azurerm, but that provider isn't available. You may be able to install it automatically by running:"), L.info("  terraform init")] };
      if (cfg.errors.length) return { out: [L.out("╷"), ...cfg.errors.flatMap((e) => e.split("\n").map((l, i) => (i === 0 ? L.err("│ " + l) : L.out("│ " + l)))), L.out("╵")] };
      return { out: [L.ok("Success! The configuration is valid.")] };
    }
    case "plan": case "apply": case "destroy": {
      const g = gate(s, cfg, true);
      if (g) return { out: g };
      const f = flags(rest);
      const destroy = verb === "destroy" || f.destroy;
      const v = resolveVars(s, cfg, f.vars, f.varFile);
      const p = plan(s, cfg, v, destroy);
      const c = counts(p);
      const out = [L.dim(`Acquiring state lock. This may take a few moments...`), ...Object.keys(s.states[s.ws] ?? {}).map((a) => L.dim(`${a}: Refreshing state... [id=${s.states[s.ws][a].attrs.id}]`)), L.out(""), ...renderPlan(p, destroy)];
      s.lastPlan = { ...c, drift: p.drift.length > 0, ok: true, ws: s.ws };
      s.planned = Object.fromEntries(p.actions.map((a) => [a.addr, a.act]));
      if (verb === "plan") return { out: [...out, L.out(""), L.dim('Note: You didn\'t use the -out option to save this plan, so Terraform can\'t guarantee to take exactly these actions if you run "terraform apply" now.')] };
      if (!p.actions.length && !p.drift.length) return { out };
      if (f.auto) { const r = doApply(s, destroy, f.vars, f.varFile); return { out: [...out, L.out(""), ...r.out], fx: r.fx }; }
      s.pending = { kind: destroy ? "destroy" : "apply", vars: f.vars, varFile: f.varFile };
      return { out: [...out, L.out(""), L.warn(destroy ? "Do you really want to destroy all resources in workspace \"" + s.ws + "\"?" : `Do you want to perform these actions${s.ws !== "default" ? ` in workspace "${s.ws}"` : ""}?`), L.out("  Terraform will perform the actions described above."), L.out("  Only 'yes' will be accepted to approve."), L.out("")] };
    }
    case "output": {
      const g = gate(s, cfg, false);
      if (g) return { out: g };
      const o = outputValues(s, cfg, resolveVars(s, cfg, {}));
      if (!Object.keys(s.states[s.ws] ?? {}).length) return { out: [L.warn("Warning: No outputs found"), L.dim("The state file either has no outputs defined, or all the defined outputs are empty. Run terraform apply first.")] };
      const name = rest.find((a) => !a.startsWith("-"));
      if (name) return o[name] === undefined ? { out: [L.err(`Error: Output "${name}" not found`)] } : { out: [L.out(rest.includes("-raw") ? String(o[name]) : show(o[name]))] };
      return { out: Object.entries(o).map(([k, x]) => L.out(`${k} = ${show(x)}`)) };
    }
    case "state": {
      const st = s.states[s.ws] ?? {};
      if (rest[0] === "list") return { out: Object.keys(st).length ? Object.keys(st).map((a) => L.out(a)) : [L.dim("(empty: nothing has been created in this workspace yet)")] };
      if (rest[0] === "show") {
        const r = st[rest[1] ?? ""];
        if (!r) return { out: [L.err(`No instance found for the given address!`), L.dim("Copy an address from: terraform state list")] };
        const w = Math.max(...Object.keys(r.attrs).map((k) => k.length));
        return { out: [L.dim(`# ${rest[1]}:`), L.out(`resource "${r.type}" "${r.name}" {`), ...Object.entries(r.attrs).sort(([a], [b]) => a.localeCompare(b)).flatMap(([k, v]) => (typeof v === "object" ? [L.out(`    ${k.padEnd(w)} = {`), ...Object.entries(v).map(([a, b]) => L.out(`        "${a}" = ${JSON.stringify(b)}`)), L.out("    }")] : [L.out(`    ${k.padEnd(w)} = ${show(v)}`)])), L.out("}")] };
      }
      return { out: [L.info("terraform state list · terraform state show <address>")] };
    }
    case "workspace": {
      const [sub, name] = rest;
      if (sub === "list" || !sub) return { out: s.workspaces.map((w) => (w === s.ws ? L.ok(`* ${w}`) : L.out(`  ${w}`))) };
      if (sub === "show") return { out: [L.out(s.ws)] };
      if (!name) return { out: [L.err(`Expected a single argument: NAME.`)] };
      if (sub === "new") {
        if (s.workspaces.includes(name)) return { out: [L.err(`Workspace "${name}" already exists`)] };
        s.workspaces.push(name); s.states[name] = {}; s.real[name] = {}; s.ws = name; s.planned = undefined;
        return { out: [L.ok(`Created and switched to workspace "${name}"!`), L.out(""), L.dim(`You're now on a new, empty workspace. Workspaces isolate their state, so if you run "terraform plan" Terraform will not see any existing state for this configuration.`)] };
      }
      if (sub === "select") {
        if (!s.workspaces.includes(name)) return { out: [L.err(`Workspace "${name}" doesn't exist.`), L.dim(`You can create this workspace with the "new" subcommand: terraform workspace new ${name}`)] };
        s.ws = name; s.planned = undefined;
        return { out: [L.ok(`Switched to workspace "${name}".`)] };
      }
      return { out: [L.info("terraform workspace list|show|new NAME|select NAME")] };
    }
    case "force-unlock": {
      const id = rest.find((a) => !a.startsWith("-"));
      if (!s.lock) return { out: [L.err("Failed to unlock state: the state is not locked")] };
      if (!id) return { out: [L.err("Expected a single argument: LOCK_ID"), L.dim("The ID is in the 'Lock Info' of the error message.")] };
      if (id !== s.lock.id) return { out: [L.err(`Failed to unlock state: lock id "${id}" does not match existing lock`), L.dim("Copy the ID exactly from the Lock Info.")] };
      if (rest.includes("-force")) { s.lock = undefined; return { out: [L.ok("Terraform state has been successfully unlocked!")], fx: [{ kind: "burst", at: "vault", color: "#4ade80" }] }; }
      s.pending = { kind: "unlock" };
      return { out: [L.warn("Do you really want to force-unlock?"), L.out("  Terraform will remove the lock on the remote state."), L.out("  This will allow local Terraform commands to modify this state, even though it"), L.out("  may still be in use. Only 'yes' will be accepted to confirm."), L.out("")] };
    }
    default:
      return { out: [L.err(`Terraform has no command named "${verb}".`), L.dim("To see all of Terraform's top-level commands, run: terraform -help")] };
  }
}

function confirm(s: TfState, answer: string): { out: Out; fx?: Fx[] } {
  const p = s.pending!;
  s.pending = undefined;
  const yes = answer.trim() === "yes";
  if (p.kind === "migrate") {
    if (!yes) return { out: [L.warn("Migration cancelled. Your state stays in the local file."), L.dim("Run terraform init -migrate-state again when ready.")] };
    s.backend = "azurerm";
    return { out: [L.ok('Successfully configured the backend "azurerm"! Terraform will automatically use this backend unless the backend configuration changes.'), L.dim("terraform.tfstate on your laptop is now empty: the real state lives in the tfstate blob container."), L.out(""), L.ok("Terraform has been successfully initialized!")], fx: [{ kind: "travel", from: "laptop", to: "vault", color: "#22d3ee" }] };
  }
  if (p.kind === "unlock") {
    if (!yes) return { out: [L.warn("force-unlock cancelled.")] };
    s.lock = undefined;
    return { out: [L.ok("Terraform state has been successfully unlocked!"), L.dim("The state has been unlocked, and Terraform commands should now be able to obtain a new lock on the remote state.")], fx: [{ kind: "burst", at: "vault", color: "#4ade80" }] };
  }
  if (!yes) return { out: [L.err(`Error: ${p.kind === "destroy" ? "Destroy" : "Apply"} cancelled`), L.dim("Nothing was changed. (Only the exact word 'yes' approves.)")] };
  return doApply(s, p.kind === "destroy", p.vars, p.varFile);
}

// ── tiny shell around it ────────────────────────────────
function shell(s: TfState, cmd: string, args: string[]): Out | null {
  const visible = () => {
    const f = Object.keys(s.files).filter((x) => !x.includes("/")).concat(s.backend === "local" && Object.keys(s.states[s.ws] ?? {}).length ? ["terraform.tfstate"] : []);
    return { files: f, dirs: ["modules/", ...(s.inited ? [".terraform/"] : [])] };
  };
  switch (cmd) {
    case "pwd": return [L.out("/home/maya/pizza-infra")];
    case "whoami": return [L.out("maya")];
    case "ls": {
      const all = args.includes("-a") || args.includes("-la") || args.includes("-al");
      const p = args.find((a) => !a.startsWith("-"))?.replace(/\/$/, "");
      if (p) {
        const inside = Object.keys(s.files).filter((f) => f.startsWith(p + "/")).map((f) => f.slice(p.length + 1).split("/")[0]);
        return inside.length ? [L.out([...new Set(inside)].join("  "))] : [L.err(`ls: cannot access '${p}': No such file or directory`)];
      }
      const v = visible();
      return [L.out([...v.dirs, ...v.files].filter((n) => all || !n.startsWith(".")).sort().join("  "))];
    }
    case "cat": case "less": case "head": {
      const f = args.find((a) => !a.startsWith("-"));
      if (!f) return [L.err(`${cmd}: missing file name`)];
      if (f === "terraform.tfstate") return s.backend === "local" && Object.keys(s.states[s.ws] ?? {}).length ? stateJson(s).split("\n").map(L.out).concat([L.warn("⚠ every attribute in plain text, on one laptop. Lose the laptop = lose track of prod.")]) : [L.err("cat: terraform.tfstate: No such file or directory")];
      const t = s.files[f.replace(/^\.\//, "")];
      return t === undefined ? [L.err(`cat: ${f}: No such file or directory`)] : t.replace(/\n$/, "").split("\n").map((l) => (l.trim().startsWith("#") ? L.dim(l) : L.out(l)));
    }
    case "sed": {
      if (!args.includes("-i")) return [L.err("this lab only supports in-place edits: sed -i 's/old/new/' FILE")];
      const [expr, file] = args.filter((a) => a !== "-i");
      const m = /^s(.)(.*?)\1(.*?)\1(g?)$/.exec(expr ?? "");
      if (!m || !file) return [L.err("usage: sed -i 's/old/new/' FILE")];
      if (s.files[file] === undefined) return [L.err(`sed: can't read ${file}: No such file or directory`)];
      let re: RegExp;
      try { re = new RegExp(m[2], m[4] ? "g" : ""); } catch { return [L.err(`sed: -e expression #1: invalid pattern`)]; }
      const next = s.files[file].replace(re, m[3]);
      if (next === s.files[file]) return [L.dim(`(nothing matched '${m[2]}' in ${file}, file unchanged)`)];
      s.files[file] = next;
      return [L.dim(`edited ${file}`)];
    }
    case "mv": case "cp": {
      const [a, b] = args;
      if (!a || !b) return [L.err(`${cmd}: missing file operand`)];
      if (s.files[a] === undefined) return [L.err(`${cmd}: cannot stat '${a}': No such file or directory`)];
      s.files[b] = s.files[a];
      if (cmd === "mv") delete s.files[a];
      return [];
    }
    case "echo": return [L.out(args.join(" "))];
    case "help": return [
      L.info("terraform init · fmt · validate · plan · apply · output · state list|show · workspace … · force-unlock · destroy"),
      L.info("files: ls [-a] · cat FILE · sed -i 's/old/new/' FILE · mv A B · cp A B"),
      L.dim("Terraform asks before changing anything: type yes to approve. Tab completes."),
    ];
    case "az": return [L.dim("(this lab drives Azure through Terraform. The az CLI has its own lab: Azure Cloud.)")];
    default: return null;
  }
}

function runTf(prev: TfState, line: string): RunResult<TfState> {
  const s = clone(prev);
  if (s.pending) return { state: s, ...confirm(s, line) };
  const toks = tokenize(line.trim());
  if (!toks.length) return { state: s, out: [] };
  const [cmd, ...args] = toks;
  if (cmd === "clear") return { state: s, out: [], clear: true };
  if (cmd === "yes" || cmd === "no") return { state: s, out: [L.dim("nothing is waiting for an answer right now")] };
  if (cmd === "terraform" || cmd === "tf") return { state: s, ...terraform(s, args) };
  const out = shell(s, cmd, args);
  return { state: s, out: out ?? [L.err(`${cmd}: command not found`), L.dim("try `help`")] };
}

export const tfEngine: LabEngine<TfState> = {
  init: initTf,
  run: runTf,
  prompt: (s) => (s.pending ? "  Enter a value:" : `maya@laptop:~/pizza-infra (${s.ws})$`),
  scene: tfScene,
  words: ["terraform", "init", "-migrate-state", "fmt", "-check", "validate", "plan", "apply", "-auto-approve", "destroy", "output", "state", "list", "show", "workspace", "new", "select", "force-unlock", "-var", "-var-file=", "version", "yes", "no", "ls", "cat", "sed", "-i", "mv", "cp", "help", "clear",
    "main.tf", "variables.tf", "outputs.tf", "terraform.tfvars", "terraform.tfstate", "backend.tf.example", "backend.tf", "registry.tf.disabled", "registry.tf", "pipeline-482.log", "modules/registry",
    "azurerm_resource_group.main", "azurerm_virtual_network.main", "azurerm_subnet.app", "module.registry.azurerm_container_registry.this", LOCK_ID, `/subscriptions/${SUB}`],
};
