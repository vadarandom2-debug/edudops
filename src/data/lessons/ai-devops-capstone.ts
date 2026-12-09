import type { Article } from "@/data/curriculum";

// Module 09 · the final capstone: the whole journey, the project brief, exercises and a cheat sheet.

export const CAPSTONE_ROCKET_PIZZA: Article = {
  id: "capstone-rocket-pizza",
  slug: "capstone-rocket-pizza",
  title: "Capstone: Rocket Pizza, End to End",
  description: "Look back at all nine modules, build the full AI-powered Rocket Pizza project, and keep the one-page cheat sheet.",
  week: 12,
  readTime: 18,
  xp: 200,
  tags: ["capstone", "azure", "gitops", "ai", "cheat-sheet", "plain-english"],
  content: `# Capstone: Rocket Pizza, End to End

You made it to the last lesson. At the start, Rocket Pizza was one shop where Leo copied files to a server by hand on Friday nights. Now you know how to take a change from Leo's laptop to thousands of customers: **tested, automatic, repeatable and safe.**

This lesson does three things:

1. Looks back at what each module gave you.
2. Gives you a **portfolio project** that uses all of it.
3. Hands you a **cheat sheet** to keep open while you work.

## Your Complete DevOps Journey

Think of it like learning to run a restaurant kitchen. First you learn to keep recipes safe (Git), use the tools (Linux), pack meals in boxes (Docker), run many kitchens (Kubernetes), build the kitchens from a plan (Terraform), rent the building (Azure), hire a quality inspector (pipelines), let the plan run the kitchens (ArgoCD), and finally bring in a smart assistant (AI).

[[diagram:ai-journey-map]]

| Module | The skill you gained | In one sentence |
|--------|----------------------|-----------------|
| 01 · Git | Version control and pull requests | Every change is saved, reviewed and can be undone |
| 02 · Linux | The shell, permissions, scripts | You can find your way around any server |
| 03 · Docker | Containers | The app and everything it needs travel in one box |
| 04 · Kubernetes | Orchestration | Many boxes run, heal and scale by themselves |
| 05 · Terraform | Infrastructure as code | Servers and networks are built from files, not clicks |
| 06 · Azure | The cloud | Everything runs on secure, managed cloud services |
| 07 · Azure DevOps | CI/CD | Every change is tested and built automatically |
| 08 · ArgoCD | GitOps | Git says what should run, and ArgoCD makes it so |
| 09 · AI DevOps | AI across the pipeline | AI drafts, explains and predicts; you decide |

Together that's the full modern DevOps skill set: version code, run Linux, containerise apps, run them on Kubernetes, build the cloud with code, automate CI/CD, deploy with GitOps and use AI safely across all of it.

## The Capstone Project: Rocket Pizza AI

Your portfolio project is a small but **real** cloud app: the Rocket Pizza menu, with an AI review summary on every pizza. Each module adds one piece.

[[diagram:ai-capstone-arch]]

| Module | What you build for the capstone |
|--------|---------------------------------|
| 01 · Git | Two repos: \`rocketpizza-app\` (code) and \`rocketpizza-gitops\` (Kubernetes YAML). Branch protection on main |
| 02 · Linux | \`scripts/check.sh\`: a bash script that checks tools are installed and every service's /health answers |
| 03 · Docker | A small, non-root Dockerfile for the FastAPI menu API (and the web front end, if you have one) |
| 04 · Kubernetes | A Deployment, a Service, probes, resource limits and an autoscaler (HPA) |
| 05 · Terraform | A resource group, network, AKS, ACR, Key Vault and Azure OpenAI, with state in Azure Storage |
| 06 · Azure | Key Vault for secrets, managed identity, Azure Monitor dashboards and alerts |
| 07 · Azure DevOps | A pipeline that tests, builds and pushes the image to ACR, then updates the tag in the GitOps repo |
| 08 · ArgoCD | An Application that watches the GitOps repo and deploys to AKS automatically |
| 09 · AI DevOps | The \`/summary\` AI feature with caching and checks, plus the AI reviewer on pull requests |

### Build it in this order

1. **Repos first.** Create both repos and protect main: pull requests only, one approval, checks must pass.
2. **Infrastructure.** Write the Terraform, run \`terraform plan\`, read it, then \`terraform apply\`. Nothing is created by clicking.
3. **The app.** Build the menu API and run it locally with Docker Compose and PostgreSQL.
4. **The image.** Write the Dockerfile. Build it, run it, check the image size and that it doesn't run as root.
5. **Kubernetes YAML.** Put the Deployment, Service and HPA in the GitOps repo. Test them with \`kubectl apply --dry-run=server\`.
6. **ArgoCD.** Install it on AKS and create the Application pointing at the GitOps repo. Watch it sync.
7. **The pipeline.** On every push to main: test, build, push to ACR, then commit the new image tag to the GitOps repo. ArgoCD takes it from there.
8. **AI feature.** Add \`/summary\` with managed identity, JSON output, a menu-item check and a one-hour cache.
9. **AI reviewer.** Add the \`AIReview\` stage for pull requests.
10. **Observe.** Add a dashboard (requests, errors, latency, AI tokens per hour) and alerts that use dynamic thresholds.

### Definition of done

You're finished when **every** line below is true:

- All infrastructure is created by Terraform. \`terraform plan\` shows no changes.
- The app is a container image stored in ACR, tagged with the commit ID.
- Every push to main runs the pipeline, and a failing test stops it.
- ArgoCD deploys from Git. Changing the YAML in Git changes the cluster; changing the cluster by hand gets undone.
- The AI summary works for real users, and the page still works (without the summary) if the AI is down.
- **No secret is in Git, in the image or in the pipeline YAML.** Secrets live in Key Vault; the app uses managed identity.
- Azure Monitor has a dashboard and at least two useful alerts.
- A stranger can follow your README to understand and run the project.

### Show it off

Put both repos on GitHub with a clear README: what it does, the architecture diagram, how to run it and what you learned. Record a 3-minute video: push a change, show the pipeline go green, ArgoCD sync, and the new version live. **Most job candidates can't show this.** You can.

## When It Breaks: The Last Story

Leo pushes a change on Thursday afternoon. The pipeline is green and ArgoCD syncs. Two minutes later, Azure Monitor's dynamic-threshold alert fires: error rate is unusual for a Thursday. The ChatOps bot posts it in the team channel.

Maya asks the bot: "@bot what changed in menu in the last hour?" It lists one deploy, Leo's. The AI's guess: "New code calls the reviews table without an index; queries are timing out."

Maya doesn't trust the guess blindly. She checks the logs. It's right. She runs \`git revert\` on the GitOps repo, ArgoCD rolls back in under a minute, and errors drop to normal. Leo adds the index in a new pull request, with a test.

**Total customer impact: 4 minutes.** Every module played a part: Git for the revert, Kubernetes for the rolling update, ArgoCD for the rollback, Azure Monitor for the alert, AI for the first guess, and people for the decisions.

## Hands-On Exercises

### Exercise 1 · Beginner: Code with Copilot

1. Install GitHub Copilot in VS Code.
2. In \`sentiment.py\`, write the comment "Return positive or negative for a piece of text" and let Copilot fill it in.
3. Read every line. Can you explain each one?
4. Use \`/tests\` to generate tests and run them with \`pytest\`.
5. Ask Copilot about edge cases: empty text, emoji, very long text. Fix what's missing.

### Exercise 2 · Intermediate: An AI endpoint on AKS

1. Create Azure OpenAI and a model deployment.
2. Add a \`POST /sentiment\` endpoint to a FastAPI app that calls the model with managed identity.
3. Test it locally: \`curl -X POST localhost:8000/sentiment -H "Content-Type: application/json" -d '{"review":"Best crust in town"}'\`
4. Containerise it, push to ACR, and deploy to AKS through your pipeline and ArgoCD.
5. **Challenge:** cache answers so the same review never calls the paid model twice.

### Exercise 3 · Advanced: AI in your pipeline

1. Add the \`AIReview\` stage to your Azure DevOps pipeline for pull requests.
2. Read the key from a Key Vault-linked variable group.
3. Post the review as a pull request comment.
4. Open a test PR with a deliberate bug and see if the AI spots it.
5. Check the key is masked in every log line.
6. **Challenge:** have the AI draft a changelog entry for the release notes too.

## Quick Reference Cheat Sheet

Keep this open while you build. Every command appears in an earlier lesson.

### Git

| Command | What it does |
|---------|--------------|
| \`git status\` | What changed, and what's staged |
| \`git add -p\` | Stage changes piece by piece |
| \`git commit -m "feat: add summary"\` | Save a snapshot with a message |
| \`git switch -c feature/summary\` | Create and move to a new branch |
| \`git pull --rebase\` | Get the latest changes, keep history tidy |
| \`git log --oneline --graph\` | Show history as a small picture |
| \`git revert <commit>\` | Undo a commit safely with a new commit |

### Linux

| Command | What it does |
|---------|--------------|
| \`ls -la\` | List files, including hidden ones, with permissions |
| \`chmod +x check.sh\` | Make a script runnable |
| \`ps aux\` | Show running processes |
| \`df -h\` | How full is each disk? |
| \`tail -f app.log\` | Follow a log file live |
| \`systemctl status nginx\` | Is a service running? |
| \`grep -ri "error" /var/log/app\` | Find text in files |

### Docker

| Command | What it does |
|---------|--------------|
| \`docker build -t menu:1.0 .\` | Build an image from the Dockerfile here |
| \`docker run -p 8000:8000 menu:1.0\` | Run it and open port 8000 |
| \`docker ps\` | Running containers |
| \`docker logs -f <id>\` | Follow a container's logs |
| \`docker compose up -d\` | Start the app and its database together |

### Kubernetes

| Command | What it does |
|---------|--------------|
| \`kubectl get pods -n menu\` | List pods in a namespace |
| \`kubectl describe pod <name>\` | Why is this pod unhappy? Read the Events |
| \`kubectl logs -f deploy/menu\` | Follow the app's logs |
| \`kubectl apply -f k8s/\` | Apply all the YAML in a folder |
| \`kubectl rollout status deploy/menu\` | Watch an update finish |
| \`kubectl rollout undo deploy/menu\` | Go back to the previous version |
| \`kubectl get hpa\` | See the autoscaler at work |

### Terraform

| Command | What it does |
|---------|--------------|
| \`terraform init\` | Download providers, connect to the state backend |
| \`terraform fmt\` | Tidy the files |
| \`terraform validate\` | Check the files make sense |
| \`terraform plan -out tfplan\` | Show what would change, and save the plan |
| \`terraform apply tfplan\` | Make exactly those changes |
| \`terraform destroy\` | Delete everything (careful!) |

### Azure CLI

| Command | What it does |
|---------|--------------|
| \`az login\` | Sign in |
| \`az account set -s <subscription>\` | Pick which subscription to work in |
| \`az group create -n rocketpizza-rg -l swedencentral\` | Create a resource group |
| \`az aks get-credentials -g rocketpizza-rg -n rocketpizza-aks\` | Let kubectl talk to your AKS cluster |
| \`az acr login -n rocketpizzaacr\` | Let Docker push to your registry |
| \`az keyvault secret show --vault-name rocketpizza-kv -n AoaiKey\` | Read a secret (only if you're allowed) |

### Azure Pipelines (YAML words)

| Word | What it means |
|------|---------------|
| \`trigger\` | Which branches start the pipeline |
| \`stages\` / \`jobs\` / \`steps\` | Big phases, groups of work, single commands |
| \`pool\` | Which machine runs the job |
| \`variables\` / \`group\` | Settings and secrets, including from Key Vault |
| \`environment\` | Where you deploy; approvals live here |
| \`condition\` | Only run this when something is true |

### ArgoCD

| Command | What it does |
|---------|--------------|
| \`argocd app list\` | All apps and whether they're synced and healthy |
| \`argocd app get menu\` | Details for one app |
| \`argocd app diff menu\` | What's different between Git and the cluster |
| \`argocd app sync menu\` | Sync now |
| \`argocd app history menu\` | Past deployments |
| \`argocd app rollback menu <id>\` | Go back to an earlier deployment |

### AI DevOps

| Item | What it does |
|------|--------------|
| Tab / Esc | Accept / dismiss a Copilot suggestion |
| \`/explain\`, \`/tests\`, \`/fix\`, \`/doc\` | Copilot Chat helpers |
| \`az cognitiveservices account create --kind OpenAI\` | Create Azure OpenAI |
| \`model="pizza-chat"\` | Call your deployment by name |
| \`response_format json_object\` | Ask for structured JSON |
| Managed identity | Call Azure OpenAI with no key |
| \`series_decompose_anomalies()\` | KQL: find unusual points |
| \`series_decompose_forecast()\` | KQL: predict the trend |
| Dynamic thresholds | Alerts that learn normal patterns |
| @bot status, deploy, rollback, why | ChatOps basics |

### Responsible AI

| Rule | Reminder |
|------|----------|
| Human in the loop | A person approves anything in production |
| No secrets in prompts | Keys and customer data never go in |
| Verify the output | Models can make things up |
| Cache and budget | Every token costs money |
| Data stays in tenant | Use your company's approved AI service |
| Version your prompts | Prompts live in Git, reviewed like code |

> AI won't replace DevOps engineers. Engineers who use AI well will outpace those who don't. You now have the basics and the AI edge.

## Key Takeaways

- Each module adds one skill; together they take a change from a laptop to customers **safely and automatically**.
- The capstone uses **all nine**: Git, Linux, Docker, Kubernetes, Terraform, Azure, Azure DevOps, ArgoCD and AI.
- **Done means:** Terraform builds everything, Git drives deploys, no secrets anywhere, monitoring and alerts are on, and the app degrades gracefully if AI is down.
- Show your work: a clear README, a diagram and a short demo video beat any certificate.

Keep practising in the [labs](/labs), and review your answers in the [interview prep](/interview). **Congratulations, and go build.**`,
};
