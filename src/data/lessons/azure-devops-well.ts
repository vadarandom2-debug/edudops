import type { Article } from "@/data/curriculum";

// Azure DevOps, part 3: agents, templates and habits (Rocket Pizza story).

export const ADO_WELL: Article = {
  id: "azure-pipelines-done-well",
  slug: "azure-pipelines-done-well",
  title: "Running Pipelines Well: Agents, Templates & Habits",
  description: "Hosted vs self-hosted agents, reusable templates, the habits of healthy pipelines, and how Azure DevOps compares with GitHub Actions.",
  week: 9,
  readTime: 11,
  xp: 100,
  tags: ["azure-devops", "agents", "templates", "best-practices"],
  content: `# Running Pipelines Well: Agents, Templates & Habits

Rocket Pizza now has pipelines for the menu, orders and delivery services. Three new problems show up: builds are slow, every pipeline is a copy-paste of the others, and one pipeline can't reach the private database for its tests. This lesson solves all three.

## Agents: The Computers That Do the Work

Every job runs on an **agent**: a machine that downloads your code and runs the steps. You choose where agents come from.

[[diagram:ado-agents]]

| | Microsoft-hosted | Self-hosted |
|------|------|------|
| Maintenance | None, Microsoft does it | You patch and secure it |
| Machine | A fresh, clean VM every run | The same machine, with a warm cache |
| Speed | Slower start | Faster, files already there |
| Network | Public internet only | Can reach private resources |
| Cost | A free monthly allowance, then pay per minute | Your own machine's cost |
| Best for | Most projects | Private networks, special hardware |

\`\`\`yaml
# Microsoft-hosted
pool:
  vmImage: ubuntu-latest        # or windows-latest, macOS-latest

# Self-hosted
pool:
  name: "RocketPizzaPool"
  demands:
    - agent.os -equals Linux
\`\`\`

**Start with Microsoft-hosted.** Zero setup. Move to self-hosted only when you need something hosted agents can't do. For Rocket Pizza, that was the integration tests: the test database sits in a private network, so Maya put one self-hosted agent inside that network and pointed only the integration job at it.

## Templates: Stop Copy-Pasting

Three pipelines had the same 20 lines for building and pushing an image. When the team added a security scan, Leo had to edit three files, and he forgot one. Templates fix this: write the steps once, reuse them everywhere.

[[diagram:ado-templates]]

The template, \`templates/build-steps.yml\`:

\`\`\`yaml
parameters:
  - name: imageRepo
    type: string
  - name: tag
    type: string

steps:
  - task: Docker@2
    inputs:
      containerRegistry: "acr-connection"
      repository: "\${{ parameters.imageRepo }}"
      command: buildAndPush
      tags: "\${{ parameters.tag }}"
\`\`\`

Using it in the menu pipeline:

\`\`\`yaml
steps:
  - template: templates/build-steps.yml
    parameters:
      imageRepo: menu-api
      tag: $(Build.BuildId)
\`\`\`

| Piece | What it means |
|------|------|
| \`parameters:\` | The blanks the template asks you to fill in |
| \`\${{ parameters.imageRepo }}\` | Fill in this blank when the pipeline is prepared, before it runs |
| \`$(Build.BuildId)\` | A normal variable, filled in while it runs |
| \`- template:\` | "Paste the steps from that file here" |

Templates can hold **steps, jobs, stages or variables**. Big companies keep a shared **pipeline-templates** repo, so every team gets the same security scan and the same deploy steps without thinking about it.

## Habits of a Healthy Pipeline

| Habit | Why |
|------|------|
| **Pipeline as code** | The YAML lives in Git: reviewed, versioned, easy to undo |
| **Fail fast, test first** | Quick tests run first; never build an image for broken code |
| **Build once, deploy many** | The exact same image goes dev → staging → prod |
| **Tag images with the build ID** | \`latest\` tells you nothing; \`1042\` tells you everything |
| **Approvals for production** | A human checks before real customers are affected |
| **Secrets in Key Vault** | Never in YAML, never in logs |
| **Service connections** | No passwords in pipeline files |
| **Templates for shared steps** | One fix, every pipeline |
| **Keep logic out of YAML** | Long shell logic goes in a script file in the repo |
| **Watch pipeline health** | Track build time and failure rate. A slow, flaky pipeline loses trust |

## When It Breaks: The Flaky Test

The orders pipeline started failing about one run in five, then passing when re-run. People got used to clicking "Rerun failed jobs". One Friday a real bug slipped through, because everyone assumed red meant "flaky again".

Maya opened the **Tests** tab, filtered for tests that both passed and failed on the same commit, and found the culprit: a test that depended on the current time and failed around midnight UTC. Leo fixed the test to use a fixed clock. The rule they adopted: **a flaky test gets fixed or removed the same week**. Red must always mean "something is really wrong".

## Azure DevOps vs GitHub Actions

Both are great. The ideas carry over almost one-to-one.

| Feature | Azure DevOps | GitHub Actions |
|------|------|------|
| Config file | \`azure-pipelines.yml\` | \`.github/workflows/*.yml\` |
| Best for | Enterprises, the full suite in one place | Open source, GitHub-native teams |
| Work tracking | Azure Boards built in | GitHub Issues and Projects |
| Reusable pieces | Templates | Reusable workflows and Actions |
| Environments | Approvals, gates, history | Environments with protection rules |
| Azure integration | Deepest, with native tasks | Good, via \`azure/login\` |

| Azure DevOps word | GitHub Actions word |
|------|------|
| stage | (a group of jobs with \`needs:\`) |
| job | job |
| step / task | step / action |
| service connection | OIDC login or secret |
| variable group | environment or repo secrets and vars |

If you understand stages, jobs, steps, service connections and environments here, you can read a GitHub Actions file today. Compare with [Your First Pipeline, Line by Line](/learn/first-pipeline-plain-english).

## Quick Reference

| You write | It means |
|------|------|
| \`trigger:\` / \`pr:\` / \`schedules:\` | Run on push / pull request / timetable |
| \`trigger: none\` | Manual runs only |
| \`- script:\` / \`- task: X@1\` / \`- template:\` | Your command / a ready-made task / a reusable file |
| \`- group: name\` | Use a variable group |
| \`$(varName)\` / \`\${{ parameters.x }}\` | Variable at run time / template parameter |
| \`- deployment:\` + \`environment:\` | A deploy job with approvals and history |
| \`dependsOn:\` + \`condition: succeeded()\` | Order stages and only continue on success |
| \`Docker@2\`, \`KubernetesManifest@1\`, \`AzureCLI@2\`, \`AzureKeyVault@2\` | Build images, deploy to AKS, run az commands, fetch secrets |

## Try It Yourself

1. Move your Docker build steps into \`templates/build-steps.yml\` with two parameters.
2. Call the template from your pipeline and check the run still works.
3. Open **Pipelines → Analytics** and find your slowest step. Can you cache it?
4. Bonus: register a self-hosted agent on a spare Linux VM (**Project Settings → Agent pools**) and run one job on it.

## Key Takeaways

- **Agents** run your jobs. Microsoft-hosted first; self-hosted for private networks or speed.
- **Templates** with parameters turn copy-paste into one shared, fixable file.
- Healthy pipelines are fast, trusted and boring: build once, tag with the build ID, approve prod.
- Azure DevOps and GitHub Actions share the same ideas. Learn one, read both.

Next, see how ArgoCD takes over the deploy step: [ArgoCD: Git as the Source of Truth](/learn/argocd-plain-english).`,
};
