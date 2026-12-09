import { L, type Line } from "./types";
import { newRepo, type Files, type MiniGit } from "./minigit";

/** Friday Release: Azure Pipelines for Rocket Pizza's menu-api */
export type StepR = { name: string; ok: boolean | null };
export type StageStatus = "succeeded" | "failed" | "skipped" | "waiting" | "notStarted";
export type StageR = { name: string; status: StageStatus; steps: StepR[]; log: string[]; env?: string; attempt: number };
export type PRun = {
  id: number; sha: string; msg: string; reason: "CI" | "Manual"; branch: string;
  status: "completed" | "inProgress" | "notStarted"; result?: "succeeded" | "failed";
  error?: string[]; stages: StageR[]; agent: string;
};
export type Variable = { value: string; secret: boolean };
export type AdoState = {
  repo: MiniGit;
  runs: PRun[];
  vars: Record<string, Variable>;
  endpoints: string[];
  agentOnline: boolean;
  flaky: boolean;
  acr: string[];
  aks: { staging: string; production: string };
  wi: { state: string; links: string[] };
  approved: number[];
};

export const PIPE = "azure-pipelines.yml";
export const TPL = "templates/deploy.yml";
export const ORG = "dev.azure.com/rocketpizza";

export const BUILD_YML = [
  "# Azure Pipelines · menu-api",
  "# WHEN: every push to main",
  "trigger:",
  "  branches:",
  "    include: [main]",
  "",
  "# WHERE: a fresh Microsoft-hosted VM for each job",
  "pool:",
  "  vmImage: ubuntu-latest",
  "",
  "variables:",
  "  - name: imageName",
  "    value: menu-api",
  "  # - group: rocket-secrets      # Key Vault-backed variable group",
  "",
  "# WHAT: stages → jobs → steps",
  "stages:",
  "  - stage: Build",
  "    jobs:",
  "      - job: Build",
  "        steps:",
  "          - script: npm ci",
  "            displayName: Install packages",
  "          - script: npm test",
  "            displayName: Run tests",
  "          - script: ./scripts/db-check.sh",
  "            displayName: DB connection check",
  "            env:",
  "              DB_PASSWORD: $(DB_PASSWORD)",
  "          - task: Docker@2",
  "            displayName: Build and push image",
  "            inputs:",
  "              containerRegistry: acr-rocketpizza",
  "              repository: $(imageName)",
  "              command: buildAndPush",
  "              tags: $(Build.BuildId)",
];

export const DEPLOY_STAGES = [
  "",
  "  - stage: Deploy_Staging",
  "    dependsOn: Build",
  "    jobs:",
  "      - template: templates/deploy.yml",
  "        parameters:",
  "          enviroment: staging",
  "",
  "  - stage: Deploy_Prod",
  "    dependsOn: Deploy_Staging",
  "    jobs:",
  "      - template: templates/deploy.yml",
  "        parameters:",
  "          enviroment: production",
];

export const DEPLOY_TPL = [
  "# A reusable job. Each stage passes in its own env.",
  "parameters:",
  "  - name: env",
  "    type: string",
  "",
  "jobs:",
  "  - deployment: Deploy",
  "    environment: ${{ parameters.env }}     # approvals live on the environment",
  "    strategy:",
  "      runOnce:",
  "        deploy:",
  "          steps:",
  "            - task: AzureCLI@2",
  "              displayName: Deploy to AKS",
  "              inputs:",
  "                azureSubscription: sc-rocket-pizza-prod",
  "                scriptType: bash",
  "                inlineScript: |",
  "                  az aks get-credentials -g rg-rocketpizza -n aks-rocketpizza",
  "                  kubectl -n ${{ parameters.env }} set image deploy/menu-api menu-api=rocketpizza.azurecr.io/menu-api:$(Build.BuildId)",
  "            - script: ./scripts/smoke-test.sh",
  "              displayName: Smoke test",
  "              env:",
  "                PAYMENT_API_KEY: $(PAYMENT-API-KEY)",
].join("\n") + "\n";

export const BUGGY_PRICE = "// prices are stored in cents\nexport const PRICES = { margherita: 950, calzone: 1250 };\nexport const price = (item) => PRICES[item] / 10;\n";

export function initAdo(): AdoState {
  const files: Files = {
    [PIPE]: BUILD_YML.join("\n") + "\n",
    "README.md": "# menu-api 🍕\nPrices and menu for Rocket Pizza. Deployed by Azure Pipelines.\n",
    "src/price.js": "// prices are stored in cents\nexport const PRICES = { margherita: 950 };\nexport const price = (item) => PRICES[item] / 100;\n",
    "tests/price.test.js": "import { price } from '../src/price.js';\ntest('margherita costs 9.50', () => expect(price('margherita')).toBe(9.5));\ntest('calzone costs 12.50', () => expect(price('calzone')).toBe(12.5));\n",
    "scripts/db-check.sh": "#!/bin/sh\necho \"connecting to menu-db as rocket, password: $DB_PASSWORD\"\n",
    "scripts/smoke-test.sh": "#!/bin/sh\ncurl -fsS https://$ENV.rocketpizza.dev/health\ncurl -fsS -H \"X-Api-Key: $PAYMENT_API_KEY\" https://$ENV.rocketpizza.dev/pay/test\n",
    Dockerfile: "FROM node:22-alpine\nWORKDIR /app\nCOPY . .\nRUN npm ci --omit=dev\nUSER node\nCMD [\"node\", \"src/server.js\"]\n",
  };
  const repo = newRepo(files, "chore: build pipeline for menu-api", "maya");
  const s: AdoState = {
    repo, runs: [], vars: { DB_PASSWORD: { value: "Marinara!42", secret: false }, LOG_LEVEL: { value: "info", secret: false } },
    endpoints: ["acr-rocketpizza", "sc-rocketpizza-prod"], agentOnline: false, flaky: false,
    acr: ["398", "399"], aks: { staging: "399", production: "399" }, wi: { state: "Active", links: [] }, approved: [],
  };
  const c = repo.commits[repo.branches.main];
  s.runs.push({ id: 399, sha: c.id, msg: c.msg, reason: "CI", branch: "main", status: "completed", result: "succeeded", agent: "Hosted Agent", stages: [{ name: "Build", status: "succeeded", attempt: 1, steps: buildSteps().map((n) => ({ name: n, ok: true })), log: [] }] });
  // Leo's calzone change arrives with a bug, and CI caught it
  const files2 = { ...files, "src/price.js": BUGGY_PRICE };
  const bad = repo.commits[repo.branches.main];
  const c2 = { id: "c41f0e2", msg: "feat: calzone on the menu", files: files2, author: "leo", parent: bad.id, n: ++repo.n };
  repo.commits[c2.id] = c2;
  repo.branches.main = repo.remote.main = c2.id;
  repo.work = { ...files2 };
  trigger(s, c2.id, "CI");
  return s;
}

const buildSteps = () => ["Checkout menu-api", "Install packages", "Run tests", "DB connection check", "Build and push image"];
const deploySteps = (env: string) => [`Deploy to AKS (${env})`, "Smoke test"];

export const treeAt = (s: AdoState, sha: string) => s.repo.commits[sha]?.files ?? {};
export const selfHosted = (y: string) => /name:\s*rocket-selfhosted/.test(y);
export const lineOf = (y: string, re: RegExp) => y.split("\n").findIndex((l) => re.test(l)) + 1;

/** Queue-time checks Azure does before any agent starts: template parameters and service connections. */
function validate(s: AdoState, t: Files): string[] | undefined {
  const y = t[PIPE] ?? "";
  if (/enviroment:/.test(y)) return [`/azure-pipelines.yml (Line: ${lineOf(y, /enviroment:/)}, Col: 11): Unexpected parameter 'enviroment'`, "The template templates/deploy.yml expects a parameter named 'env'."];
  if (/templates\/deploy\.yml/.test(y)) {
    const sc = /azureSubscription:\s*(\S+)/.exec(t[TPL] ?? "")?.[1] ?? "";
    if (!s.endpoints.includes(sc)) return [`Job Deploy: Step AzureCLI input connectedServiceNameARM references service connection ${sc} which could not be found.`, "The service connection does not exist, has been disabled or has not been authorized for use."];
  }
  return undefined;
}

export function trigger(s: AdoState, sha: string, reason: PRun["reason"], branch = "main"): PRun {
  const t = treeAt(s, sha);
  const y = t[PIPE] ?? "";
  const run: PRun = { id: 402 + s.runs.filter((r) => r.id >= 402).length, sha, msg: s.repo.commits[sha]?.msg ?? "", reason, branch, status: "notStarted", stages: [], agent: selfHosted(y) ? "rocket-selfhosted" : "Hosted Agent" };
  s.runs.push(run);
  const err = validate(s, t);
  if (err) { Object.assign(run, { status: "completed", result: "failed", error: err }); return run; }
  run.stages.push({ name: "Build", status: "notStarted", steps: [], log: [], attempt: 1 });
  if (/templates\/deploy\.yml/.test(y)) {
    run.stages.push({ name: "Deploy_Staging", env: "staging", status: "notStarted", steps: [], log: [], attempt: 1 });
    run.stages.push({ name: "Deploy_Prod", env: "production", status: "notStarted", steps: [], log: [], attempt: 1 });
  }
  advance(s, run);
  return run;
}

function exec(s: AdoState, run: PRun, st: StageR) {
  const t = treeAt(s, run.sha);
  if (st.name === "Build") {
    const testsOk = /\/ 100;/.test(t["src/price.js"] ?? "") && /calzone/.test(t["src/price.js"] ?? "");
    const pw = s.vars.DB_PASSWORD;
    st.steps = buildSteps().map((n, i) => ({ name: n, ok: i < 2 ? true : i === 2 ? testsOk : testsOk ? true : null }));
    st.log = testsOk
      ? ["> jest", "PASS tests/price.test.js", "Tests: 2 passed", `connecting to menu-db as rocket, password: ${pw.secret ? "***" : pw.value}`, `pushed rocketpizza.azurecr.io/menu-api:${run.id}`]
      : ["> jest", "FAIL tests/price.test.js", "  ● calzone costs 12.50", "    expect(received).toBe(expected)", "    Expected: 12.5", "    Received: 125", "Tests: 1 failed, 1 passed", "##[error]Bash exited with code '1'."];
    st.status = testsOk ? "succeeded" : "failed";
    if (testsOk && !s.acr.includes(String(run.id))) s.acr.push(String(run.id));
    return;
  }
  const env = st.env!;
  const keyOk = /^\s*- group: rocket-secrets/m.test(t[PIPE] ?? "");
  const flaky = env === "staging" && s.flaky;
  const ok = keyOk && !flaky;
  st.steps = deploySteps(env).map((n, i) => ({ name: n, ok: i === 0 ? true : ok }));
  st.log = [
    `kubectl -n ${env} set image deploy/menu-api menu-api=rocketpizza.azurecr.io/menu-api:${run.id}`,
    "deployment.apps/menu-api image updated",
    ...(!keyOk ? ["POST /pay/test → 401 Unauthorized", "PAYMENT_API_KEY is empty: this job can't see the secret", "##[error]Smoke test failed (exit code 22)"]
      : flaky ? ["GET /health → connection refused (attempt 3/3)", "new pods are still starting: readiness probe not passing yet", "##[error]Smoke test timed out after 30s"]
      : ["GET /health → 200 OK", "POST /pay/test → 200 OK (key: ***)", `✓ menu-api:${run.id} is live in ${env}`]),
  ];
  if (flaky) s.flaky = false; // the pods are up by the time anyone retries
  st.status = ok ? "succeeded" : "failed";
  if (ok) s.aks[env as "staging" | "production"] = String(run.id);
}

/** Move a run forward until it finishes, fails, waits for an approval, or has no agent. */
export function advance(s: AdoState, run: PRun) {
  if (run.status === "completed") return;
  if (run.agent === "rocket-selfhosted" && !s.agentOnline) { run.status = "notStarted"; return; }
  run.status = "inProgress";
  for (const st of run.stages) {
    if (st.status === "succeeded" || st.status === "skipped") continue;
    if (st.env === "production" && !s.approved.includes(run.id)) { st.status = "waiting"; return; }
    exec(s, run, st);
    if (st.status === "failed") {
      run.stages.filter((x) => x.status === "notStarted").forEach((x) => (x.status = "skipped"));
      Object.assign(run, { status: "completed", result: "failed" });
      return;
    }
  }
  Object.assign(run, { status: "completed", result: "succeeded" });
}

export const mark = (st: StageStatus | boolean | null) =>
  st === true || st === "succeeded" ? "✓" : st === false || st === "failed" ? "✗" : st === "waiting" ? "⏸" : st === "skipped" ? "↷" : "○";

export function showRun(r: PRun): Line[] {
  const out: Line[] = [
    L.info(`menu-api · run ${r.id} · ${r.reason === "CI" ? "CI (push)" : "Manual"} on ${r.branch} · commit ${r.sha} "${r.msg}"`),
    L.dim(`agent pool: ${r.agent === "Hosted Agent" ? "Azure Pipelines (Microsoft-hosted, ubuntu-latest)" : "rocket-selfhosted"}`),
  ];
  if (r.error) return [...out, L.red("✗ This run never started. Azure rejected the YAML at queue time:"), ...r.error.map((e) => L.red("  " + e))];
  if (r.status === "notStarted") return [...out, L.warn("○ Queued · No agent found in pool rocket-selfhosted which satisfies the specified demands."), L.dim("  the run waits until an agent in that pool comes online: az pipelines agent list --pool-id 12")];
  for (const st of r.stages) {
    const tone = st.status === "succeeded" ? L.ok : st.status === "failed" ? L.red : st.status === "waiting" ? L.warn : L.dim;
    out.push(tone(`${mark(st.status)} ${st.name}${st.attempt > 1 ? ` (attempt ${st.attempt})` : ""}${st.status === "waiting" ? "  · waiting for approval on environment 'production' (approver: Leo)" : st.status === "skipped" ? "  · skipped" : ""}`));
    st.steps.forEach((x) => out.push((x.ok === false ? L.red : x.ok ? L.out : L.dim)(`    ${mark(x.ok)} ${x.name}`)));
  }
  const failed = r.stages.find((x) => x.status === "failed");
  if (failed) out.push(L.out(""), L.out(`── log of the failed step (${failed.name}) ──`), ...failed.log.map((l) => (/error|FAIL|✗|401|refused|Received/.test(l) ? L.red(l) : L.dim(l))));
  else {
    const b = r.stages.find((x) => x.name === "Build");
    const hl = b?.log.filter((l) => /password|pushed/.test(l)) ?? [];
    if (hl.length) out.push(L.out(""), L.out("── Build log highlights ──"), ...hl.map((l) => (/password: (?!\*\*\*)/.test(l) ? L.red(l + "   ⚠ secret in plain text!") : L.dim(l))));
    if (r.stages.at(-1)?.status === "succeeded") out.push(L.ok(`✓ run ${r.id} succeeded`));
  }
  return out;
}

export const latest = (s: AdoState) => s.runs[s.runs.length - 1];
