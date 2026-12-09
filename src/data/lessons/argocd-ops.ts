import type { Article } from "@/data/curriculum";

// ArgoCD GitOps in plain English, parts 2 and 3 (Rocket Pizza story).

export const ARGO_DAY2: Article = {
  id: "argocd-sync-drift-rollback",
  slug: "argocd-sync-drift-rollback",
  title: "ArgoCD Day 2: Sync, Drift & Rollback",
  description: "Manual sync vs auto-sync, self-heal and prune, what Synced, OutOfSync, Healthy and Degraded really mean, and the right way to roll back.",
  week: 10,
  readTime: 11,
  xp: 125,
  tags: ["gitops", "argocd", "sync", "rollback"],
  content: `# ArgoCD Day 2: Sync, Drift & Rollback

ArgoCD is installed and the menu app is deployed. Now comes daily life: changes arriving, people poking the cluster by hand, and the occasional bad release. This lesson is about what ArgoCD does in each case, and how to read what it tells you.

## Syncing: Making the Cluster Match Git

**Sync** just means "make the live cluster look like Git". You can press the button yourself, or let ArgoCD do it.

| Setting | What happens |
|------|------|
| **Manual sync** | ArgoCD shows the change, then waits for you to run \`argocd app sync\` or click Sync |
| \`automated\` | ArgoCD applies new commits by itself |
| \`prune: true\` | A file deleted from Git means the resource is deleted from the cluster |
| \`selfHeal: true\` | A hand-made change in the cluster gets put back to match Git |

\`\`\`bash
argocd app sync menu            # sync now
argocd app sync menu --prune    # sync and remove things deleted from Git
argocd app diff menu            # show live vs Git, line by line
argocd app refresh menu         # re-read Git right now instead of waiting
argocd app wait menu --health   # wait until it's healthy (handy in scripts)
\`\`\`

By default ArgoCD checks Git every few minutes. A Git webhook makes it react within seconds of a push.

## Self-Heal, Step by Step

[[diagram:argo-sync-loop]]

\`\`\`bash
# During a rush, someone scales by hand:
kubectl scale deployment menu --replicas=10

argocd app get menu
# Sync Status: OutOfSync     (live 10, Git 3)

# seconds later, with selfHeal on:
kubectl get deployment menu
# READY 3/3                  back to what Git says
\`\`\`

With **prune** and **self-heal** both on, nothing can quietly drift: extra resources are removed, hand edits are reverted, and deletions in Git are honoured.

> Self-heal is not the same as Kubernetes restarting a crashed pod. Kubernetes keeps pods alive; ArgoCD keeps the **definition** matching Git.

## Two Statuses, Two Questions

ArgoCD shows every app with two separate badges:

**Sync status: does the cluster match Git?**

| Status | Meaning |
|------|------|
| **Synced** | Live matches Git ✓ |
| **OutOfSync** | Something differs; a sync is needed |
| **Unknown** | ArgoCD can't tell (often a Git or permission problem) |

**Health status: is it actually working?**

| Status | Meaning |
|------|------|
| **Healthy** | Everything is running and ready ✓ |
| **Progressing** | A rollout is in progress, give it a moment |
| **Degraded** | Something is failing, like pods crash-looping |
| **Missing** | Something in Git doesn't exist in the cluster yet |
| **Suspended** | Paused on purpose |

The trick is reading them **together**:

[[diagram:argo-status-grid]]

Synced but Degraded is the one that confuses beginners: ArgoCD did its job perfectly, and deployed exactly what Git said. Git just said something broken.

## Drift Detection

Because ArgoCD compares all the time, any hand edit shows up as **OutOfSync**, with a diff in the UI showing exactly which lines changed. No more mystery changes in production. Even with self-heal off, you can see drift and decide what to do.

## Rolling Back: Two Ways

Version 2.0 of the menu goes out on Tuesday. Prices show as €0.00. Here's the history:

\`\`\`bash
argocd app history menu
# ID  DATE              REVISION
# 0   2026-06-01 10:00  a1b2c3d (v1.0)
# 1   2026-06-15 14:30  d4e5f6a (v1.1)
# 2   2026-06-28 09:15  9f8e7d6 (v2.0)  <- current, broken
\`\`\`

[[diagram:argo-rollback]]

**Option A: argocd rollback (fast, but temporary)**

\`\`\`bash
argocd app rollback menu 1
\`\`\`

The cluster goes back to v1.1 straight away. But Git still says v2.0. The next sync, or self-heal, can put the broken version right back. (ArgoCD won't roll back an app that has auto-sync on, for exactly this reason. You'd have to switch auto-sync off first.)

**Option B: git revert (the GitOps way, preferred)**

\`\`\`bash
git revert 9f8e7d6
git push
\`\`\`

Git now says v1.1 again, ArgoCD syncs to it, and Git and the cluster agree. The history also records who rolled back and why.

What Maya actually did on Tuesday: \`git revert\`, push, and the menu was fixed about a minute later. Then she and Leo wrote a test that checks no price is ever zero.

## A Tour of the ArgoCD UI

The web UI is one of ArgoCD's best features:

| Feature | What it shows |
|------|------|
| **Application tree** | Application → Deployment → ReplicaSet → Pods, as a live picture |
| **Health and sync badges** | Green, yellow and red at a glance, for every resource |
| **Diff viewer** | Exactly what differs between live and Git |
| **One-click actions** | Sync, refresh, roll back or delete |
| **Live manifests** | The real YAML applied to the cluster |
| **Logs and events** | Pod logs and Kubernetes events, without leaving the page |
| **RBAC and SSO** | Who can see or sync which apps |

When something is red, click from the app down to the failing pod, read its logs and look at the diff, all in one place.

## Try It Yourself

1. Make your own Git repo with an nginx Deployment set to \`replicas: 3\`.
2. Create an ArgoCD app for it with \`--sync-policy automated --auto-prune --self-heal\`.
3. Run \`kubectl scale deployment mynginx --replicas=10\`. Wait 10 seconds, then check again: back to 3.
4. Now do it the GitOps way: change the YAML to \`replicas: 5\`, commit, push, and watch ArgoCD scale to 5.
5. Push a broken image tag, watch the app turn **Degraded**, then fix it with \`git revert\`.

## Key Takeaways

- **Sync** makes the cluster match Git; **auto-sync, prune and self-heal** make it automatic and strict.
- Read **sync status** (matches Git?) and **health** (working?) together.
- Drift shows up as **OutOfSync** with a line-by-line diff.
- Roll back with **git revert**. \`argocd app rollback\` is an emergency brake, not a fix.`,
};

export const ARGO_SCALE: Article = {
  id: "argocd-app-of-apps-environments",
  slug: "argocd-app-of-apps-environments",
  title: "Scaling GitOps: App-of-Apps, Sync Waves & Environments",
  description: "Manage many apps from one root, deploy in the right order with sync waves and hooks, run dev, staging and prod from one repo, and hand off from Azure DevOps to ArgoCD.",
  week: 10,
  readTime: 13,
  xp: 150,
  tags: ["gitops", "argocd", "kustomize", "azure-devops"],
  content: `# Scaling GitOps: App-of-Apps, Sync Waves & Environments

Rocket Pizza now has four services (menu, orders, delivery, monitoring) and three environments (dev, staging, prod). That's twelve ArgoCD apps. Creating each one by hand would be slow and easy to get wrong. This lesson shows how real teams organise GitOps once it grows.

## App-of-Apps: One App That Creates the Others

The idea is simple: an ArgoCD Application can point at a Git folder that is full of **other Application files**. Apply the parent once, and ArgoCD creates all the children.

[[diagram:argo-app-of-apps]]

The repo:

\`\`\`
rocketpizza-gitops/
  apps/
    root-app.yaml          # the parent (points at apps/)
    menu-app.yaml          # an Application
    orders-app.yaml        # an Application
    delivery-app.yaml      # an Application
    monitoring-app.yaml    # an Application
\`\`\`

The parent, \`root-app.yaml\`:

\`\`\`yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: root-app
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/rocketpizza/rocketpizza-gitops
    path: apps
    targetRevision: main
  destination:
    server: https://kubernetes.default.svc
    namespace: argocd
  syncPolicy:
    automated: { prune: true, selfHeal: true }
\`\`\`

Notice the destination namespace is \`argocd\`: the root app's "resources" are Application objects, and those live next to ArgoCD.

Now, when the team builds a new "loyalty points" service, adding it to every cluster is **one pull request with one file** in \`apps/\`.

## Sync Waves: Deploying in the Right Order

Some things must exist before others. The database should be up before the API, and the API before the website. **Sync waves** set the order: lower numbers go first, and ArgoCD waits until each wave is healthy before starting the next.

[[diagram:argo-sync-waves]]

\`\`\`yaml
metadata:
  annotations:
    argocd.argoproj.io/sync-wave: "-1"   # database: goes first
\`\`\`

| Resource | Wave |
|------|------|
| Database | "-1" |
| Menu API | "0" (the default when you set nothing) |
| Website | "1" |

## Hooks: One-Off Jobs at the Right Moment

**Resource hooks** run a Kubernetes Job at a specific point in the sync:

| Hook | When it runs | Typical use |
|------|------|------|
| **PreSync** | Before anything is applied | Database migrations |
| **Sync** | Along with the normal resources | Rarely needed |
| **PostSync** | After everything is healthy | Smoke tests, a Slack message |
| **SyncFail** | If the sync fails | Alerts, clean-up |

Rocket Pizza's migration Job:

\`\`\`yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: db-migrate
  annotations:
    argocd.argoproj.io/hook: PreSync
    argocd.argoproj.io/hook-delete-policy: HookSucceeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: rocketpizzaacr.azurecr.io/menu-api:1042
          command: ["python", "manage.py", "migrate"]
\`\`\`

| Line | What it means |
|------|------|
| \`hook: PreSync\` | Run this Job before the new version is deployed |
| \`hook-delete-policy: HookSucceeded\` | Delete the Job once it succeeds, so it can run again next time |
| \`restartPolicy: Never\` | If the migration fails, don't keep retrying; fail the sync instead |

If the migration fails, the sync stops and the old version keeps running. Customers never see a new app talking to an old database.

## Many Environments, One Repo

The common setup is one shared **base** plus a small **overlay** per environment (with Kustomize), or one values file per environment (with Helm).

[[diagram:argo-envs-promotion]]

\`\`\`
rocketpizza-gitops/
  base/
    deployment.yaml
    service.yaml
    kustomization.yaml
  overlays/
    dev/kustomization.yaml       # 1 replica, small CPU
    staging/kustomization.yaml   # 2 replicas
    prod/kustomization.yaml      # 5 replicas, more CPU and memory
\`\`\`

Each environment gets its own Application pointing at its own overlay folder. The promotion flow:

1. **dev:** auto-sync. Every commit deploys right away for fast feedback.
2. **staging:** auto-sync, then integration and smoke tests.
3. **prod:** changes arrive by pull request, with approval. Some teams also switch prod to manual sync.

**Promoting a version** means changing the image tag in the next overlay. The Git log becomes a perfect record of what ran where, and when.

## How ArgoCD Fits With Azure DevOps

ArgoCD doesn't replace your CI pipeline. It takes over just the last step. Azure DevOps builds and tests; ArgoCD deploys. They hand off through Git.

[[diagram:argo-ado-handoff]]

| Job | Azure DevOps (CI) | ArgoCD (CD) |
|------|------|------|
| Build the image | Yes | No |
| Run the tests | Yes | No |
| Push to ACR | Yes | No |
| Update the image tag in Git | Yes | No |
| Touch the cluster | **No** | **Yes, only ArgoCD** |
| Self-heal and reconcile | No | Yes |
| Roll back | Through Git | Applies what Git says |

The pipeline's last stage now commits the new tag instead of running kubectl:

\`\`\`yaml
- stage: UpdateGitOps
  dependsOn: Build
  jobs:
    - job: BumpTag
      pool: { vmImage: ubuntu-latest }
      steps:
        - checkout: gitops          # the config repo, declared under resources
          persistCredentials: true
        - script: |
            cd overlays/dev
            kustomize edit set image menu-api=rocketpizzaacr.azurecr.io/menu-api:$(Build.BuildId)
            git config user.email "pipeline@rocketpizza.example"
            git config user.name "Azure Pipelines"
            git commit -am "menu-api: deploy build $(Build.BuildId) to dev"
            git push origin HEAD:main
          displayName: "Bump image tag in dev"
\`\`\`

> The key boundary: CI never runs kubectl against the cluster. ArgoCD is the only thing that deploys, so cluster keys, drift control and rollback all live in one place.

## When It Breaks: The Commit Loop

Leo's first version of the "bump tag" stage pushed to the **app** repo instead of the config repo. That push triggered the pipeline again, which bumped the tag again, which triggered it again... Eleven runs later Maya noticed. The fixes: keep the GitOps config in its **own repo**, and the pipeline only writes there. (If you ever must commit to the same repo, put \`[skip ci]\` in the commit message.)

## Best Practices

| Practice | Why |
|------|------|
| **Separate config from code** | App source in one repo, manifests in a GitOps repo |
| **Turn on selfHeal and prune** | Git really becomes the single source of truth |
| **Use App-of-Apps** | New services become a one-file pull request |
| **Pin prod to a tag or commit** | Not a moving branch, so prod changes only when you mean it |
| **Overlays per environment** | One base, small differences, easy to compare |
| **Sync waves for order** | Database, then API, then website |
| **Never kubectl edit production** | Change Git; ArgoCD will undo hand edits anyway |
| **No plain secrets in Git** | Use Sealed Secrets, SOPS or Key Vault (see [Advanced GitOps Patterns](/learn/gitops-advanced)) |
| **Gate production** | Pull request approval or manual sync for prod; auto-sync for dev and staging |
| **SSO and RBAC** | Connect Azure AD and limit who can sync what, where |

## Try It Yourself

1. Make a repo with \`base/\` and two overlays: \`overlays/dev\` (1 replica) and \`overlays/prod\` (3 replicas).
2. In \`apps/\`, add \`dev-app.yaml\` and \`prod-app.yaml\`, each pointing at its overlay.
3. Add \`apps/root-app.yaml\` with \`path: apps\` and apply only that file with kubectl.
4. Run \`argocd app list\`: you should see root-app, dev-app and prod-app, all Synced and Healthy.
5. Change replicas in the prod overlay, commit and push. Only prod-app changes.
6. Challenge: give a ConfigMap \`sync-wave: "-1"\` so it is created before the Deployment.

## Key Takeaways

- **App-of-Apps:** one root Application creates and manages all the others from a folder.
- **Sync waves** order resources; **hooks** run Jobs before or after a sync, like migrations and smoke tests.
- One repo, **base + overlay per environment**; promote by changing the image tag in Git.
- **Azure DevOps builds, ArgoCD deploys.** CI's last step is a Git commit, never kubectl.`,
};
