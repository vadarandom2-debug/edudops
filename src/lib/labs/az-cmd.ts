import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import type { Fx } from "./scene";
import { LAW_ID, ME, MI_PRINCIPAL, SUBS, TENANT, azScene, initAz, podStatus, resId, rgId, subId, type AzKind, type AzRes, type AzState } from "./az";

type Out = Line[];
type R = { out: Out; fx?: Fx[] };
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const ROLES = ["Owner", "Contributor", "Reader", "Key Vault Secrets Officer", "Key Vault Secrets User", "Key Vault Administrator", "AcrPull", "AcrPush"];
const REGIONS = [["West Europe", "westeurope", "(Europe) West Europe"], ["Germany West Central", "germanywestcentral", "(Europe) Germany West Central"], ["North Europe", "northeurope", "(Europe) North Europe"], ["Sweden Central", "swedencentral", "(Europe) Sweden Central"], ["East US", "eastus", "(US) East US"], ["Central India", "centralindia", "(Asia Pacific) Central India"]];
const MENU_DOCKERFILE = "FROM node:22-alpine\nWORKDIR /app\nCOPY . .\nRUN npm ci --omit=dev\nUSER node\nCMD [\"node\", \"server.js\"]\n";

/** --flag value / -f value / --flag=value; repeated values for --tags */
function opts(args: string[]) {
  const o: Record<string, string> = {};
  const multi: Record<string, string[]> = {};
  const pos: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith("-")) { pos.push(a); continue; }
    const [k, inline] = a.split(/=([\s\S]*)/);
    const vals: string[] = [];
    if (inline !== undefined) vals.push(inline);
    else while (args[i + 1] !== undefined && !args[i + 1].startsWith("-")) { vals.push(args[++i]); if (!["--tags", "--assignee"].includes(k)) break; }
    o[k] = vals[0] ?? "true";
    multi[k] = vals;
  }
  const get = (...keys: string[]) => keys.map((k) => o[k]).find((v) => v !== undefined);
  return { o, multi, pos, get, has: (...keys: string[]) => keys.some((k) => k in o) };
}

const pathGet = (obj: unknown, q: string): unknown => q.replace(/^\[\]\./, "").split(".").reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), obj);

/** az's -o json|table|tsv and --query, for objects and lists */
function emit(args: string[], obj: unknown, table?: { cols: string[]; rows: string[][] }): Out {
  const p = opts(args);
  const fmt = p.get("-o", "--output") ?? "json";
  const query = p.get("--query");
  let data = obj;
  if (query) data = Array.isArray(obj) && query.startsWith("[].") ? obj.map((x) => pathGet(x, query)) : pathGet(obj, query);
  if (fmt === "tsv") return (Array.isArray(data) ? data : [data]).map((v) => L.out(typeof v === "object" ? Object.values(v as object).join("\t") : String(v ?? "")));
  if (fmt === "table" && table && !query) {
    const w = table.cols.map((c, i) => Math.max(c.length, ...table.rows.map((r) => (r[i] ?? "").length)));
    return [L.out(table.cols.map((c, i) => c.padEnd(w[i])).join("  ")), L.dim(w.map((x) => "-".repeat(x)).join("  ")), ...table.rows.map((r) => L.out(r.map((c, i) => (c ?? "").padEnd(w[i])).join("  ")))];
  }
  return JSON.stringify(data, null, 2).split("\n").map((l) => L.out(l));
}

const need = (s: AzState): Out | null => (s.logged ? null : [L.err("ERROR: Please run 'az login' to setup account.")]);
const findGroup = (s: AzState, rg?: string): Out | null => (!rg ? [L.err("ERROR: the following arguments are required: --resource-group/-g")] : s.groups[rg] ? null : [L.err(`ERROR: (ResourceGroupNotFound) Resource group '${rg}' could not be found.`)]);
const find = (s: AzState, kind: AzKind, name?: string) => s.res.find((r) => r.kind === kind && r.name === name);
const notFound = (kind: string, name?: string): Out => [L.err(`ERROR: (ResourceNotFound) The ${kind} '${name ?? ""}' was not found. Check the name with a list command.`)];

function account(s: AzState, verb: string | undefined, args: string[]): R {
  const sub = SUBS.find((x) => x.name === s.sub)!;
  const me = { environmentName: "AzureCloud", id: sub.id, isDefault: true, name: sub.name, state: "Enabled", tenantDefaultDomain: TENANT, user: { name: ME, type: "user" } };
  if (verb === "show") return { out: emit(args, me, { cols: ["EnvironmentName", "IsDefault", "Name", "State", "TenantDefaultDomain"], rows: [["AzureCloud", "True", sub.name, "Enabled", TENANT]] }) };
  if (verb === "list") return { out: emit(args, SUBS.map((x) => ({ ...me, id: x.id, name: x.name, isDefault: x.name === s.sub })), { cols: ["Name", "CloudName", "SubscriptionId", "State", "IsDefault"], rows: SUBS.map((x) => [x.name, "AzureCloud", x.id, "Enabled", x.name === s.sub ? "True" : "False"]) }) };
  if (verb === "set") {
    const want = opts(args).get("--subscription", "-s", "--name", "-n");
    const hit = SUBS.find((x) => x.name.toLowerCase() === (want ?? "").toLowerCase() || x.id === want);
    if (!hit) return { out: [L.err(`ERROR: The subscription of '${want ?? ""}' doesn't exist in cloud 'AzureCloud'.`), L.dim('names with spaces need quotes: az account set --subscription "Rocket Pizza Dev"')] };
    s.sub = hit.name;
    return { out: [], fx: [{ kind: "travel", from: "me", to: `sub:${hit.name}`, color: "#f59e0b" }] };
  }
  if (verb === "list-locations") return { out: emit(args, REGIONS.map(([d, n, r]) => ({ displayName: d, name: n, regionalDisplayName: r })), { cols: ["DisplayName", "Name", "RegionalDisplayName"], rows: REGIONS }) };
  return { out: [L.info("az account show · list · set --subscription NAME · list-locations")] };
}

function group(s: AzState, verb: string | undefined, args: string[]): R {
  const p = opts(args);
  const name = p.get("--name", "-n", "--resource-group", "-g");
  const tags = () => Object.fromEntries((p.multi["--tags"] ?? []).map((t) => t.split("=")).filter((x) => x[0]).map(([k, v]) => [k, v ?? ""]));
  const view = (n: string) => ({ id: rgId(s, n), location: s.groups[n].location, managedBy: s.groups[n].managedBy ?? null, name: n, properties: { provisioningState: "Succeeded" }, tags: s.groups[n].tags, type: "Microsoft.Resources/resourceGroups" });
  switch (verb) {
    case "create": {
      const loc = p.get("--location", "-l");
      if (!name || !loc) return { out: [L.err("ERROR: the following arguments are required: --name/-n, --location/-l")] };
      if (!REGIONS.some((r) => r[1] === loc)) return { out: [L.err(`ERROR: (LocationNotAvailableForResourceGroup) The provided location '${loc}' is not available for resource group.`), L.dim("use the short Name column: az account list-locations -o table")] };
      s.groups[name] = { location: loc, tags: tags(), sub: s.sub };
      return { out: emit(args, view(name)), fx: [{ kind: "burst", at: `rg:${name}`, color: "#22d3ee" }] };
    }
    case "list": {
      const mine = Object.keys(s.groups).filter((n) => s.groups[n].sub === s.sub);
      return { out: mine.length ? emit(args, mine.map(view), { cols: ["Name", "Location", "Status"], rows: mine.map((n) => [n, s.groups[n].location, "Succeeded"]) }) : [L.out("[]")] };
    }
    case "show": return findGroup(s, name) ? { out: findGroup(s, name)! } : { out: emit(args, view(name!)) };
    case "update": {
      const miss = findGroup(s, name);
      if (miss) return { out: miss };
      const set = p.get("--set");
      if (p.has("--tags")) s.groups[name!].tags = tags();
      if (set) { const m = /^tags\.(\w+)=(.*)$/.exec(set); if (m) s.groups[name!].tags[m[1]] = m[2]; }
      return { out: emit(args, view(name!)) };
    }
    case "delete": {
      const miss = findGroup(s, name);
      if (miss) return { out: miss };
      if (!p.has("--yes", "-y")) { s.pending = { kind: "group-delete", rg: name! }; return { out: [L.warn("Are you sure you want to perform this operation? (y/n):")] }; }
      return deleteGroup(s, name!, p.has("--no-wait"));
    }
    default: return { out: [L.info("az group create|list|show|update|delete")] };
  }
}

function deleteGroup(s: AzState, rg: string, noWait = false): R {
  const gone = s.res.filter((r) => r.rg === rg);
  const mc = Object.keys(s.groups).filter((g) => s.groups[g].managedBy && gone.some((r) => r.kind === "aks" && s.groups[g].managedBy === resId(s, r)));
  s.res = s.res.filter((r) => r.rg !== rg);
  for (const g of [rg, ...mc]) delete s.groups[g];
  s.roles = s.roles.filter((r) => !r.scope.includes(`/resourceGroups/${rg}`));
  if (gone.some((r) => r.kind === "aks")) { s.deploys = []; s.kube = undefined; s.attached = false; }
  if (gone.some((r) => r.kind === "acr")) s.images = [];
  return { out: [L.dim(noWait ? "(--no-wait: Azure keeps deleting in the background)" : ""), L.ok(`✓ deleted ${rg}${mc.length ? ` and ${mc.join(", ")}` : ""}: ${gone.length} resource${gone.length === 1 ? "" : "s"} gone (${gone.map((r) => r.name).join(", ") || "nothing inside"})`), L.dim("Everything inside a resource group lives and dies with it. That's why one app = one group.")], fx: [{ kind: "burst", at: `sub:${s.sub}`, color: "#fb7185" }] };
}

function makeRes(s: AzState, kind: AzKind, name: string, rg: string, extra: Record<string, string> = {}, state?: string): AzRes {
  const r: AzRes = { kind, name, rg, extra, state };
  s.res = s.res.filter((x) => !(x.kind === kind && x.name === name));
  s.res.push(r);
  return r;
}

function vm(s: AzState, verb: string | undefined, args: string[]): R {
  const p = opts(args);
  const rg = p.get("--resource-group", "-g"), name = p.get("--name", "-n");
  if (verb === "list") {
    const list = s.res.filter((r) => r.kind === "vm");
    const d = p.has("-d", "--show-details");
    return { out: list.length ? emit(args, list.map((r) => ({ name: r.name, resourceGroup: r.rg, location: s.groups[r.rg]?.location, ...(d ? { powerState: `VM ${r.state}`, publicIps: r.extra.ip } : {}) })), { cols: ["Name", "ResourceGroup", "Location", ...(d ? ["PowerState", "PublicIps"] : [])], rows: list.map((r) => [r.name, r.rg, s.groups[r.rg]?.location ?? "", ...(d ? [`VM ${r.state}`, r.extra.ip] : [])]) }) : [L.out("[]")] };
  }
  const miss = findGroup(s, rg);
  if (miss) return { out: miss };
  if (!name) return { out: [L.err("ERROR: the following arguments are required: --name/-n")] };
  if (verb === "create") {
    if (!p.get("--image")) return { out: [L.err("ERROR: the following arguments are required: --image")] };
    if (!p.has("--generate-ssh-keys", "--ssh-key-values", "--admin-password")) return { out: [L.err("ERROR: An RSA key file or key value must be supplied to SSH Key Value. You can use --generate-ssh-keys to let CLI generate one for you")] };
    const r = makeRes(s, "vm", name, rg!, { ip: "198.51.100.24", size: p.get("--size") ?? "Standard_DS1_v2", user: p.get("--admin-username") ?? "azureuser" }, "running");
    return { out: [L.dim("SSH key files '/home/maya/.ssh/id_rsa' and '/home/maya/.ssh/id_rsa.pub' have been generated under ~/.ssh to allow SSH access to the VM."), ...emit(args, { fqdns: "", id: resId(s, r), location: s.groups[rg!].location, macAddress: "00-0D-3A-00-00-42", powerState: "VM running", privateIpAddress: "10.0.0.4", publicIpAddress: r.extra.ip, resourceGroup: rg, zones: "" })], fx: [{ kind: "burst", at: `res:vm:${name}`, color: "#4ade80" }] };
  }
  const r = find(s, "vm", name);
  if (!r) return { out: notFound("virtual machine", name) };
  const to = (st: string, msg: Out): R => { r.state = st; return { out: msg, fx: [{ kind: "burst", at: `res:vm:${name}`, color: st === "running" ? "#4ade80" : st === "stopped" ? "#f59e0b" : "#a78bfa" }] }; };
  if (verb === "stop") return to("stopped", [L.warn("Warning: The VM has been stopped but is still allocated, so you are still being billed for the compute (CPU and RAM)."), L.warn("Use 'az vm deallocate' to stop the bill for compute. You only keep paying for the disk.")]);
  if (verb === "deallocate") return to("deallocated", [L.dim("(deallocated: the VM gave its CPU/RAM back to Azure. Disk and config stay. `az vm start` brings it back.)")]);
  if (verb === "start") return to("running", []);
  if (verb === "show") return { out: emit(args, { name: r.name, resourceGroup: r.rg, powerState: `VM ${r.state}`, hardwareProfile: { vmSize: r.extra.size }, publicIps: r.extra.ip }) };
  return { out: [L.info("az vm create|list|show|stop|deallocate|start")] };
}

function acr(s: AzState, verb: string | undefined, args: string[]): R {
  const p = opts(args);
  const name = p.get("--name", "-n", "--registry", "-r"), rg = p.get("--resource-group", "-g");
  if (verb === "create") {
    const miss = findGroup(s, rg);
    if (miss) return { out: miss };
    if (!name || !/^[a-zA-Z0-9]{5,50}$/.test(name)) return { out: [L.err(`ERROR: (InvalidParameter) Registry name '${name ?? ""}' is invalid: it may contain alpha numeric characters only and must be between 5 and 50 characters.`), L.dim("no dashes: the name becomes NAME.azurecr.io, and it must be unique across ALL of Azure")] };
    const r = makeRes(s, "acr", name, rg!, { sku: p.get("--sku") ?? "Basic" });
    return { out: emit(args, { adminUserEnabled: false, id: resId(s, r), location: s.groups[rg!].location, loginServer: `${name}.azurecr.io`, name, provisioningState: "Succeeded", resourceGroup: rg, sku: { name: r.extra.sku, tier: r.extra.sku } }), fx: [{ kind: "burst", at: `res:acr:${name}`, color: "#22d3ee" }] };
  }
  const r = find(s, "acr", name);
  if (!r) return { out: notFound("registry", name) };
  if (verb === "login") return { out: [L.ok("Login Succeeded")] };
  if (verb === "build") {
    const tag = p.get("--image", "-t");
    if (!tag) return { out: [L.err("ERROR: the following arguments are required: --image/-t")] };
    if (s.cwd !== "~/menu" || !p.pos.includes(".")) return { out: [L.err("ERROR: Unable to find 'Dockerfile' in the source context."), L.dim("cd into the folder with the Dockerfile and pass . as the source: cd menu")] };
    if (!s.images.includes(tag)) s.images.push(tag);
    return { out: [L.dim("Packing source code into tar to upload..."), L.dim("Uploading archived source code from '/tmp/build_archive_fake.tar.gz'..."), L.out("Queued a build with ID: ca1"), L.out("Waiting for an agent..."), L.out("Step 1/6 : FROM node:22-alpine"), L.out("Step 4/6 : RUN npm ci --omit=dev"), L.out(" ---> added 112 packages in 6s"), L.out("Step 6/6 : CMD [\"node\", \"server.js\"]"), L.out(`Successfully tagged ${name}.azurecr.io/${tag}`), L.ok(`Successfully pushed image: ${name}.azurecr.io/${tag}`), L.ok("Run ID: ca1 was successful after 41s")], fx: [{ kind: "travel", from: "me", to: `res:acr:${name}`, color: "#22d3ee" }] };
  }
  if (verb === "repository") {
    const sub = args[0];
    const repos = [...new Set(s.images.map((i) => i.split(":")[0]))];
    if (sub === "list") return { out: repos.length ? emit(args, repos, { cols: ["Result"], rows: repos.map((x) => [x]) }) : [L.out("[]")] };
    if (sub === "show-tags") { const repo = p.get("--repository"); const t = s.images.filter((i) => i.startsWith(repo + ":")).map((i) => i.split(":")[1]); return { out: emit(args, t, { cols: ["Result"], rows: t.map((x) => [x]) }) }; }
  }
  return { out: [L.info("az acr create|login|build|repository list|repository show-tags")] };
}

function aks(s: AzState, verb: string | undefined, args: string[]): R {
  const p = opts(args);
  const rg = p.get("--resource-group", "-g"), name = p.get("--name", "-n");
  const miss = findGroup(s, rg);
  if (miss) return { out: miss };
  const attach = (want?: string): Out | null => {
    if (!want) return null;
    if (!find(s, "acr", want)) return notFound("registry", want);
    s.attached = true;
    s.roles.push({ who: `${name}-agentpool (kubelet identity)`, role: "AcrPull", scope: resId(s, find(s, "acr", want)!) });
    return [L.dim("AAD role propagation done[############################################]  100.0000%")];
  };
  if (verb === "create") {
    if (!name) return { out: [L.err("ERROR: the following arguments are required: --name/-n")] };
    const r = makeRes(s, "aks", name, rg!, { nodes: p.get("--node-count", "-c") ?? "3", version: "1.31.2" });
    const mc = `MC_${rg}_${name}_${s.groups[rg!].location}`;
    s.groups[mc] = { location: s.groups[rg!].location, tags: {}, sub: s.sub, managedBy: resId(s, r) };
    const a = attach(p.get("--attach-acr"));
    if (a && a[0].t === "err") return { out: a };
    return { out: [L.dim("Running .."), ...(a ?? []), ...emit(args, { fqdn: `${name}-dns-fake.hcp.${s.groups[rg!].location}.azmk8s.io`, kubernetesVersion: r.extra.version, location: s.groups[rg!].location, name, nodeResourceGroup: mc, agentPoolProfiles: [{ count: Number(r.extra.nodes), name: "nodepool1", vmSize: p.get("--node-vm-size") ?? "Standard_DS2_v2" }], provisioningState: "Succeeded" })], fx: [{ kind: "burst", at: `res:aks:${name}`, color: "#a78bfa" }] };
  }
  const r = find(s, "aks", name);
  if (!r) return { out: notFound("managed cluster", name) };
  if (verb === "get-credentials") { s.kube = name; return { out: [L.out(`Merged "${name}" as current context in /home/maya/.kube/config`)] }; }
  if (verb === "update") { const a = attach(p.get("--attach-acr")); return { out: a ?? [L.info("az aks update … --attach-acr REGISTRY")], fx: a ? [{ kind: "travel", from: `res:acr:${find(s, "acr", p.get("--attach-acr"))?.name}`, to: `res:aks:${name}`, color: "#4ade80" }] : undefined }; }
  if (verb === "show") return { out: emit(args, { name, provisioningState: "Succeeded", kubernetesVersion: r.extra.version, nodeCount: Number(r.extra.nodes) }) };
  return { out: [L.info("az aks create|get-credentials|update|show")] };
}

function keyvault(s: AzState, verb: string | undefined, args: string[]): R {
  const p = opts(args);
  if (verb === "create") {
    const rg = p.get("--resource-group", "-g"), name = p.get("--name", "-n");
    const miss = findGroup(s, rg);
    if (miss) return { out: miss };
    if (!name || !/^[a-zA-Z][a-zA-Z0-9-]{1,22}[a-zA-Z0-9]$/.test(name)) return { out: [L.err("ERROR: Vault name must be 3-24 characters: letters, digits and dashes, starting with a letter.")] };
    const r = makeRes(s, "kv", name, rg!);
    s.secrets[name] = [];
    return { out: emit(args, { id: resId(s, r), location: s.groups[rg!].location, name, properties: { enableRbacAuthorization: true, enableSoftDelete: true, softDeleteRetentionInDays: 90, vaultUri: `https://${name}.vault.azure.net/` }, resourceGroup: rg }), fx: [{ kind: "burst", at: `res:kv:${name}`, color: "#fcd34d" }] };
  }
  if (verb === "show") { const r = find(s, "kv", p.get("--name", "-n")); return r ? { out: emit(args, { id: resId(s, r), name: r.name, properties: { enableRbacAuthorization: true, vaultUri: `https://${r.name}.vault.azure.net/` } }) } : { out: notFound("vault", p.get("--name", "-n")) }; }
  if (verb === "secret") {
    const sub = args[0], vault = p.get("--vault-name"), sname = p.get("--name", "-n");
    const r = find(s, "kv", vault);
    if (!r) return { out: notFound("vault", vault) };
    const can = (write: boolean) => s.roles.some((x) => x.who === ME && resId(s, r).startsWith(x.scope) && (x.role === "Key Vault Secrets Officer" || x.role === "Key Vault Administrator" || (!write && x.role === "Key Vault Secrets User")));
    const deny = (action: string): R => ({ out: [L.err(`ERROR: (Forbidden) Caller is not authorized to perform action on resource.`), L.out(`If role assignments were recently changed, please wait several minutes for role assignments to become effective.`), L.out(`Caller: appid=04b07795-fake;oid=6c0ffee0-maya;upn=${ME}`), L.out(`Action: 'Microsoft.KeyVault/vaults/secrets/${action}'`), L.out(`Resource: '${resId(s, r).toLowerCase()}/secrets/${sname ?? ""}'`), L.out("Assignment: (not found)"), L.out("Vault: " + r.name + ";location=" + s.groups[r.rg].location)], fx: [{ kind: "burst", at: `res:kv:${r.name}`, color: "#fb7185" }] });
    if (sub === "set") {
      if (!can(true)) return deny("setSecret/action");
      if (!sname || !p.get("--value")) return { out: [L.err("ERROR: the following arguments are required: --name/-n, --value")] };
      if (!s.secrets[r.name].includes(sname)) s.secrets[r.name].push(sname);
      return { out: emit(args, { attributes: { enabled: true, recoveryLevel: "Recoverable+Purgeable" }, id: `https://${r.name}.vault.azure.net/secrets/${sname}/3f9c0ffee0fake`, name: sname, value: p.get("--value") }), fx: [{ kind: "travel", from: "me", to: `res:kv:${r.name}`, color: "#fcd34d" }] };
    }
    if (sub === "show") {
      if (!can(false)) return deny("getSecret/action");
      if (!s.secrets[r.name].includes(sname ?? "")) return { out: [L.err(`ERROR: (SecretNotFound) A secret with (name/id) ${sname} was not found in this key vault.`)] };
      return { out: emit(args, { id: `https://${r.name}.vault.azure.net/secrets/${sname}/3f9c0ffee0fake`, name: sname, value: "not-a-real-password" }) };
    }
    if (sub === "list") return can(false) ? { out: emit(args, s.secrets[r.name].map((n) => ({ name: n, enabled: true })), { cols: ["Name", "Enabled"], rows: s.secrets[r.name].map((n) => [n, "True"]) }) } : deny("readMetadata/action");
  }
  return { out: [L.info("az keyvault create|show · az keyvault secret set|show|list")] };
}

function role(s: AzState, args: string[]): R {
  const [sub, verb, ...rest] = args;
  if (sub !== "assignment") return { out: [L.info("az role assignment create|list")] };
  const p = opts(rest);
  if (verb === "create") {
    const rl = p.get("--role"), who = p.get("--assignee", "--assignee-object-id"), scope = p.get("--scope");
    if (!rl || !who || !scope) return { out: [L.err("ERROR: --role, --assignee and --scope are required")] };
    if (!ROLES.includes(rl)) return { out: [L.err(`ERROR: Role '${rl}' doesn't exist.`), L.dim(`try one of: ${ROLES.join(", ")}`)] };
    const valid = who === ME || s.res.some((r) => r.kind === "identity" && r.extra.principalId === who);
    if (!valid) return { out: [L.err(`ERROR: Cannot find user or service principal in graph database for '${who}'.`), L.dim("use a user's sign-in name, or an identity's principalId (a GUID)")] };
    const target = scope.replace(/\/$/, "");
    const ok = target === `/subscriptions/${subId(s.sub)}` || Object.keys(s.groups).some((g) => target === rgId(s, g)) || s.res.some((r) => target.toLowerCase() === resId(s, r).toLowerCase());
    if (!ok) return { out: [L.err(`ERROR: (InvalidResourceId) The scope '${scope}' is not a valid or existing resource.`), L.dim("copy the id: az keyvault show -n VAULT --query id -o tsv")] };
    const real = s.res.find((r) => target.toLowerCase() === resId(s, r).toLowerCase());
    s.roles.push({ who, role: rl, scope: real ? resId(s, real) : target });
    return { out: emit(rest, { principalId: who === ME ? "6c0ffee0-0000-4000-8000-00000000ma1a" : who, principalType: who === ME ? "User" : "ServicePrincipal", roleDefinitionName: rl, scope: target, type: "Microsoft.Authorization/roleAssignments" }), fx: real ? [{ kind: "travel", from: who === ME ? "me" : `res:identity:${s.res.find((r) => r.extra.principalId === who)?.name}`, to: `res:${real.kind}:${real.name}`, color: "#fcd34d" }] : undefined };
  }
  if (verb === "list") {
    const who = p.get("--assignee"), scope = p.get("--scope");
    const base = [{ who: ME, role: "Owner", scope: `/subscriptions/${subId(s.sub)}` }];
    const list = [...base, ...s.roles].filter((r) => (!who || r.who === who) && (!scope || r.scope.toLowerCase() === scope.toLowerCase() || scope.toLowerCase().startsWith(r.scope.toLowerCase())));
    return { out: emit(rest, list.map((r) => ({ principalName: r.who, roleDefinitionName: r.role, scope: r.scope })), { cols: ["Principal", "Role", "Scope"], rows: list.map((r) => [r.who, r.role, r.scope.replace(/^\/subscriptions\/[^/]+/, "/subscriptions/…")]) }) };
  }
  return { out: [L.info("az role assignment create --role ROLE --assignee WHO --scope ID · list")] };
}

function monitor(s: AzState, args: string[]): R {
  const [area, a2, a3, ...rest] = args;
  if (area !== "log-analytics") return { out: [L.info("az monitor log-analytics workspace create · az monitor log-analytics query")] };
  if (a2 === "workspace" && a3 === "create") {
    const p = opts(rest);
    const rg = p.get("--resource-group", "-g"), name = p.get("--workspace-name", "--name", "-n");
    const miss = findGroup(s, rg);
    if (miss) return { out: miss };
    if (!name) return { out: [L.err("ERROR: the following arguments are required: --name/-n")] };
    const r = makeRes(s, "law", name, rg!, { customerId: LAW_ID });
    return { out: emit(rest, { customerId: LAW_ID, id: resId(s, r), location: s.groups[rg!].location, name, retentionInDays: 30, sku: { name: "PerGB2018" } }) };
  }
  if (a2 === "query") {
    const p = opts([a3, ...rest].filter(Boolean));
    const w = p.get("--workspace", "-w"), q = p.get("--analytics-query");
    const law = s.res.find((r) => r.kind === "law" && (r.extra.customerId === w || r.name === w));
    if (!law) return { out: [L.err(`ERROR: (PathNotFoundError) The requested path does not exist: workspace '${w ?? ""}'`), L.dim("pass the workspace's customerId (a GUID) with -w")] };
    if (!q) return { out: [L.err("ERROR: the following arguments are required: --analytics-query")] };
    s.queried = true;
    const rows = [["2026-12-07T20:50:00Z", "3"], ["2026-12-07T20:55:00Z", "2"], ["2026-12-07T21:00:00Z", "4"], ["2026-12-07T21:05:00Z", "187"], ["2026-12-07T21:10:00Z", "9"]];
    const note = law.name === w ? [L.dim("(the real CLI wants the customerId GUID here; this lab accepts the name too)")] : [];
    return { out: [...note, ...emit(rest, rows.map(([t, c]) => ({ TimeGenerated: t, count_: c, TableName: "PrimaryResult" })), { cols: ["TableName", "TimeGenerated", "count_"], rows: rows.map(([t, c]) => ["PrimaryResult", t, c]) }), L.warn("⚠ 187 errors at 21:05: that spike is what an alert rule would page someone about.")] };
  }
  return { out: [L.info("az monitor log-analytics workspace create · query")] };
}

function azCmd(s: AzState, args: string[]): R {
  const [area, verb, ...rest] = args;
  if (area === "login") {
    s.logged = true;
    return { out: [L.dim("A web browser has been opened at https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize."), L.dim("Please continue the login in the web browser. (simulated: you're signed in as " + ME + ")"), L.out(""), L.out("Retrieving tenants and subscriptions for the selection..."), L.out(""), L.out("[Tenant and subscription selection]"), L.out(""), L.out("No     Subscription name    Subscription ID                       Tenant"), L.out("-----  -------------------  ------------------------------------  --------------------"), ...SUBS.map((x, i) => L.out(`[${i + 1}]${i === 0 ? " *" : "  "}  ${x.name.padEnd(19)}  ${x.id}  ${TENANT}`)), L.out(""), L.out(`The default is marked with an *; the default subscription is '${SUBS[0].name}' (${SUBS[0].id}).`), L.ok(`Tenant: ${TENANT}`), L.ok(`Subscription: ${s.sub} (${subId(s.sub)})`)], fx: [{ kind: "burst", at: "me", color: "#f59e0b" }] };
  }
  if (area === "version" || area === "--version") return { out: [L.out("azure-cli                         2.67.0"), L.out("core                              2.67.0"), L.out("extensions:"), L.out("aks-preview                       13.0.0b1")] };
  const gate = need(s);
  if (gate) return { out: gate };
  if (area === "account") return account(s, verb, rest);
  if (area === "group") return group(s, verb, rest);
  if (area === "vm") return vm(s, verb, rest);
  if (area === "acr") return acr(s, verb, rest);
  if (area === "aks") return aks(s, verb, rest);
  if (area === "keyvault") return keyvault(s, verb, rest);
  if (area === "role") return role(s, [verb, ...rest]);
  if (area === "monitor") return monitor(s, [verb, ...rest]);
  if (area === "identity" && verb === "create") {
    const p = opts(rest);
    const rg = p.get("--resource-group", "-g"), name = p.get("--name", "-n");
    const miss = findGroup(s, rg);
    if (miss) return { out: miss };
    if (!name) return { out: [L.err("ERROR: the following arguments are required: --name/-n")] };
    const r = makeRes(s, "identity", name, rg!, { principalId: MI_PRINCIPAL, clientId: "22222222-3333-4444-8555-000000000001" });
    return { out: emit(rest, { clientId: r.extra.clientId, id: resId(s, r), location: s.groups[rg!].location, name, principalId: MI_PRINCIPAL, resourceGroup: rg, tenantId: "33333333-0000-4000-8000-0000000t3na7" }), fx: [{ kind: "burst", at: `res:identity:${name}`, color: "#f43f7f" }] };
  }
  if (area === "resource" && verb === "list") {
    const rg = opts(rest).get("--resource-group", "-g");
    const list = s.res.filter((r) => !rg || r.rg === rg);
    return { out: list.length ? emit(rest, list.map((r) => ({ name: r.name, resourceGroup: r.rg, type: resId(s, r).split("/providers/")[1].split("/").slice(0, 2).join("/") })), { cols: ["Name", "ResourceGroup", "Location", "Type"], rows: list.map((r) => [r.name, r.rg, s.groups[r.rg]?.location ?? "", resId(s, r).split("/providers/")[1].split("/").slice(0, 2).join("/")]) }) : [L.out("[]")] };
  }
  if (area === "consumption" && verb === "budget") {
    const [sub, ...more] = rest;
    const p = opts(more);
    if (sub === "create") {
      const n = p.get("--budget-name"), amt = Number(p.get("--amount"));
      if (!n || !amt || !p.get("--time-grain") || !p.get("--start-date") || !p.get("--end-date")) return { out: [L.err("ERROR: the following arguments are required: --budget-name, --amount, --time-grain, --start-date, --end-date")] };
      s.budget = { name: n, amount: amt };
      return { out: emit(more, { amount: String(amt), category: "Cost", name: n, timeGrain: p.get("--time-grain"), timePeriod: { start: `${p.get("--start-date")}T00:00:00Z`, end: `${p.get("--end-date")}T00:00:00Z` } }), fx: [{ kind: "burst", at: "me", color: "#4ade80" }] };
    }
    if (sub === "list") return { out: s.budget ? emit(more, [s.budget], { cols: ["Name", "Amount", "TimeGrain"], rows: [[s.budget.name, String(s.budget.amount), "Monthly"]] }) : [L.out("[]")] };
  }
  if (area === "ad" && verb === "signed-in-user") return { out: emit(rest.slice(1), { displayName: "Maya", userPrincipalName: ME }) };
  return { out: [L.err(`ERROR: '${area ?? ""}${verb ? " " + verb : ""}' is misspelled or not recognized by the system.`), L.dim("try `help` for the commands this lab knows")] };
}

function kubectl(s: AzState, args: string[]): R {
  if (!s.kube) return { out: [L.err("E1207 21:00:00.000000 couldn't get current server API group list: Get \"http://localhost:8080/api\": dial tcp 127.0.0.1:8080: connect: connection refused"), L.dim("kubectl has no cluster yet: az aks get-credentials -g RG -n CLUSTER")] };
  const aksRes = find(s, "aks", s.kube)!;
  const [verb, what, ...rest] = args;
  if (verb === "get" && /^nodes?$/.test(what ?? "")) return { out: [L.out("NAME                                STATUS   ROLES    AGE   VERSION"), ...Array.from({ length: Number(aksRes.extra.nodes) }, (_, i) => L.out(`aks-nodepool1-31415926-vmss00000${i}   Ready    <none>   4m    v${aksRes.extra.version}`))] };
  if (verb === "create" && what === "deployment") {
    const name = rest.find((a) => !a.startsWith("-"));
    const img = rest.find((a) => a.startsWith("--image="))?.slice(8) ?? rest[rest.indexOf("--image") + 1];
    if (!name || !img) return { out: [L.err("error: required flag(s) \"image\" not set")] };
    s.deploys = s.deploys.filter((d) => d.name !== name).concat({ name, image: img });
    return { out: [L.out(`deployment.apps/${name} created`)] };
  }
  if (verb === "get" && /^(pods?|po)$/.test(what ?? "")) return { out: s.deploys.length ? [L.out("NAME                    READY   STATUS             RESTARTS   AGE"), ...s.deploys.map((d) => { const st = podStatus(s, d.image); return (st === "Running" ? L.ok : L.red)(`${(d.name + "-7d4b9c-xk2p").padEnd(24)}${st === "Running" ? "1/1" : "0/1"}     ${st.padEnd(19)}0          2m`); })] : [L.out("No resources found in default namespace.")] };
  if (verb === "describe" && /^(pods?|po)$/.test(what ?? "")) {
    const d = s.deploys[0];
    if (!d) return { out: [L.out("No resources found in default namespace.")] };
    const st = podStatus(s, d.image);
    return { out: [L.out(`Name:   ${d.name}-7d4b9c-xk2p`), L.out(`Image:  ${d.image}`), L.out(`Status: ${st === "Running" ? "Running" : "Pending"}`), L.out("Events:"), ...(st === "Running" ? [L.ok(`  Normal  Pulled   Successfully pulled image "${d.image}"`), L.ok("  Normal  Started  Started container")] : [L.red(`  Warning  Failed  Failed to pull image "${d.image}": failed to authorize: failed to fetch anonymous token: unexpected status: 401 Unauthorized`), L.red("  Warning  Failed  Error: ImagePullBackOff")])] };
  }
  if (verb === "rollout" || verb === "delete") return { out: [L.dim("(this lab only needs: kubectl get nodes|pods · create deployment · describe pods)")] };
  return { out: [L.info("kubectl get nodes · kubectl create deployment NAME --image=IMAGE · kubectl get pods · kubectl describe pods")] };
}

function runAz(prev: AzState, line: string): RunResult<AzState> {
  const s = clone(prev);
  const toks = tokenize(line.trim());
  if (s.pending) {
    const p = s.pending;
    s.pending = undefined;
    if (/^y(es)?$/i.test(line.trim())) return { state: s, ...deleteGroup(s, p.rg) };
    return { state: s, out: [L.dim("Operation cancelled. Nothing was deleted.")] };
  }
  if (!toks.length) return { state: s, out: [] };
  const [cmd, ...args] = toks;
  if (cmd === "clear") return { state: s, out: [], clear: true };
  if (cmd === "az") return { state: s, ...azCmd(s, args) };
  if (cmd === "kubectl") return { state: s, ...kubectl(s, args) };
  if (cmd === "help") return { state: s, out: [
    L.info("az login · account show|list|set|list-locations · group create|list|update|delete · vm create|list|show|stop|deallocate|start"),
    L.info("az acr create|build|repository list · aks create|get-credentials|update · keyvault create|show|secret set|show|list"),
    L.info("az role assignment create|list · identity create · monitor log-analytics workspace create|query · consumption budget create · resource list"),
    L.dim("also: kubectl get nodes|pods · ls · cd menu · cat FILE · -o table|tsv · --query NAME · Tab completes"),
  ] };
  if (cmd === "ls") return { state: s, out: [L.out(s.cwd === "~" ? "clouddrive  menu" : "Dockerfile  package.json  server.js")] };
  if (cmd === "cd") { const to = args[0] ?? "~"; if (/^(\.\.|~|\/home\/maya)$/.test(to)) s.cwd = "~"; else if (/^(\.\/)?menu\/?$/.test(to) && s.cwd === "~") s.cwd = "~/menu"; else return { state: s, out: [L.err(`bash: cd: ${to}: No such file or directory`)] }; return { state: s, out: [] }; }
  if (cmd === "cat") { const f = args[0]; if (s.cwd === "~/menu" && f === "Dockerfile") return { state: s, out: MENU_DOCKERFILE.trim().split("\n").map(L.out) }; if (s.cwd === "~/menu" && f === "package.json") return { state: s, out: [L.out('{ "name": "menu", "version": "1.0.0", "main": "server.js" }')] }; return { state: s, out: [L.err(`cat: ${f ?? ""}: No such file or directory`)] }; }
  if (cmd === "pwd") return { state: s, out: [L.out(s.cwd === "~" ? "/home/maya" : "/home/maya/menu")] };
  if (cmd === "whoami") return { state: s, out: [L.out("maya")] };
  if (cmd === "y" || cmd === "n") return { state: s, out: [L.dim("nothing is waiting for an answer right now")] };
  return { state: s, out: [L.err(`bash: ${cmd}: command not found`), L.dim("try `help`")] };
}

export const azEngine: LabEngine<AzState> = {
  init: initAz,
  run: runAz,
  prompt: (s) => (s.pending ? "(y/n):" : `maya@Azure:${s.cwd}$`),
  scene: azScene,
  words: ["az", "login", "account", "show", "list", "set", "--subscription", "list-locations", "group", "create", "update", "delete", "--name", "--location", "--tags", "--resource-group", "vm", "--image", "Ubuntu2404", "--size", "Standard_B2s", "--admin-username", "--generate-ssh-keys", "stop", "deallocate", "start", "-d", "--query", "powerState", "-o", "table", "tsv", "acr", "--sku", "Basic", "build", "--registry", "repository", "aks", "--node-count", "--attach-acr", "get-credentials", "keyvault", "secret", "--vault-name", "--value", "role", "assignment", "--role", "--assignee", "--scope", "identity", "monitor", "log-analytics", "workspace", "query", "--analytics-query", "consumption", "budget", "--budget-name", "--amount", "--time-grain", "Monthly", "--start-date", "--end-date", "resource", "kubectl", "get", "nodes", "pods", "deployment", "describe", "help", "clear", "ls", "cd", "cat", "menu", "Dockerfile",
    "rg-rocketpizza", "westeurope", "vm-oven", "rocketpizzacr", "aks-kitchen", "kv-rocketpizza-42", "id-menu-app", "law-rocketpizza", ME, MI_PRINCIPAL, LAW_ID, "\"Rocket Pizza Dev\"", "\"Key Vault Secrets Officer\"", "\"Key Vault Secrets User\""],
};
