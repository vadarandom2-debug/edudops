import type { Article } from "@/data/curriculum";

// Azure DevOps CI/CD in plain English, continuing the Rocket Pizza story.

export const ADO_PLAIN: Article = {
  id: "azure-devops-plain-english",
  slug: "azure-devops-plain-english",
  title: "Azure DevOps: The Big Picture",
  description: "Why teams stop deploying by hand, what CI and CD really mean, the five Azure DevOps services, and how to read any pipeline file.",
  week: 9,
  readTime: 11,
  xp: 100,
  tags: ["azure-devops", "cicd", "plain-english"],
  content: `# Azure DevOps: The Big Picture

Rocket Pizza used to deploy the old-fashioned way. Every Thursday night, Maya logged into the server, copied files, ran commands from a long checklist and crossed her fingers. One Thursday she skipped step 17 (restart the cache) and the menu showed yesterday's prices all weekend.

That's the day the team moved to **Azure DevOps**, Microsoft's all-in-one toolbox for planning, storing, building and shipping software.

## The Problem With Deploying by Hand

[[diagram:ado-manual-vs-cicd]]

| Deploying by hand | With CI/CD |
|------|------|
| "Works on my machine", breaks in production | The same automated steps run every time |
| Someone forgets a step in the checklist | The steps are written in a file and never skipped |
| Only one expert knows how to deploy | Anyone can trigger it; it just runs |
| Bugs are found weeks later | Tests run on every commit, so bugs are found in minutes |
| Everyone fears Friday deploys | Deploy any day, with a rollback ready |

> CI/CD isn't only about speed. It's about **confidence**: every change is tested and shipped the same way.

## CI, CD and CD: Three Words, Clearly

People mix these up all the time. Here they are side by side:

| Term | What it means | Rocket Pizza example |
|------|------|------|
| **Continuous Integration (CI)** | Every commit is automatically built and tested | Leo pushes a fix; within 4 minutes the tests say pass or fail |
| **Continuous Delivery** | Every good build is ready to ship, and goes to staging automatically. Production needs one human click | The new menu page reaches staging by itself; Maya clicks Approve for production |
| **Continuous Deployment** | Every good build goes all the way to production, no human step | Used later, once the team trusts its tests |

A simple way to remember it: **CI keeps the code always working. CD keeps the app always ready to ship.**

## The Five Services, Like a Restaurant

Azure DevOps is really five tools under one roof. You can use all of them, or just one. Many teams keep their code on GitHub and only use Azure Pipelines.

[[diagram:ado-five-services]]

| Service | What it does | Restaurant version |
|------|------|------|
| **Azure Boards** | Plan and track work: backlogs, sprints, Kanban | The order board in the kitchen |
| **Azure Repos** | Git repositories with pull requests and reviews | The recipe book |
| **Azure Pipelines** | The CI/CD engine: build, test, deploy | The kitchen robot that cooks every order the same way |
| **Azure Test Plans** | Manual and exploratory testing, test cases | The taste tester |
| **Azure Artifacts** | Private package feeds (npm, NuGet, Maven, Python) | The pantry of ready-made ingredients |

This module focuses on **Pipelines**, with a little Repos and Boards.

## Azure Repos: Git You Already Know

Azure Repos is plain Git, hosted for you. Everything from the Git module still works:

\`\`\`bash
git clone https://dev.azure.com/rocketpizza/menu/_git/menu-api
git checkout -b feature/eta-endpoint
git add . && git commit -m "Add /eta endpoint AB#482"
git push origin feature/eta-endpoint
# then open a Pull Request in the Azure DevOps website
\`\`\`

What Azure Repos adds on top is **branch policies** on \`main\`:

- At least one reviewer must approve the pull request.
- The pull request must be linked to a work item.
- **Build validation:** the CI pipeline must pass before anyone can merge.

So nobody, not even Maya, can push untested code straight into \`main\`.

## Azure Boards: Where Work Lives

Boards breaks big ideas into small, finishable pieces:

[[diagram:ado-boards-hierarchy]]

| Work item | What it is | Example |
|------|------|------|
| Epic | A big body of work | Online ordering |
| Feature | Something you can ship | Track my order |
| User Story | Value from the user's view | "As a customer, I want to see the driver on a map" |
| Task | Concrete dev work | Add the /eta endpoint |
| Bug | Something to fix | ETA shows "NaN minutes" when the driver has no GPS |

Notice \`AB#482\` in Leo's commit message above. That tiny tag links the commit to task 482, so anyone opening the task sees the exact code that finished it.

## Reading a Pipeline File

Pipelines live in a file called \`azure-pipelines.yml\` in the repo. Every pipeline, however big, uses the same building blocks, nested like boxes inside boxes:

[[diagram:ado-pipeline-anatomy]]

| Word | Meaning |
|------|------|
| **trigger** | What starts the pipeline: a push, a pull request or a schedule |
| **pool** | Which kind of machine (agent) runs the work |
| **variables** | Named values you reuse, like the image name |
| **stage** | A big phase, such as Build or Deploy. Stages run in order by default |
| **job** | A group of steps that run on **one** agent machine |
| **step** | One single action |
| **task** | A ready-made step from Microsoft or the marketplace, like \`Docker@2\` |
| **script** | A step where you write the shell command yourself |

Here's the skeleton:

\`\`\`yaml
trigger:
  branches:
    include: [main]
  paths:
    include: [src/*]          # only run when code in src/ changes

pool:
  vmImage: ubuntu-latest      # borrow a fresh Linux machine

variables:
  imageName: menu-api
  tag: $(Build.BuildId)       # a unique number for every run

stages:
  - stage: Build
    jobs:
      - job: BuildJob
        steps:
          - script: echo "Building..."     # a script step
          - task: Docker@2                 # a task step
            inputs:
              command: buildAndPush
\`\`\`

> YAML cares about spaces. Use 2 spaces per level and never tabs. One wrong indent breaks the whole file.

## When It Breaks: The Tab Character

Leo's first pipeline failed before running a single step:

\`\`\`
/azure-pipelines.yml (Line: 9, Col: 1): Tabs are not allowed in YAML
\`\`\`

His editor had inserted a tab. Maya showed him the editor setting "insert spaces", and the Azure DevOps pipeline editor, which underlines YAML mistakes before you save. Two minutes later the run was green.

## Try It Yourself

1. Sign in at dev.azure.com (free for small teams) and create a project.
2. Create a repo with a README and clone it.
3. Add a tiny app with one test, then go to **Pipelines → New pipeline → Azure Repos Git → Starter pipeline**.
4. Change the steps to install your dependencies and run your tests. Save and run.
5. Break a test on purpose, push, and watch the run turn red. Fix it and watch it go green.

## Key Takeaways

- **CI** builds and tests every commit; **CD** keeps every good build ready to ship (or ships it).
- Azure DevOps = **Boards, Repos, Pipelines, Test Plans, Artifacts**. Use only what you need.
- Branch policies make the pipeline a gate: no green build, no merge.
- Every pipeline is **trigger → pool → variables → stages → jobs → steps**.`,
};

export const ADO_PIPELINE: Article = {
  id: "azure-pipeline-build-to-deploy",
  slug: "azure-pipeline-build-to-deploy",
  title: "Your First Azure Pipeline: Build to Deploy",
  description: "Rocket Pizza's real pipeline: test, build an image, push it to ACR, then deploy to AKS behind an approval. Variables, secrets and service connections explained.",
  week: 9,
  readTime: 13,
  xp: 125,
  tags: ["azure-devops", "pipelines", "acr", "aks"],
  content: `# Your First Azure Pipeline: Build to Deploy

In this lesson we build Rocket Pizza's real pipeline in two halves. First **CI**: test the code, build a Docker image, push it to Azure Container Registry (ACR). Then **CD**: deploy that same image to Azure Kubernetes Service (AKS), but only after a human says yes.

[[diagram:ado-build-to-aks]]

## Part 1: The Build Pipeline (CI)

This runs on every push to \`main\`:

\`\`\`yaml
trigger:
  branches: { include: [main] }

pool:
  vmImage: ubuntu-latest

variables:
  imageRepo: menu-api
  tag: $(Build.BuildId)

steps:
  - script: |
      pip install -r requirements.txt
      pytest --junitxml=test-results.xml
    displayName: "Install & test"

  - task: PublishTestResults@2
    condition: always()
    inputs:
      testResultsFiles: "test-results.xml"

  - task: Docker@2
    displayName: "Build & push to ACR"
    inputs:
      containerRegistry: "acr-connection"
      repository: "$(imageRepo)"
      command: "buildAndPush"
      Dockerfile: "**/Dockerfile"
      tags: |
        $(tag)
        latest
\`\`\`

## What It All Means

| Line | What it means |
|------|------|
| \`trigger: main\` | Run whenever someone pushes to main |
| \`vmImage: ubuntu-latest\` | Borrow a clean Linux computer from Microsoft for this run |
| \`tag: $(Build.BuildId)\` | Use the run number (say 1042) as the image label. Every build gets its own |
| \`script:\` with \`pytest\` | Install the libraries and run the tests. A failing test stops everything here |
| \`PublishTestResults@2\` | Show the test results in the **Tests** tab, so you see exactly which test failed |
| \`condition: always()\` | Publish results even when tests fail. That's when you need them most |
| \`Docker@2\` with \`buildAndPush\` | Build the image from the Dockerfile and upload it to ACR |
| \`containerRegistry: "acr-connection"\` | Log in to ACR using a saved connection, not a password (more below) |
| \`tags: $(tag) latest\` | Label the image with the run number, and also as latest |

**The golden rule: never build an image for code that failed its tests.** Tests come first.

## Variables: Settings Without Hard-Coding

Variables let you change a value in one place instead of ten:

\`\`\`yaml
variables:
  - group: rocketpizza-prod       # a shared group from Pipelines → Library
  - name: imageRepo               # plus an inline variable
    value: menu-api

steps:
  - script: echo "Building $(imageRepo) from $(Build.SourceBranch) on $(Agent.OS)"
\`\`\`

Azure DevOps also gives you **built-in variables** for free:

| Variable | What it holds |
|------|------|
| \`$(Build.BuildId)\` | A unique number for this run |
| \`$(Build.SourceBranch)\` | The branch being built, like refs/heads/main |
| \`$(Build.Repository.Name)\` | The repo name |
| \`$(Agent.OS)\` | Linux, Windows or Darwin (macOS) |

## Where Do Secrets Go?

Never in the YAML file. You have four options, from quick to best:

| Option | When to use it |
|------|------|
| Secret pipeline variable | A quick one-off secret, masked in the logs |
| Variable group marked secret | A secret several pipelines share |
| **Variable group linked to Azure Key Vault** | **The best choice:** one locked, audited place, easy to rotate |
| Service connection | Logging in to Azure, ACR or AKS |

When a variable group is linked to Key Vault, the pipeline fetches the real values at run time. Rotate the database password in Key Vault and every pipeline gets the new one, with nobody editing YAML.

## Service Connections: A Key on a Hook

How does the pipeline log in to ACR without a password in the file? With a **service connection**: a saved credential, created once in **Project Settings → Service connections**, that pipelines refer to by name.

[[diagram:ado-service-connection]]

| Connection type | Connects to | Used by |
|------|------|------|
| Azure Resource Manager | Your Azure subscription | \`AzureCLI@2\` and deploy tasks |
| Docker Registry | Azure Container Registry | \`Docker@2\` |
| Kubernetes | An AKS cluster | \`KubernetesManifest@1\` |
| GitHub | GitHub repositories | checkout and triggers |

Behind the scenes, an Azure connection uses a **service principal** or **managed identity**, and Azure RBAC limits what it can touch. Maya gives the pipeline's identity "push to ACR" and "deploy to the menu namespace", and nothing else.

## Part 2: Adding a Deploy Stage (CD)

Real pipelines have stages. Here's the full version with a Build stage and a Deploy stage:

\`\`\`yaml
trigger: { branches: { include: [main] } }

variables:
  acrName: rocketpizzaacr
  imageRepo: menu-api
  tag: $(Build.BuildId)

stages:
  - stage: Build
    jobs:
      - job: BuildPush
        pool: { vmImage: ubuntu-latest }
        steps:
          - task: Docker@2
            inputs:
              containerRegistry: "acr-connection"
              repository: "$(imageRepo)"
              command: buildAndPush
              tags: "$(tag)"

  - stage: Deploy
    dependsOn: Build
    condition: succeeded()
    jobs:
      - deployment: DeployAKS
        environment: "production"
        pool: { vmImage: ubuntu-latest }
        strategy:
          runOnce:
            deploy:
              steps:
                - task: KubernetesManifest@1
                  inputs:
                    action: deploy
                    kubernetesServiceConnection: "aks-connection"
                    manifests: "k8s/deployment.yaml"
                    containers: |
                      $(acrName).azurecr.io/$(imageRepo):$(tag)
\`\`\`

| Line | What it means |
|------|------|
| \`dependsOn: Build\` | Wait for the Build stage |
| \`condition: succeeded()\` | ...and only continue if it passed |
| \`deployment:\` | A special job type for deploys. It records history per environment |
| \`environment: "production"\` | The target. Approvals and checks are attached here |
| \`strategy: runOnce\` | Deploy in one go. \`rolling\` and \`canary\` roll out gradually instead |
| \`containers:\` | Swap the image in the YAML for the exact image this run built |

## Environments, Approvals and Gates

An **environment** (Pipelines → Environments) is a deploy target like dev, staging or production. You attach safety checks to it:

| Check | What it does |
|------|------|
| **Approvals** | Named people must click Approve before the deploy continues |
| **Gates** | Automatic checks: query Azure Monitor, call an API, wait for a work item |
| **Branch control** | Only deploy from certain branches, like main |
| **Business hours** | Only deploy inside allowed time windows |
| **Exclusive lock** | Never two deploys to the same environment at once |
| **Deployment history** | Every deploy, who started it, and how it went |

Rocket Pizza's flow:

1. **dev:** deploys automatically after every good build. No approval.
2. **staging:** deploys automatically, then smoke tests run as a gate.
3. **production:** waits for Maya or the team lead to click **Approve**.

> One approval on production stops most bad deploys before customers ever see them.

## When It Breaks: "Could not find service connection"

Leo copied the pipeline into a new repo and got:

\`\`\`
There was a resource authorization issue: "The pipeline is not valid.
Job BuildPush: Step Docker input containerRegistry references service
connection acr-connection which could not be found."
\`\`\`

The service connection existed, but in a different Azure DevOps **project**, and connections belong to one project. Maya created \`acr-connection\` in the new project (and granted the pipeline permission to use it on its first run). The lesson: the YAML only holds the key's **name**; the key itself has to hang on the right hook.

## Try It Yourself

1. In **Project Settings → Service connections**, add a Docker Registry connection to your ACR, named \`acr-connection\`.
2. Add the \`Docker@2\` task to your pipeline, tagged with \`$(Build.BuildId)\` and latest.
3. Push to main, then check both tags exist: \`az acr repository show-tags --name <your-acr> --repository menu-api\`.
4. Create a **production** environment with yourself as approver, add the Deploy stage, and push. Watch the run pause for you.
5. Challenge: add a **staging** environment with no approval, before production.

## Key Takeaways

- **CI:** test first, then build and push the image to ACR, tagged with the build ID.
- **CD:** a Deploy stage that \`dependsOn\` Build, using a \`deployment\` job and an **environment**.
- Secrets live in **Key Vault**-linked variable groups; logins use **service connections**.
- Put an **approval** on production. Build once, deploy that same image everywhere.`,
};
