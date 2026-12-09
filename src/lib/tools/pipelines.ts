// GitHub Actions ⇄ Azure Pipelines converter for the common cases: triggers, variables, pools/runners,
// jobs and dependencies, scripts, and the well-known setup/checkout/artifact steps. Anything it can't
// map becomes a clearly named TODO step plus a note.

import { parseYaml, toYaml } from "./yaml";
import { str, type Finding, type Tool } from "./types";

type O = Record<string, unknown>;
const obj = (v: unknown): O => (v && typeof v === "object" && !Array.isArray(v) ? (v as O) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const strs = (v: unknown) => arr(v).map(String);

export const GHA_SAMPLE = `name: orders-ci
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  schedule:
    - cron: "0 3 * * 1"
env:
  IMAGE: rocketpizza/orders
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node: [20, 22]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node }}
      - run: npm ci
      - name: Unit tests
        run: npm test -- --ci
  build:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Build image
        run: docker build -t $IMAGE:\${{ github.sha }} .
      - name: Push
        run: echo "\${{ secrets.REGISTRY_TOKEN }}" | docker login -u ci --password-stdin
      - uses: actions/upload-artifact@v4
        with:
          name: manifests
          path: k8s/
`;

// ── expressions ──────────────────────────────────────────
const GH2ADO: [RegExp, string][] = [
  [/\$\{\{\s*github\.sha\s*\}\}/g, "$(Build.SourceVersion)"], [/\$\{\{\s*github\.ref_name\s*\}\}/g, "$(Build.SourceBranchName)"],
  [/\$\{\{\s*github\.ref\s*\}\}/g, "$(Build.SourceBranch)"], [/\$\{\{\s*github\.run_number\s*\}\}/g, "$(Build.BuildNumber)"],
  [/\$\{\{\s*github\.run_id\s*\}\}/g, "$(Build.BuildId)"], [/\$\{\{\s*github\.workspace\s*\}\}/g, "$(Build.SourcesDirectory)"],
  [/\$\{\{\s*github\.repository\s*\}\}/g, "$(Build.Repository.Name)"], [/\$\{\{\s*github\.actor\s*\}\}/g, "$(Build.RequestedFor)"],
  [/\$\{\{\s*runner\.temp\s*\}\}/g, "$(Agent.TempDirectory)"], [/\$\{\{\s*runner\.os\s*\}\}/g, "$(Agent.OS)"],
  [/\$\{\{\s*(?:secrets|vars|env|matrix)\.([\w-]+)\s*\}\}/g, "$($1)"],
];
const ADO2GH: [RegExp, string][] = [
  [/\$\(Build\.SourceVersion\)/g, "${{ github.sha }}"], [/\$\(Build\.SourceBranchName\)/g, "${{ github.ref_name }}"],
  [/\$\(Build\.SourceBranch\)/g, "${{ github.ref }}"], [/\$\(Build\.BuildNumber\)/g, "${{ github.run_number }}"],
  [/\$\(Build\.BuildId\)/g, "${{ github.run_id }}"], [/\$\((?:Build\.SourcesDirectory|System\.DefaultWorkingDirectory|Pipeline\.Workspace)\)/g, "${{ github.workspace }}"],
  [/\$\(Build\.ArtifactStagingDirectory\)/g, "${{ runner.temp }}/staging"], [/\$\(Agent\.TempDirectory\)/g, "${{ runner.temp }}"],
  [/\$\(Build\.Repository\.Name\)/g, "${{ github.repository }}"], [/\$\(Agent\.OS\)/g, "${{ runner.os }}"],
];
const SECRETY = /pass|secret|token|key|credential|pat\b/i;

function mapStr(s: string, rules: [RegExp, string][]) { return rules.reduce((a, [re, to]) => a.replace(re, to), s); }
function deep<T>(v: T, f: (s: string) => string): T {
  if (typeof v === "string") return f(v) as T;
  if (Array.isArray(v)) return v.map((x) => deep(x, f)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, f)])) as T;
  return v;
}

// ── GitHub Actions → Azure Pipelines ─────────────────────
function ghStep(st: O, notes: Finding[], job: string): O {
  const base: O = {};
  if (st.name) base.displayName = st.name;
  if (st.env) base.env = st.env;
  if (st["working-directory"]) base.workingDirectory = st["working-directory"];
  if (st["continue-on-error"]) base.continueOnError = st["continue-on-error"];
  if (st.if) { base.condition = `TODO ${String(st.if)}`; notes.push({ sev: "warn", at: `job ${job}`, title: "Step condition needs rewriting", why: `GitHub's if: ${String(st.if)} has no automatic equivalent. Azure uses functions like succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main').`, fix: "condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))" }); }
  if (st.run !== undefined) {
    const shell = String(st.shell ?? "bash");
    return { [/pwsh|powershell/.test(shell) ? "pwsh" : "bash"]: String(st.run), ...base };
  }
  const uses = String(st.uses ?? "");
  const w = obj(st.with);
  const [action] = uses.split("@");
  switch (action) {
    case "actions/checkout": return { checkout: "self", ...(w["fetch-depth"] !== undefined ? { fetchDepth: w["fetch-depth"] } : {}), ...(w.submodules ? { submodules: true } : {}), ...base };
    case "actions/setup-node": return { task: "NodeTool@0", inputs: { versionSpec: String(w["node-version"] ?? "22.x") }, ...base };
    case "actions/setup-python": return { task: "UsePythonVersion@0", inputs: { versionSpec: String(w["python-version"] ?? "3.12") }, ...base };
    case "actions/setup-dotnet": return { task: "UseDotNet@2", inputs: { version: String(w["dotnet-version"] ?? "8.x") }, ...base };
    case "actions/setup-java": return { task: "JavaToolInstaller@0", inputs: { versionSpec: String(w["java-version"] ?? "21"), jdkArchitectureOption: "x64", jdkSourceOption: "PreInstalled" }, ...base };
    case "actions/setup-go": return { task: "GoTool@0", inputs: { version: String(w["go-version"] ?? "1.23") }, ...base };
    case "hashicorp/setup-terraform": return { task: "TerraformInstaller@1", inputs: { terraformVersion: String(w.terraform_version ?? "latest") }, ...base };
    case "azure/setup-kubectl": return { task: "KubectlInstaller@0", ...base };
    case "actions/upload-artifact": return { publish: String(w.path ?? "."), artifact: String(w.name ?? "drop"), ...base };
    case "actions/download-artifact": return { download: "current", ...(w.name ? { artifact: String(w.name) } : {}), ...base };
    case "actions/cache":
      notes.push({ sev: "info", at: `job ${job}`, title: "Cache key format differs", why: "Azure's Cache@2 key is a list joined by |, e.g. npm | \"$(Agent.OS)\" | package-lock.json. Check the converted key." });
      return { task: "Cache@2", inputs: { key: String(w.key ?? ""), path: String(w.path ?? "") }, ...base };
    case "azure/login":
      notes.push({ sev: "warn", at: `job ${job}`, title: "Azure login becomes a service connection", why: "Azure Pipelines doesn't log in with a secret in the YAML. Create an Azure Resource Manager service connection (workload identity federation) and run Azure CLI steps with the AzureCLI@2 task.", fix: "- task: AzureCLI@2\n  inputs:\n    azureSubscription: my-service-connection\n    scriptType: bash\n    scriptLocation: inlineScript\n    inlineScript: az account show", lesson: "azure-pipelines-done-well" });
      return { task: "AzureCLI@2", inputs: { azureSubscription: "TODO-service-connection", scriptType: "bash", scriptLocation: "inlineScript", inlineScript: "az account show" }, ...base };
    case "docker/login-action": case "docker/build-push-action":
      notes.push({ sev: "warn", at: `job ${job}`, title: "Docker steps use a registry service connection", why: "Replace the login + build-push actions with one Docker@2 buildAndPush task pointing at a Docker registry service connection.", fix: "- task: Docker@2\n  inputs:\n    containerRegistry: my-acr-connection\n    repository: rocketpizza/orders\n    command: buildAndPush\n    tags: $(Build.BuildId)" });
      return action === "docker/login-action" ? { bash: "echo 'login handled by the Docker@2 service connection'", ...base } : { task: "Docker@2", inputs: { containerRegistry: "TODO-registry-connection", repository: String(w.tags ?? "app").split(":")[0], command: "buildAndPush", tags: "$(Build.BuildId)" }, ...base };
    default:
      notes.push({ sev: "warn", at: `job ${job}`, title: `No direct equivalent for ${uses}`, why: "Look for a Marketplace task that does the same, or replace it with the CLI commands the action runs." });
      return { bash: `echo "TODO: replace GitHub action ${uses}"`, displayName: String(st.name ?? `TODO ${uses}`), ...(st.env ? { env: st.env } : {}) };
  }
}

const POOL: Record<string, string> = { "ubuntu-latest": "ubuntu-latest", "ubuntu-24.04": "ubuntu-24.04", "ubuntu-22.04": "ubuntu-22.04", "windows-latest": "windows-latest", "windows-2022": "windows-2022", "macos-latest": "macOS-latest", "macos-14": "macOS-14" };

function ghToAdo(w: O, notes: Finding[]): O {
  const out: O = {};
  const on = w.on ?? w.true; // "on" can parse as true in YAML 1.1 tools
  const ev: O = typeof on === "string" ? { [on]: {} } : Array.isArray(on) ? Object.fromEntries(on.map((e) => [String(e), {}])) : obj(on);
  if ("push" in ev) { const p = obj(ev.push); out.trigger = p.branches || p.tags || p.paths ? { ...(p.branches ? { branches: { include: strs(p.branches) } } : {}), ...(p.tags ? { tags: { include: strs(p.tags) } } : {}), ...(p.paths ? { paths: { include: strs(p.paths) } } : {}) } : { branches: { include: ["*"] } }; }
  else out.trigger = "none";
  if ("pull_request" in ev) { const p = obj(ev.pull_request); out.pr = p.branches ? { branches: { include: strs(p.branches) } } : { branches: { include: ["*"] } }; notes.push({ sev: "info", title: "PR builds in Azure Repos come from branch policies", why: "The pr: trigger works for GitHub and Bitbucket repos. If the code lives in Azure Repos, add a Build Validation branch policy instead.", lesson: "azure-pipelines-done-well" }); }
  else out.pr = "none";
  if (ev.schedule) out.schedules = arr(ev.schedule).map((s) => ({ cron: String(obj(s).cron), displayName: "Scheduled run", branches: { include: ["main"] }, always: true }));
  if ("workflow_dispatch" in ev) notes.push({ sev: "ok", title: "Manual runs work out of the box", why: "Every Azure pipeline has a Run pipeline button. workflow_dispatch inputs become parameters:." });
  const env = obj(w.env);
  if (Object.keys(env).length) out.variables = Object.entries(env).map(([name, value]) => ({ name, value: String(value) }));

  const jobs = obj(w.jobs);
  const pools = new Set<string>();
  out.jobs = Object.entries(jobs).map(([id, j0]) => {
    const j = obj(j0);
    const runsOn = String(arr(j["runs-on"])[0] ?? "ubuntu-latest");
    pools.add(runsOn);
    const job: O = { job: id.replace(/-/g, "_") };
    if (j.name) job.displayName = j.name;
    if (j.needs) job.dependsOn = strs(j.needs).map((n) => n.replace(/-/g, "_"));
    job.pool = /self-hosted/.test(runsOn) ? { name: "Default" } : { vmImage: POOL[runsOn] ?? runsOn };
    if (/self-hosted/.test(runsOn)) notes.push({ sev: "info", at: `job ${id}`, title: "Self-hosted runner → agent pool", why: "Set pool name to your Azure agent pool (Default is a placeholder)." });
    if (j["timeout-minutes"]) job.timeoutInMinutes = j["timeout-minutes"];
    if (j.env) job.variables = j.env;
    if (j.environment) notes.push({ sev: "warn", at: `job ${id}`, title: "environment: becomes a deployment job", why: "In Azure, approvals and checks live on Environments used by a deployment: job with a strategy. Convert this job by hand.", fix: `- deployment: ${id}\n  environment: ${String(obj(j.environment).name ?? j.environment)}\n  strategy:\n    runOnce:\n      deploy:\n        steps: [...]`, lesson: "azure-pipeline-build-to-deploy" });
    if (j.if) notes.push({ sev: "warn", at: `job ${id}`, title: "Job condition needs rewriting", why: `if: ${String(j.if)} → condition: with Azure expression syntax.` });
    const matrix = obj(obj(j.strategy).matrix);
    const dims = Object.entries(matrix).filter(([k, v]) => Array.isArray(v) && k !== "include" && k !== "exclude");
    if (dims.length) {
      const combos = dims.reduce<O[]>((acc, [k, vals]) => acc.flatMap((c) => (vals as unknown[]).map((x) => ({ ...c, [k]: String(x) }))), [{}]);
      job.strategy = { matrix: Object.fromEntries(combos.map((c) => [Object.entries(c).map(([k, x]) => `${k}_${x}`).join("_").replace(/[^\w]/g, "_"), c])) };
    }
    job.steps = arr(j.steps).map((s) => ghStep(obj(s), notes, id));
    return job;
  });
  return out;
}

// ── Azure Pipelines → GitHub Actions ─────────────────────
const TASK2GH: Record<string, (i: O) => O> = {
  NodeTool: (i) => ({ uses: "actions/setup-node@v4", with: { "node-version": String(i.versionSpec ?? i.versionSource ?? "22") } }),
  UsePythonVersion: (i) => ({ uses: "actions/setup-python@v5", with: { "python-version": String(i.versionSpec ?? "3.12") } }),
  UseDotNet: (i) => ({ uses: "actions/setup-dotnet@v4", with: { "dotnet-version": String(i.version ?? "8.x") } }),
  JavaToolInstaller: (i) => ({ uses: "actions/setup-java@v4", with: { distribution: "temurin", "java-version": String(i.versionSpec ?? "21") } }),
  GoTool: (i) => ({ uses: "actions/setup-go@v5", with: { "go-version": String(i.version ?? "1.23") } }),
  TerraformInstaller: (i) => ({ uses: "hashicorp/setup-terraform@v3", with: { terraform_version: String(i.terraformVersion ?? "latest") } }),
  PublishPipelineArtifact: (i) => ({ uses: "actions/upload-artifact@v4", with: { name: String(i.artifact ?? i.artifactName ?? "drop"), path: String(i.targetPath ?? i.path ?? ".") } }),
  PublishBuildArtifacts: (i) => ({ uses: "actions/upload-artifact@v4", with: { name: String(i.ArtifactName ?? "drop"), path: String(i.PathtoPublish ?? ".") } }),
  DownloadPipelineArtifact: (i) => ({ uses: "actions/download-artifact@v4", with: i.artifact ? { name: String(i.artifact) } : {} }),
  Cache: (i) => ({ uses: "actions/cache@v4", with: { key: String(i.key ?? ""), path: String(i.path ?? "") } }),
  Bash: (i) => ({ run: String(i.script ?? i.filePath ?? ""), shell: "bash" }),
  PowerShell: (i) => ({ run: String(i.script ?? i.filePath ?? ""), shell: "pwsh" }),
  CmdLine: (i) => ({ run: String(i.script ?? "") }),
};

function adoStep(st: O, notes: Finding[], job: string): O {
  const base: O = {};
  if (st.displayName) base.name = st.displayName;
  if (st.env) base.env = st.env;
  if (st.workingDirectory) base["working-directory"] = st.workingDirectory;
  if (st.continueOnError) base["continue-on-error"] = true;
  if (st.condition) notes.push({ sev: "warn", at: `job ${job}`, title: "Step condition needs rewriting", why: `condition: ${String(st.condition)} → GitHub if:, e.g. if: github.ref == 'refs/heads/main'.` });
  if (st.checkout !== undefined) return st.checkout === "none" ? { name: "(checkout: none)", run: "echo skip" } : { uses: "actions/checkout@v4", ...(st.fetchDepth !== undefined ? { with: { "fetch-depth": st.fetchDepth } } : {}), ...base };
  if (st.script !== undefined) return { run: String(st.script), ...base };
  if (st.bash !== undefined) return { run: String(st.bash), shell: "bash", ...base };
  if (st.pwsh !== undefined || st.powershell !== undefined) return { run: String(st.pwsh ?? st.powershell), shell: "pwsh", ...base };
  if (st.publish !== undefined) return { uses: "actions/upload-artifact@v4", with: { name: String(st.artifact ?? "drop"), path: String(st.publish) }, ...base };
  if (st.download !== undefined) return { uses: "actions/download-artifact@v4", ...(st.artifact ? { with: { name: String(st.artifact) } } : {}), ...base };
  if (st.template) { notes.push({ sev: "warn", at: `job ${job}`, title: `Template ${String(st.template)} must be converted too`, why: "Step templates become composite actions (or reusable workflows for whole jobs) in GitHub." }); return { name: `TODO template ${String(st.template)}`, run: "echo TODO", ...base }; }
  const task = String(st.task ?? "");
  const [tname] = task.split("@");
  const inputs = obj(st.inputs);
  if (TASK2GH[tname]) return { ...TASK2GH[tname](inputs), ...base };
  if (tname === "AzureCLI") {
    notes.push({ sev: "warn", at: `job ${job}`, title: "Service connection → azure/login with OIDC", why: "Create a federated credential on the app registration for this GitHub repo, store the client, tenant and subscription ids as secrets, and log in with azure/login (no secret needed).", fix: "permissions:\n  id-token: write\n  contents: read\n...\n- uses: azure/login@v2\n  with:\n    client-id: ${{ secrets.AZURE_CLIENT_ID }}\n    tenant-id: ${{ secrets.AZURE_TENANT_ID }}\n    subscription-id: ${{ secrets.AZURE_SUBSCRIPTION_ID }}" });
    return { name: String(st.displayName ?? "Azure CLI"), run: String(inputs.inlineScript ?? inputs.scriptPath ?? "az account show"), shell: "bash" };
  }
  if (tname === "Docker") {
    notes.push({ sev: "warn", at: `job ${job}`, title: "Docker@2 → docker actions", why: "Log in with docker/login-action (or azure/login + az acr login), then build and push with docker/build-push-action.", fix: "- uses: docker/login-action@v3\n  with:\n    registry: myacr.azurecr.io\n    username: ${{ secrets.ACR_USER }}\n    password: ${{ secrets.ACR_PASSWORD }}\n- uses: docker/build-push-action@v6\n  with:\n    push: true\n    tags: myacr.azurecr.io/app:${{ github.sha }}" });
    return { uses: "docker/build-push-action@v6", with: { push: true, tags: `${String(inputs.repository ?? "app")}:\${{ github.sha }}` }, ...base };
  }
  notes.push({ sev: "warn", at: `job ${job}`, title: `No direct equivalent for task ${task}`, why: "Search the GitHub Marketplace for an action that does the same, or run the tool's CLI in a run: step." });
  return { name: String(st.displayName ?? `TODO ${task}`), run: `echo "TODO: replace Azure task ${task}"` };
}

function adoJobs(src: O, notes: Finding[]): [string, O][] {
  const out: [string, O][] = [];
  const stages = arr(src.stages).map(obj);
  const jobList = (owner: O, stageDeps: string[]) => arr(owner.jobs ?? (owner.steps ? [{ job: "build", steps: owner.steps, pool: owner.pool }] : [])).map(obj).forEach((j) => {
    const id = String(j.job ?? j.deployment ?? `job${out.length + 1}`);
    if (j.deployment) notes.push({ sev: "warn", at: `job ${id}`, title: "Deployment job → environment", why: `Create a GitHub environment "${String(j.environment ?? "production")}" with required reviewers to keep the approval gate.`, lesson: "azure-pipeline-build-to-deploy" });
    if (j.template) notes.push({ sev: "warn", at: `job ${id}`, title: `Job template ${String(j.template)}`, why: "Becomes a reusable workflow (jobs.<id>.uses) in GitHub." });
    const pool = obj(j.pool ?? owner.pool ?? src.pool);
    const vm = String(pool.vmImage ?? "");
    const job: O = { "runs-on": pool.name ? "self-hosted" : vm ? vm.replace(/^macOS/, "macos") : "ubuntu-latest" };
    if (j.displayName) job.name = j.displayName;
    const deps = [...strs(j.dependsOn), ...stageDeps];
    if (deps.length) job.needs = deps.length === 1 ? deps[0] : deps;
    if (j.environment) job.environment = typeof j.environment === "string" ? j.environment : obj(j.environment).name;
    if (j.timeoutInMinutes) job["timeout-minutes"] = j.timeoutInMinutes;
    const vars = j.variables;
    if (vars && !Array.isArray(vars)) job.env = vars;
    const matrix = obj(obj(j.strategy).matrix);
    if (Object.keys(matrix).length) job.strategy = { matrix: { include: Object.values(matrix) } };
    const steps = j.deployment ? arr(obj(obj(obj(j.strategy).runOnce).deploy).steps) : arr(j.steps);
    job.steps = steps.map((s) => adoStep(obj(s), notes, id));
    out.push([id.replace(/_/g, "-"), job]);
  });
  if (stages.length) {
    const lastJobs: Record<string, string[]> = {};
    for (const s of stages) {
      const before = out.length;
      const deps = strs(s.dependsOn ?? (stages.indexOf(s) ? [stages[stages.indexOf(s) - 1].stage] : [])).flatMap((d) => lastJobs[d] ?? []);
      jobList(s, deps);
      lastJobs[String(s.stage)] = out.slice(before).map(([k]) => k);
    }
    notes.push({ sev: "info", title: "Stages were flattened into jobs", why: "GitHub has no stages: each stage's jobs now need: the jobs of the stage before, which keeps the same order." });
  } else jobList(src, []);
  return out;
}

function adoToGh(src: O, notes: Finding[]): O {
  const out: O = { name: String(src.name ?? "ci") };
  const on: O = {};
  const trig = src.trigger;
  if (trig !== "none") {
    const t = obj(trig);
    const branches = Array.isArray(trig) ? strs(trig) : strs(obj(t.branches).include);
    on.push = branches.length ? { branches } : {};
    if (obj(t.paths).include) obj(on.push).paths = strs(obj(t.paths).include);
  }
  if (src.pr !== undefined && src.pr !== "none") on.pull_request = { branches: Array.isArray(src.pr) ? strs(src.pr) : strs(obj(obj(src.pr).branches).include).length ? strs(obj(obj(src.pr).branches).include) : ["main"] };
  if (src.schedules) on.schedule = arr(src.schedules).map((s) => ({ cron: String(obj(s).cron) }));
  on.workflow_dispatch = {};
  out.on = on;
  const vars = src.variables;
  const env: O = {};
  if (Array.isArray(vars)) for (const v of vars.map(obj)) {
    if (v.group) notes.push({ sev: "warn", title: `Variable group ${String(v.group)}`, why: "Recreate its values as repository or environment variables and secrets in GitHub (Settings → Secrets and variables)." });
    else if (v.name) env[String(v.name)] = v.value;
  } else Object.assign(env, obj(vars));
  if (Object.keys(env).length) out.env = env;
  out.jobs = Object.fromEntries(adoJobs(src, notes));
  return out;
}

export function convertPipeline(text: string, dir: string) {
  const src = obj(parseYaml(text));
  const kind = dir !== "auto" ? dir : src.jobs && !Array.isArray(src.jobs) && Object.values(obj(src.jobs)).some((j) => "runs-on" in obj(j)) ? "gh2ado" : "ado2gh";
  const notes: Finding[] = [];
  let out: O, secrets: string[] = [];
  if (kind === "gh2ado") {
    secrets = [...text.matchAll(/\$\{\{\s*secrets\.([\w-]+)\s*\}\}/g)].map((m) => m[1]);
    out = deep(ghToAdo(src, notes), (s) => mapStr(s, GH2ADO));
    if (secrets.length) notes.push({ sev: "warn", title: `Secrets to recreate: ${[...new Set(secrets)].join(", ")}`, why: "Add them as secret variables on the pipeline or in a variable group (ideally linked to Key Vault). Secret variables are not passed to scripts automatically: map them with env:.", fix: `- bash: ./deploy.sh\n  env:\n${[...new Set(secrets)].map((s) => `    ${s}: $(${s})`).join("\n")}`, lesson: "azure-pipelines-done-well" });
  } else {
    out = deep(adoToGh(src, notes), (s) => mapStr(s, ADO2GH).replace(/\$\(([\w.]+)\)/g, (_, n: string) => (SECRETY.test(n) ? `\${{ secrets.${n.replace(/\./g, "_")} }}` : `\${{ env.${n.replace(/\./g, "_")} }}`)));
    notes.push({ sev: "info", title: "Check secrets and variables", why: "$(NAME) references became ${{ env.NAME }}, or ${{ secrets.NAME }} when the name looks like a secret. Create the secrets in the repo settings." });
  }
  return { kind, yaml: toYaml(out), notes };
}

export const PIPELINE_CONVERTER: Tool = {
  id: "pipeline-converter", name: "GitHub Actions ⇄ Azure Pipelines", cat: "devops", keywords: "convert migrate workflow azure-pipelines.yml github actions ado yaml ci cd",
  blurb: "Paste a GitHub Actions workflow or an azure-pipelines.yml and get the other one, with a checklist of what to finish by hand.",
  fields: [
    { id: "in", kind: "text", label: "Workflow / pipeline YAML", init: GHA_SAMPLE, rows: 18, mono: true },
    { id: "dir", kind: "select", label: "Direction", init: "auto", options: [["auto", "Detect"], ["gh2ado", "GitHub Actions → Azure Pipelines"], ["ado2gh", "Azure Pipelines → GitHub Actions"]] },
  ],
  run(v) {
    try {
      const { kind, yaml, notes } = convertPipeline(str(v, "in"), str(v, "dir"));
      return {
        stats: [["Converted", kind === "gh2ado" ? "GitHub Actions → Azure Pipelines" : "Azure Pipelines → GitHub Actions"], ["Save as", kind === "gh2ado" ? "azure-pipelines.yml" : ".github/workflows/ci.yml"]],
        text: yaml, ext: "yml",
        findings: notes.length ? notes : [{ sev: "ok", title: "Everything mapped", why: "No steps needed manual work. Still run the pipeline once and compare the logs." }],
      };
    } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  },
};
