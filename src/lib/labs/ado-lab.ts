import { L, type Lab, type LastCmd } from "./types";
import { teammateCommit } from "./minigit";
import { adoEngine } from "./ado-cmd";
import { DEPLOY_STAGES, DEPLOY_TPL, PIPE, TPL, latest, trigger, type AdoState } from "./ado";

const ran = (l: LastCmd, re: RegExp) => re.test(l.raw.trim());
const said = (l: LastCmd, re: RegExp) => l.out.some((x) => re.test(x.s));
const onMain = (s: AdoState) => { const r = latest(s); return r && r.sha === s.repo.remote.main ? r : undefined; };
const stage = (s: AdoState, name: string) => onMain(s)?.stages.find((x) => x.name === name);

export const pipelinesLab: Lab<AdoState> = {
  id: "azure-pipelines",
  title: "Azure Pipelines",
  kicker: "Lab 12",
  story: { title: "Friday Release: menu-api goes live", tagline: "The calzone launches tonight. CI is red, a password leaks in the logs and nobody has deployed to AKS through the pipeline yet. You have until 18:00." },
  blurb: "Read pipeline YAML, fix a failing test from its log, link work to Boards with AB#, hide a leaked password, debug template parameters and service connections, deploy through staging to production behind an approval, revive a self-hosted agent and retry a flaky stage.",
  color: "#0078d4",
  icon: "azure-devops",
  article: "azure-pipeline-build-to-deploy",
  acts: ["Meet the pipeline", "Red to green", "Secrets", "Ship to AKS", "The gate", "Friday 17:00"],
  narrator: { name: "Maya", role: "Release captain", channel: "#rocket-pizza-release", initial: "M" },
  welcome: [
    L.dim(`you@laptop · ~/menu-api · remote: dev.azure.com/rocketpizza/menu-api`),
    L.red("✗ menu-api CI: the last run on main failed · calzone launch at 18:00 today"),
    L.dim("type `help` for commands · Tab completes"),
  ],
  legend: [["#4ade80", "stage / step passed"], ["#fb7185", "failed"], ["#fcd34d", "waiting · approval · vault"], ["#a78bfa", "commit on the server"], ["#f59e0b", "commit only on your laptop"]],
  finale: "Tests catch the bug, the story links to its commit, secrets are masked or come from Key Vault, templates are reused for every environment, prod needs a human yes, and when an agent died or a stage flaked you knew exactly which button to press. The calzone shipped at 17:52. 🍕",
  engine: adoEngine,
  missions: [
    // ACT 1 · Meet the pipeline
    {
      id: "yaml", act: 0, title: "Read the recipe", xp: 10,
      say: "Hi! I'm Maya, release captain. Everything the pipeline does is written in one file. Open it and find WHEN it runs, WHERE it runs and WHAT it does.",
      brief: "Print azure-pipelines.yml.",
      hints: ["cat azure-pipelines.yml"],
      learn: "`trigger:` = WHEN (pushes to main). `pool:` = WHERE (a Microsoft-hosted ubuntu VM). `stages → jobs → steps` = WHAT. A `script:` runs a shell command; a `task:` (like Docker@2) is a ready-made building block.",
      check: (_, l) => l.ok && ran(l, /^cat\s+(\.\/)?azure-pipelines\.yml/),
    },
    {
      id: "board", act: 0, title: "Why are we doing this?", xp: 10,
      say: "Every change starts as a work item on Boards. Look up story 4711, the calzone.",
      brief: "Show work item 4711.",
      hints: ["az boards work-item show --id 4711"],
      learn: "Boards holds the plan: epics → features → user stories → tasks. A story has an owner, a sprint and acceptance criteria. Later, commits and builds link to it so anyone can see what shipped and why.",
      check: (_, l) => l.ok && ran(l, /^az\s+boards\s+work-item\s+show/) && said(l, /4711/),
    },
    {
      id: "runs", act: 0, title: "The red light", xp: 10,
      say: "Leo pushed the calzone this morning. Did the pipeline like it?",
      brief: "List recent pipeline runs.",
      hints: ["az pipelines runs list"],
      learn: "Each push to main started a run (CI). A run records the commit, the reason (CI or Manual) and the result. Red on main means: nothing new can ship until it's fixed.",
      check: (_, l) => l.ok && ran(l, /^az\s+pipelines\s+runs\s+list/),
    },
    // ACT 2 · Red to green
    {
      id: "log", act: 1, title: "Read the failure", xp: 15,
      say: "Don't guess. Open the newest run and read the log of the step that failed.",
      brief: "Show the newest run and its failed step's log.",
      hints: ["az pipelines runs show"],
      learn: "Read a failed log from the bottom up: the last `##[error]` line says what stopped the job, and the lines above say why. Here: the test expected 12.5 and got 125, so the price is divided by 10, not 100.",
      check: (_, l) => ran(l, /^az\s+pipelines\s+runs\s+show/) && said(l, /Received: 125/),
    },
    {
      id: "fix", act: 1, title: "Fix the bug", xp: 15,
      say: "Prices are stored in cents, so 1250 cents is €12.50. Leo divided by 10. Fix src/price.js.",
      brief: "Change `/ 10;` to `/ 100;` in src/price.js.",
      hints: ["cat src/price.js", "sed -i 's|/ 10;|/ 100;|' src/price.js", "git diff"],
      learn: "`sed -i 's|old|new|' FILE` edits a file in place. Any character can separate the parts; `|` is handy when the text has `/` in it. Always check your edit with `git diff` before committing.",
      check: (s) => /\/ 100;/.test(s.repo.work["src/price.js"] ?? "") && /calzone/.test(s.repo.work["src/price.js"] ?? ""),
    },
    {
      id: "green", act: 1, title: "Green and linked", xp: 30, boss: true,
      say: "Boss ⚔ Commit the fix with AB#4711 in the message so it links to the story, push it, and watch CI go green.",
      brief: "Commit with AB#4711 in the message, push, and get a green run on main.",
      hints: ['git commit -am "fix: calzone price in euros AB#4711"', "git push", "az pipelines runs show"],
      learn: "The push IS the trigger: `trigger: main` starts a run on that exact commit. `AB#4711` in a commit message links it to the Boards item, so the story shows the commit and the build that tested it.",
      check: (s) => { const r = onMain(s); return !!r && r.result === "succeeded" && s.wi.links.length > 0; },
    },
    {
      id: "resolve", act: 1, title: "Close the loop", xp: 15,
      say: "Look at the story now: it shows your commit and the green build. Mark it Resolved.",
      brief: "Set work item 4711 to Resolved.",
      hints: ["az boards work-item show --id 4711", "az boards work-item update --id 4711 --state Resolved"],
      learn: "Linking work, code and builds gives you traceability: from any story you can find the exact commit and run that delivered it, and from any failed run, the story it was for.",
      check: (s) => s.wi.state === "Resolved",
    },
    // ACT 3 · Secrets
    {
      id: "leak", act: 2, title: "Spot the leak", xp: 15,
      say: "🚨 Security just pinged me: the build log prints the database password! Look at the pipeline's variables.",
      brief: "List the pipeline variables.",
      hints: ["az pipelines runs show", "az pipelines variable list --pipeline-name menu-api"],
      learn: "Plain variables are just text: anyone who can read a log can read them. A password stored that way is a leaked password.",
      check: (_, l) => l.ok && ran(l, /^az\s+pipelines\s+variable\s+list/) && said(l, /DB_PASSWORD/),
    },
    {
      id: "secret", act: 2, title: "Make it secret", xp: 20,
      say: "Turn DB_PASSWORD into a secret variable. (In real life you'd rotate the password too: it was already exposed.)",
      brief: "Mark DB_PASSWORD as secret.",
      hints: ["az pipelines variable update --name DB_PASSWORD --secret true --pipeline-name menu-api"],
      learn: "Secret variables are encrypted, shown as `***` in every log, and never handed to scripts automatically: you map them in on purpose with `env:`. Once a secret has leaked, change it: hiding it now doesn't un-leak it.",
      check: (s) => s.vars.DB_PASSWORD?.secret === true,
    },
    {
      id: "groups", act: 2, title: "The vault", xp: 10,
      say: "Better still: shared secrets live in Azure Key Vault, and the pipeline reads them through a variable group. See which groups exist.",
      brief: "List the variable groups.",
      hints: ["az pipelines variable-group list", "az pipelines variable-group variable list --group-id 3"],
      learn: "A variable group shares settings across pipelines. Linked to Key Vault, it fetches the secret at run time: one place to rotate it, nothing stored in the pipeline. A pipeline only sees a group it asks for with `- group: NAME`.",
      check: (_, l) => l.ok && ran(l, /^az\s+pipelines\s+variable-group\s+(list|variable)/),
    },
    // ACT 4 · Ship to AKS
    {
      id: "tpl", act: 3, title: "Leo's template", xp: 10,
      say: "Leo just pushed deploy stages for staging and production. They both use one template. Read it.",
      brief: "Print templates/deploy.yml.",
      hints: ["cat templates/deploy.yml", "cat azure-pipelines.yml"],
      learn: "A template is a reusable piece of YAML with `parameters:`. Staging and production run the SAME steps with a different `env`, so they can't drift apart. Change the template once, every environment gets it.",
      check: (_, l) => l.ok && ran(l, /^cat\s+(\.\/)?templates\/deploy\.yml/),
      setup: (s) => ({ state: s, out: teammateCommit(s.repo, "ci: deploy stages via template", "leo", (f) => { f[PIPE] = f[PIPE].replace(/\n$/, "") + DEPLOY_STAGES.join("\n") + "\n"; f[TPL] = DEPLOY_TPL; }) }),
    },
    {
      id: "queue", act: 3, title: "Run it", xp: 15,
      say: "Let's try Leo's stages. Start a run by hand.",
      brief: "Queue a manual run of menu-api.",
      hints: ["az pipelines run --name menu-api", "az pipelines runs show"],
      learn: "Azure checks the whole YAML (templates included) when you queue a run, before any agent starts. A typo there means the run fails in a second with a 'never started' error that points at the line.",
      check: (s, l) => ran(l, /^az\s+pipelines\s+run\b/) && !!latest(s).error,
    },
    {
      id: "params", act: 3, title: "Unexpected parameter", xp: 20,
      say: "'Unexpected parameter enviroment'. The template asks for `env`, Leo passed `enviroment` (and spelled it wrong). Fix it in azure-pipelines.yml, commit, push.",
      brief: "Rename the `enviroment:` parameter to `env:`, commit and push.",
      hints: ["sed -i 's/enviroment:/env:/' azure-pipelines.yml", 'git commit -am "ci: pass env to deploy template"', "git push", "az pipelines runs show"],
      learn: "Template parameters are a contract: the caller must use exactly the names the template declares. Typed parameters (`type: string`) catch mistakes at queue time instead of halfway through a deploy.",
      check: (s) => { const r = onMain(s); return !!r && !/enviroment/.test(s.repo.commits[r.sha].files[PIPE] ?? ""); },
    },
    {
      id: "conn", act: 3, title: "Who is sc-rocket-pizza-prod?", xp: 25,
      say: "Next error: a service connection that doesn't exist. List the real ones and fix the name in the template.",
      brief: "Find the right service connection, fix templates/deploy.yml, commit and push.",
      hints: ["az devops service-endpoint list", "sed -i 's/sc-rocket-pizza-prod/sc-rocketpizza-prod/' templates/deploy.yml", 'git commit -am "ci: use the real service connection"', "git push"],
      learn: "A service connection is a saved, permission-checked login to Azure (or ACR, or anything else). The YAML only names it: no password in the repo. Workload identity federation means there isn't even a secret to expire.",
      check: (s) => { const r = onMain(s); return !!r && !r.error && r.stages.length === 3; },
    },
    {
      id: "vault", act: 3, title: "401 in staging", xp: 35, boss: true,
      say: "Boss ⚔ It built and deployed to staging, but the smoke test got 401: PAYMENT_API_KEY is empty. The key is in Key Vault, behind the rocket-secrets group. Someone left that line commented out…",
      brief: "Enable `- group: rocket-secrets` in azure-pipelines.yml, push, and get Deploy_Staging green.",
      hints: ["az pipelines runs show", "sed -i 's/# - group: rocket-secrets/- group: rocket-secrets/' azure-pipelines.yml", 'git commit -am "ci: read payment key from Key Vault"', "git push", "az pipelines runs show"],
      learn: "`variables: - group: rocket-secrets` pulls the Key Vault secrets into the run, and `env:` hands one to the smoke test. Smoke tests right after a deploy catch config mistakes before users do.",
      check: (s) => stage(s, "Deploy_Staging")?.status === "succeeded",
    },
    // ACT 5 · The gate
    {
      id: "approve", act: 4, title: "A human says yes", xp: 20,
      say: "Production has an approval check: Leo must say yes. Show the run (it's waiting), then press approve for him.",
      brief: "Get the waiting run approved and deployed to production.",
      hints: ["az pipelines runs show", "approve"],
      learn: "Approvals and checks live on the ENVIRONMENT, not in the YAML, so nobody can delete them in a pull request. Good practice: the person who triggered the run can't be the one who approves it.",
      check: (s) => { const r = onMain(s); return !!r && s.aks.production === String(r.id); },
    },
    {
      id: "verify", act: 4, title: "Trust, but verify", xp: 10,
      say: "Green isn't proof. Check what's actually running in production.",
      brief: "Show the pods (or the deployment) in the production namespace.",
      hints: ["kubectl get pods -n production", "kubectl get deploy -n production", "az acr repository show-tags --name rocketpizza --repository menu-api"],
      learn: "The image tag is the build ID, so you can trace a running pod → image tag → pipeline run → commit → story. If those don't line up, something deployed around the pipeline.",
      check: (s, l) => l.ok && ran(l, /^kubectl\s+get\b.*production/) && said(l, new RegExp(s.aks.production)),
    },
    // ACT 6 · Friday 17:00
    {
      id: "agents", act: 5, title: "Stuck in the queue", xp: 15,
      say: "Security wants builds on our own agent inside the private network, and I just pushed that change. But the new run hasn't started… Check the agents in the rocket-selfhosted pool (id 12).",
      brief: "List the agents in pool 12.",
      hints: ["az pipelines runs show", "az pipelines agent list --pool-id 12"],
      learn: "Microsoft-hosted agents are a fresh VM per job, zero upkeep. Self-hosted agents are your machines: they can reach private networks and keep caches, but YOU patch them and keep the agent service running. No online agent = runs wait in the queue forever.",
      check: (_, l) => l.ok && ran(l, /^az\s+pipelines\s+agent\s+list/),
      setup: (s) => {
        const out = teammateCommit(s.repo, "ci: build on our self-hosted agent", "maya", (f) => { f[PIPE] = f[PIPE].replace("  vmImage: ubuntu-latest", "  name: rocket-selfhosted"); });
        s.flaky = true;
        const r = trigger(s, s.repo.remote.main, "CI");
        return { state: s, out: [...out, L.dim(`⚙ trigger: main → run ${r.id} · status: ${r.status}`)] };
      },
    },
    {
      id: "revive", act: 5, title: "Wake the agent", xp: 20,
      say: "rp-agent-01 rebooted for patches and the agent service didn't come back. Start it.",
      brief: "Start the agent service on rp-agent-01.",
      hints: ["ssh rp-agent-01 'sudo ./svc.sh status'", "ssh rp-agent-01 'sudo ./svc.sh start'", "az pipelines runs show"],
      learn: "The agent is just a service that asks Azure DevOps 'any jobs for me?'. Install it as a service that starts on boot (`svc.sh install`) and monitor it, or the queue silently fills up.",
      check: (s) => s.agentOnline,
    },
    {
      id: "retry", act: 5, title: "Flaky staging", xp: 20,
      say: "The queued run started… and the smoke test timed out: the new pods weren't ready yet. Nothing in the code is wrong. Retry just that stage.",
      brief: "Retry the failed Deploy_Staging stage.",
      hints: ["az pipelines runs show", "retry Deploy_Staging"],
      learn: "Retrying a stage reruns it on the same commit with the same YAML. Fine for a one-off timeout. If it flakes twice, fix the cause: wait for `kubectl rollout status` before testing.",
      check: (s) => { const st = stage(s, "Deploy_Staging"); return st?.status === "succeeded" && st.attempt > 1; },
    },
    {
      id: "release", act: 5, title: "Ship the calzone", xp: 40, boss: true,
      say: "Boss ⚔ 17:45. Staging is green on the self-hosted agent. Get Leo's approval and put it in production.",
      brief: "Approve the waiting run so production runs the newest build.",
      hints: ["az pipelines runs show", "approve", "kubectl get pods -n production"],
      learn: "That's the full path: Boards story → commit → CI build and test → image in ACR → staging + smoke test → approval gate → production. Every step is logged, repeatable and reversible.",
      check: (s) => { const r = onMain(s); return !!r && r.agent === "rocket-selfhosted" && s.aks.production === String(r.id); },
    },
  ],
};
