import type { Article } from "@/data/curriculum";

// ArgoCD GitOps in plain English, part 1, continuing the Rocket Pizza story.

export const ARGO_PLAIN: Article = {
  id: "argocd-plain-english",
  slug: "argocd-plain-english",
  title: "ArgoCD: Git as the Source of Truth",
  description: "Push vs pull deploys, the 4 GitOps principles, what runs inside ArgoCD, installing it on AKS, and the Application file line by line.",
  week: 10,
  readTime: 12,
  xp: 125,
  tags: ["gitops", "argocd", "kubernetes", "plain-english"],
  content: `# ArgoCD: Git as the Source of Truth

Rocket Pizza's Azure pipeline deploys to Kubernetes by running \`kubectl apply\` at the end. It works. But one evening Maya found the menu service running **10** copies instead of 3. Someone had scaled it by hand during a rush and never told anyone. Git said 3. The cluster said 10. Nobody knew which was "right".

**GitOps** fixes this, and **ArgoCD** is the most popular tool for doing it.

> GitOps in one sentence: Git holds the desired state of everything, and an agent inside the cluster keeps the cluster matching Git. To change production, you change Git. Nothing else.

## Push vs Pull

Think of a thermostat. You don't heat the room yourself; you set the temperature you **want**, and the thermostat keeps checking and correcting. ArgoCD is a thermostat for your cluster, and Git is where you set the temperature.

[[diagram:argo-push-vs-pull]]

| | Push (pipeline runs kubectl) | Pull (GitOps with ArgoCD) |
|------|------|------|
| Who deploys | A pipeline outside the cluster | An agent inside the cluster |
| Cluster keys | The CI system holds them | They never leave the cluster |
| Manual changes | Stay there, silently | Detected and undone |
| Source of truth | Unclear after hand edits | Always Git |
| Audit trail | Pipeline logs | Git history: who, what, when, why |

The push model has a hidden risk too: if someone breaks into the CI system, they get the keys to production. With pull, CI never needs those keys.

## The 4 GitOps Principles

The OpenGitOps project (part of the CNCF) defines what counts as real GitOps:

[[diagram:argo-four-principles]]

| # | Principle | What it means |
|------|------|------|
| 1 | **Declarative** | You describe **what** you want (YAML), not the steps to get there |
| 2 | **Versioned and immutable** | That description lives in Git, so every change is reviewed and can be reverted |
| 3 | **Pulled automatically** | An agent fetches approved changes. No human runs kubectl |
| 4 | **Continuously reconciled** | The agent keeps comparing and fixing differences, all day, every day |

Principle 4 is the one people forget. Keeping YAML in Git is just storage. A loop that **keeps checking** is what makes it GitOps.

## What Runs Inside ArgoCD

ArgoCD is a CNCF graduated project. It installs into your cluster as a handful of pods:

[[diagram:argo-architecture]]

| Part | Job |
|------|------|
| **API Server** | The front door: web UI, CLI and API, plus login and permissions |
| **Repo Server** | Clones your Git repo and turns Helm charts, Kustomize or plain YAML into final manifests |
| **Application Controller** | The brain. Compares live vs Git and syncs the difference |
| **Redis** | A cache so everything stays fast |
| **Dex** (optional) | Single sign-on, for example with Azure AD (Entra ID) |

One ArgoCD can manage the cluster it lives in **and** other clusters. Bigger companies run one central "management" cluster whose ArgoCD deploys to many others.

## Installing ArgoCD on AKS

Maya does this once, on Rocket Pizza's AKS cluster:

\`\`\`bash
# 1. Install ArgoCD into its own namespace
kubectl create namespace argocd
kubectl apply -n argocd -f \\
  https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# 2. Wait until every pod says Running
kubectl get pods -n argocd

# 3. Open the web UI on your laptop
kubectl port-forward svc/argocd-server -n argocd 8080:443
# now browse to https://localhost:8080

# 4. Read the first admin password
kubectl -n argocd get secret argocd-initial-admin-secret \\
  -o jsonpath='{.data.password}' | base64 -d

# 5. Log in with the CLI, then change the password
argocd login localhost:8080
argocd account update-password
\`\`\`

| Step | Why |
|------|------|
| \`create namespace argocd\` | Keeps ArgoCD's pods separate from your apps |
| \`kubectl apply ... install.yaml\` | Installs all the ArgoCD parts in one go |
| \`port-forward\` | A private tunnel from your laptop to the UI, fine for learning |
| \`argocd-initial-admin-secret\` | ArgoCD creates a random first password and stores it here |
| \`update-password\` | Replace it right away, then you can delete that secret |

> For real production, expose ArgoCD through an Ingress with HTTPS and log in with Azure AD single sign-on, not port-forward and the admin account.

## The Application: ArgoCD's Main Object

You tell ArgoCD what to deploy with an **Application**. It answers three questions:

[[diagram:argo-application]]

\`\`\`yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: menu
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/rocketpizza/rocketpizza-gitops
    targetRevision: main
    path: k8s/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: menu
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
\`\`\`

## What It All Means

| Line | What it means |
|------|------|
| \`kind: Application\` | An ArgoCD object (Kubernetes learned this word when ArgoCD was installed) |
| \`namespace: argocd\` | Application objects live next to ArgoCD itself |
| \`project: default\` | A group of apps with shared rules. "default" allows everything |
| \`repoURL\` | **What:** the Git repo holding the YAML |
| \`targetRevision: main\` | Which branch, tag or commit to follow |
| \`path\` | Which folder inside the repo |
| \`server: https://kubernetes.default.svc\` | **Where:** this same cluster |
| \`namespace: menu\` | Put the app's resources in the menu namespace |
| \`automated\` | **How:** apply Git changes by itself, no button press |
| \`prune: true\` | If a file is deleted from Git, delete that thing from the cluster |
| \`selfHeal: true\` | If someone changes the cluster by hand, change it back |
| \`CreateNamespace=true\` | Create the namespace if it doesn't exist yet |

Create it like any Kubernetes object (the recommended way, because then the Application itself is in Git):

\`\`\`bash
kubectl apply -f application.yaml
argocd app get menu
# Health Status: Healthy
# Sync Status:   Synced to main
\`\`\`

ArgoCD figures out the format by itself: a \`kustomization.yaml\` in the folder means Kustomize, a \`Chart.yaml\` means Helm, otherwise plain YAML.

## The End of the 10-Replica Mystery

With \`selfHeal: true\` switched on, Maya tried it. She ran \`kubectl scale deployment menu --replicas=10\`. Within seconds ArgoCD reported **OutOfSync**, then scaled it back to 3. The cluster now matches Git, always. If the team really needs 10 copies on Friday nights, that's a one-line pull request, reviewed and recorded.

## Try It Yourself

1. Install ArgoCD on a test cluster (minikube or kind works) using the commands above.
2. Log in to the UI with the first admin password.
3. Deploy the public example app: \`argocd app create guestbook --repo https://github.com/argoproj/argocd-example-apps --path guestbook --dest-server https://kubernetes.default.svc --dest-namespace default\`
4. Sync it with \`argocd app sync guestbook\` and watch the boxes turn green in the UI.

## Key Takeaways

- **Push:** a pipeline holds the keys and drift hides. **Pull:** ArgoCD in the cluster keeps it matching Git.
- GitOps = **declarative, versioned, pulled, continuously reconciled**.
- ArgoCD's brain is the **application controller**; the repo server reads Git; the API server serves the UI and CLI.
- An **Application** = source (what) + destination (where) + syncPolicy (how).`,
};
