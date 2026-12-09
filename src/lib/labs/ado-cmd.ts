import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import type { Fx } from "./scene";
import { files, git } from "./minigit";
import { ORG, advance, initAdo, latest, showRun, trigger, type AdoState, type PRun } from "./ado";
import { adoScene } from "./ado-scene";

const flag = (args: string[], ...names: string[]) => { const i = args.findIndex((a) => names.includes(a)); return i >= 0 ? args[i + 1] : undefined; };
const pad = (s: string | number, n: number) => String(s).slice(0, n - 1).padEnd(n);
const runTone = (r: PRun) => (r.result === "succeeded" ? L.ok : r.result === "failed" ? L.red : L.warn);
const runStatus = (r: PRun) => (r.status === "completed" ? r.result! : r.stages.some((x) => x.status === "waiting") ? "waiting" : r.status);

function az(s: AdoState, args: string[]): { out: Line[]; fx?: Fx[] } {
  const [area, a1, a2, a3] = args;
  const id = Number(flag(args, "--id", "--run-id")) || undefined;
  // ── Boards ──────────────────────────────────────────
  if (area === "boards") {
    if (a1 !== "work-item") return { out: [L.info("az boards work-item show --id 4711 · az boards work-item update --id 4711 --state Resolved")] };
    if (id !== 4711) return { out: [L.err(`TF401232: Work item ${id ?? "?"} does not exist, or you do not have permissions to read it.`)] };
    if (a2 === "update") {
      const st = flag(args, "--state");
      if (!st) return { out: [L.err("usage: az boards work-item update --id 4711 --state Resolved")] };
      if (!s.wi.links.length) return { out: [L.err("✗ Not so fast: no commit is linked to #4711 yet. Put AB#4711 in a commit message and push it.")] };
      s.wi.state = st[0].toUpperCase() + st.slice(1).toLowerCase();
      return { out: [L.ok(`✓ User Story 4711 → ${s.wi.state}`)], fx: [{ kind: "burst", at: "wi", color: "#4ade80" }] };
    }
    const builds = s.runs.filter((r) => s.wi.links.includes(r.sha));
    return { out: [
      L.info("User Story 4711 · Add calzone to the menu"), L.out(`State:      ${s.wi.state}`), L.out("Assigned:   Leo"), L.out("Sprint:     Sprint 42"),
      L.out("Acceptance: calzone shows at €12.50 on the menu API"),
      L.out("Development:"), ...(s.wi.links.length ? [...s.wi.links.map((c) => L.ok(`  ⎇ commit ${c} ${s.repo.commits[c]?.msg}`)), ...builds.map((r) => runTone(r)(`  ⚙ build ${r.id} · ${runStatus(r)}`))] : [L.dim("  (nothing linked: commits link when their message says AB#4711)")]),
    ] };
  }
  // ── Pipelines ───────────────────────────────────────
  if (area === "pipelines") {
    if (a1 === "list") return { out: [L.dim("ID    Name       Folder   Default branch"), L.out("17    menu-api   \\        main")] };
    if (a1 === "run") {
      if ((flag(args, "--name") ?? "menu-api") !== "menu-api") return { out: [L.err(`There were no build definitions matching name "${flag(args, "--name")}"`)] };
      const b = flag(args, "--branch") ?? "main";
      const sha = s.repo.remote[b.replace(/^refs\/heads\//, "")];
      if (!sha) return { out: [L.err(`Branch ${b} is not on the server. Push it first.`)] };
      const r = trigger(s, sha, "Manual", b);
      return { out: [L.ok(`✓ Queued run ${r.id} of menu-api on ${b} (commit ${sha})`), L.dim(`see it: az pipelines runs show --id ${r.id}`)], fx: [{ kind: "travel", from: `c:${sha}`, to: "st:Build", color: "#22d3ee" }] };
    }
    if (a1 === "runs") {
      if (a2 === "list" || !a2) return { out: [L.dim("ID    Status      Result     Reason   Branch  Commit message"), ...[...s.runs].reverse().slice(0, 8).map((r) => runTone(r)(`${pad(r.id, 6)}${pad(r.status, 12)}${pad(r.result ?? "-", 11)}${pad(r.reason, 9)}${pad(r.branch, 8)}${r.msg.slice(0, 40)}`))] };
      if (a2 === "show") { const r = id ? s.runs.find((x) => x.id === id) : latest(s); return r ? { out: showRun(r) } : { out: [L.err(`run ${id} not found`)] }; }
    }
    if (a1 === "variable") {
      if (a2 === "list") return { out: [L.dim("Name          Allow Override   Is Secret   Value"), ...Object.entries(s.vars).map(([k, v]) => (v.secret ? L.ok : k === "DB_PASSWORD" ? L.red : L.out)(`${pad(k, 14)}False            ${pad(v.secret ? "True" : "False", 12)}${v.secret ? "********" : v.value}`))] };
      const name = flag(args, "--name");
      if ((a2 === "update" || a2 === "create") && name) {
        if (a2 === "update" && !s.vars[name]) return { out: [L.err(`Variable '${name}' does not exist. Use: az pipelines variable create`)] };
        const v = s.vars[name] ?? { value: "", secret: false };
        const val = flag(args, "--value"), sec = flag(args, "--secret");
        if (val !== undefined) v.value = val;
        if (sec !== undefined) v.secret = sec === "true";
        s.vars[name] = v;
        return { out: [L.ok(`✓ ${a2 === "create" ? "Created" : "Updated"} variable ${name}${v.secret ? " (secret: stored encrypted, shown as *** in every log)" : ""}`)], fx: v.secret ? [{ kind: "burst", at: "kv", color: "#fcd34d" }] : [] };
      }
      return { out: [L.info("az pipelines variable list --pipeline-name menu-api"), L.info("az pipelines variable update --name NAME --secret true --pipeline-name menu-api")] };
    }
    if (a1 === "variable-group") {
      if (a2 === "variable") return { out: Number(flag(args, "--group-id")) === 3 ? [L.dim("Name               Is Secret   Value"), L.out("PAYMENT-API-KEY    True        (read from Key Vault at run time)"), L.out("ACR-PULL-TOKEN     True        (read from Key Vault at run time)")] : [L.dim("Name     Is Secret   Value"), L.out("REGION   False       westeurope")] };
      return { out: [L.dim("ID   Name             Type                      Variables"), L.out("3    rocket-secrets   AzureKeyVault (kv-rocketpizza)   2"), L.out("4    rocket-settings  Vsts                      1"), L.dim("a pipeline only sees a group it asks for:  variables: - group: rocket-secrets")] };
    }
    if (a1 === "pool") return { out: [L.dim("ID   Name                Hosted"), L.out("9    Azure Pipelines     True"), L.out("12   rocket-selfhosted   False")] };
    if (a1 === "agent") {
      if (Number(flag(args, "--pool-id")) !== 12) return { out: [L.dim("Microsoft-hosted pools have no fixed agents: a fresh VM is created for every job.")] };
      return { out: [L.dim("ID   Name          Status    Enabled   Version"), (s.agentOnline ? L.ok : L.red)(`1    rp-agent-01   ${s.agentOnline ? "online " : "offline"}   True      4.248.0`), ...(s.agentOnline ? [] : [L.dim("the VM rebooted for patching and the agent service didn't start again")])] };
    }
    return { out: [L.info("az pipelines list · run --name menu-api · runs list · runs show --id N · variable list|update · variable-group list · pool list · agent list --pool-id 12")] };
  }
  if (area === "devops" && a1 === "service-endpoint") return { out: [L.dim("Name                  Type                 Auth scheme                 Is Ready"), L.out("acr-rocketpizza       dockerregistry       ServicePrincipal            True"), L.out("sc-rocketpizza-prod   azurerm              WorkloadIdentityFederation  True")] };
  if (area === "acr" && a1 === "repository" && a2 === "show-tags") return { out: [L.dim("Result"), L.dim("--------"), ...s.acr.map((t) => L.out(t))] };
  if (area === "login") return { out: [L.dim("already signed in as you@rocketpizza.dev")] };
  void a3;
  return { out: [L.info("az boards … · az pipelines … · az devops service-endpoint list · az acr repository show-tags --name rocketpizza --repository menu-api")] };
}

function kubectl(s: AdoState, args: string[]): Line[] {
  const ns = flag(args, "-n", "--namespace") ?? "default";
  if (args[0] !== "get") return [L.info("kubectl get pods -n staging · kubectl get deploy -n production -o wide")];
  if (ns !== "staging" && ns !== "production") return [L.dim(`No resources found in ${ns} namespace. (try -n staging or -n production)`)];
  const tag = s.aks[ns];
  if (/^deploy/.test(args[1] ?? "")) return [L.dim("NAME       READY   UP-TO-DATE   IMAGE"), L.out(`menu-api   2/2     2            rocketpizza.azurecr.io/menu-api:${tag}`)];
  return [L.dim("NAME                        READY   STATUS    AGE"), ...[0, 1].map((i) => L.out(`menu-api-${tag}-${["x7k2p", "m9q4d"][i]}   1/1     Running   ${tag === "399" ? "3d" : "1m"}`))];
}

export function runAdo(prev: AdoState, line: string): RunResult<AdoState> {
  const s: AdoState = structuredClone(prev);
  const toks = tokenize(line.trim());
  const [cmd, ...args] = toks;
  if (!cmd) return { state: prev, out: [] };
  if (cmd === "clear") return { state: prev, out: [], clear: true };
  if (cmd === "help") return { state: prev, out: [
    L.info("files   ls [DIR] · cat FILE · sed -i 's/old/new/' FILE"),
    L.info("git     status · diff · add FILE · commit -m \"msg\" (or -am) · push · log --oneline"),
    L.info("boards  az boards work-item show --id 4711 · az boards work-item update --id 4711 --state Resolved"),
    L.info("runs    az pipelines run --name menu-api · az pipelines runs list · az pipelines runs show [--id N]"),
    L.info("config  az pipelines variable list|update · variable-group list · az devops service-endpoint list · az pipelines agent list --pool-id 12"),
    L.info("check   az acr repository show-tags --name rocketpizza --repository menu-api · kubectl get pods -n staging|production"),
    L.dim("portal buttons (lab shortcuts): approve [RUN_ID] · retry [RUN_ID] STAGE · ssh rp-agent-01 'sudo ./svc.sh start'"),
  ] };
  if (cmd === "az") return { state: s, ...az(s, args) };
  if (cmd === "kubectl") return { state: prev, out: kubectl(s, args) };
  if (cmd === "approve") {
    const r = s.runs.find((x) => x.id === Number(args[0])) ?? [...s.runs].reverse().find((x) => x.stages.some((y) => y.status === "waiting"));
    if (!r || !r.stages.some((y) => y.status === "waiting")) return { state: prev, out: [L.err("nothing is waiting for approval")] };
    s.approved.push(r.id);
    advance(s, r);
    return { state: s, out: [L.dim("(portal: run → Review → Approve)"), L.ok(`✓ Leo approved run ${r.id} for 'production': "staging looks good, ship it 🍕"`), ...showRun(r).slice(-3)], fx: [{ kind: "travel", from: "gate", to: "env:production", color: "#4ade80" }] };
  }
  if (cmd === "retry") {
    const byId = /^\d+$/.test(args[0] ?? "");
    const r = byId ? s.runs.find((x) => x.id === Number(args[0])) : [...s.runs].reverse().find((x) => x.stages.some((y) => y.status === "failed"));
    const want = ((byId ? args[1] : args[0]) ?? "").toLowerCase();
    const st = r?.stages.find((x) => x.name.toLowerCase() === want || x.env === want);
    if (!r || !st) return { state: prev, out: [L.err("usage: retry [RUN_ID] STAGE   e.g. retry Deploy_Staging")] };
    if (st.status !== "failed") return { state: prev, out: [L.err(`stage ${st.name} did not fail (it is ${st.status}); only failed stages can be retried`)] };
    r.stages.forEach((x, i) => { if (i >= r.stages.indexOf(st)) { x.status = "notStarted"; x.steps = []; } });
    st.attempt += 1;
    r.status = "inProgress"; delete r.result;
    advance(s, r);
    return { state: s, out: [L.dim("(portal: run → failed stage → Retry stage)"), L.ok(`↻ retried ${st.name} on run ${r.id}: same commit, same YAML, attempt ${st.attempt}`), L.dim(`az pipelines runs show --id ${r.id}`)], fx: [{ kind: "burst", at: `st:${st.name}`, color: "#22d3ee" }] };
  }
  if (cmd === "ssh") {
    if (args[0] !== "rp-agent-01") return { state: prev, out: [L.err(`ssh: Could not resolve hostname ${args[0] ?? ""}`)] };
    if (!/svc\.sh\s+(start|status)/.test(line)) return { state: prev, out: [L.dim("rp-agent-01 · try: ssh rp-agent-01 'sudo ./svc.sh status' or 'sudo ./svc.sh start'")] };
    if (/status/.test(line)) return { state: prev, out: [s.agentOnline ? L.ok("● vsts.agent.rocketpizza.rp-agent-01.service: active (running)") : L.red("○ vsts.agent.rocketpizza.rp-agent-01.service: inactive (dead)")] };
    s.agentOnline = true;
    const waiting = s.runs.filter((r) => r.status === "notStarted");
    waiting.forEach((r) => advance(s, r));
    return { state: s, out: [L.ok("● agent service started · rp-agent-01 is online"), L.dim("enable it on boot next time: sudo ./svc.sh install && sudo systemctl enable …"), ...waiting.map((r) => L.dim(`⚙ queued run ${r.id} picked up by rp-agent-01 → az pipelines runs show --id ${r.id}`))], fx: [{ kind: "burst", at: "agent", color: "#4ade80" }] };
  }
  if (cmd === "cd") return { state: prev, out: [L.dim("already in ~/menu-api")] };
  if (cmd === "git") {
    const res = git(s.repo, args, "you", ORG);
    const out = [...res.out];
    const fx: Fx[] = [];
    if (res.pushed === "main") {
      const sha = s.repo.remote.main;
      const c = s.repo.commits[sha];
      if (/AB#4711/i.test(c.msg) && !s.wi.links.includes(sha)) { s.wi.links.push(sha); out.push(L.ok("🔗 linked to User Story 4711 (AB#4711 in the message)")); fx.push({ kind: "travel", from: `c:${sha}`, to: "wi", color: "#a78bfa" }); }
      const r = trigger(s, sha, "CI");
      out.push(L.dim(`⚙ trigger: main → run ${r.id} started · az pipelines runs show --id ${r.id}`));
      fx.push({ kind: "travel", from: `c:${sha}`, to: "st:Build", color: "#22d3ee" });
    }
    return { state: s, out, fx };
  }
  const f = files(s.repo, toks, "menu-api");
  return f ? { state: s, out: f } : { state: prev, out: [L.err(`${cmd}: command not found · type help`)] };
}

export const adoEngine: LabEngine<AdoState> = {
  init: initAdo,
  run: (prev, line) => {
    const res = runAdo(prev, line);
    const fx = [...(res.fx ?? [])];
    const r = latest(res.state), p = prev.runs.find((x) => x.id === r?.id);
    r?.stages.forEach((st, i) => { if (st.status !== p?.stages[i]?.status && (st.status === "succeeded" || st.status === "failed")) fx.push({ kind: "burst", at: `st:${st.name}`, color: st.status === "succeeded" ? "#4ade80" : "#fb7185" }); });
    return { ...res, fx };
  },
  prompt: (s) => `you@laptop:~/menu-api (${s.repo.head})$`,
  scene: adoScene,
  words: ["ls", "cat", "sed", "-i", "azure-pipelines.yml", "templates/deploy.yml", "src/price.js", "tests/price.test.js", "scripts/db-check.sh", "git", "status", "diff", "add", "commit", "-m", "-am", "push", "log", "--oneline",
    "az", "boards", "work-item", "show", "update", "--id", "4711", "--state", "Resolved", "pipelines", "run", "runs", "list", "--name", "menu-api", "variable", "variable-group", "--pipeline-name", "DB_PASSWORD", "--secret", "true",
    "devops", "service-endpoint", "pool", "agent", "--pool-id", "12", "acr", "repository", "show-tags", "rocketpizza", "--repository", "kubectl", "get", "pods", "deploy", "-n", "staging", "production", "approve", "retry", "Deploy_Staging", "ssh", "rp-agent-01", "help", "clear"],
};
