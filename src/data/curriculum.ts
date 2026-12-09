import { DAY_IN_LIFE, DEVOPS_PLAIN, NETWORK_PLAIN } from "@/data/lessons/plain-basics";
import { DOCKER_PLAIN, K8S_PLAIN, MONITORING_PLAIN, PIPELINE_PLAIN } from "@/data/lessons/plain-delivery";
import { EXTRA_GIT_LINUX } from "@/data/lessons/git-linux";
import { EXTRA_DOCKER_K8S } from "@/data/lessons/docker-k8s";
import { EXTRA_TERRAFORM_AZURE } from "@/data/lessons/terraform-azure";
import { EXTRA_ADO_ARGOCD } from "@/data/lessons/ado-argocd";
import { EXTRA_AI_DEVOPS } from "@/data/lessons/ai-devops";
import { EXTRA_OBSERVABILITY } from "@/data/lessons/observability-group";

export type Article = {
  id: string;
  slug: string;
  title: string;
  description: string;
  week: number;
  readTime: number; // minutes
  xp: number;
  tags: string[];
  content: string;
};

export type Section = {
  id: string;
  title: string;
  icon: string;
  color: string;
  articles: Article[];
};

const BASE: Section[] = [
  {
    id: "devops-foundations",
    title: "DevOps Foundations",
    icon: "🏗️",
    color: "#00D4FF",
    articles: [
      {
        id: "what-is-devops",
        slug: "what-is-devops",
        title: "What is DevOps?",
        description: "The philosophy, culture, and practices that unite Dev and Ops into one unstoppable team.",
        week: 1,
        readTime: 8,
        xp: 50,
        tags: ["devops", "fundamentals", "culture"],
        content: `# What is DevOps?

DevOps is not a tool. It's not a job title. It's a **cultural movement** that breaks down the wall between software developers and IT operations teams.

## The Old Way: Silos

Before DevOps, development and operations were separate departments:

- **Developers** wrote code and threw it "over the wall" to operations
- **Operations** deployed and maintained systems, often blaming devs when things broke
- **Result**: slow releases, blame culture, production fires

[[diagram:silos-vs-devops]]

## The DevOps Way

DevOps builds a shared culture of **ownership, automation, and continuous improvement**:

> "You build it, you run it." — Werner Vogels, Amazon CTO

### The Three Ways of DevOps

1. **Flow** — Accelerate delivery from Dev to Ops to customer
2. **Feedback** — Create fast feedback loops at every stage
3. **Continual Learning** — Learn from failures, experiment safely

## The DevOps Infinity Loop

[[diagram:devops-loop]]

Each stage feeds the next. The loop never ends — that's the point.

## Why DevOps Matters in 2027

AI now writes a big share of new code. That makes the hard part **getting it to production safely**, which is exactly what DevOps does.

| What's happening | Why it needs DevOps |
|------------------|---------------------|
| About 90% of software professionals use AI at work (DORA 2025) | AI speeds up delivery but can also make it less stable. Good pipelines, tests and monitoring are the safety net |
| 82% of container users run Kubernetes in production (CNCF 2025) | Someone has to run, scale and secure those clusters, including AI workloads |
| Platform teams are now the norm in large companies (Gartner) | DevOps practices packaged as self-service "golden paths" for every team |
| The EU Cyber Resilience Act applies in full from December 2027 | Vulnerability reporting, signed builds and SBOMs come out of the pipeline |

DORA's long-running research still shows the same thing: the best teams ship **more often and more safely at the same time**. Speed and stability aren't a trade-off when you automate.

Read the full story, with sources, on [Why DevOps matters in 2027](/why-devops).

## Key Takeaways

- DevOps is a **culture**, not just tools
- It requires **shared responsibility** between Dev and Ops
- The goal is **faster, more reliable software delivery**
- **Automation** is the enabler, not the destination

**Next up**: Learn how Git and version control underpin every DevOps practice.`,
      },
      {
        id: "devops-mindset",
        slug: "devops-mindset",
        title: "The DevOps Mindset",
        description: "Psychological safety, blameless postmortems, and building a learning culture.",
        week: 1,
        readTime: 6,
        xp: 50,
        tags: ["devops", "culture", "psychology"],
        content: `# The DevOps Mindset

The best toolchain in the world fails if your team is afraid to deploy on Fridays.

## Psychological Safety

**Psychological safety** means team members feel safe to take risks, speak up, and admit mistakes without fear of punishment.

Google's Project Aristotle found it's the **#1 predictor of high-performing teams** — more than talent, more than process.

### How to build it:
- Leaders go first: admit your own mistakes publicly
- Separate the error from the person ("the system failed" not "you failed")
- Reward honesty about problems, not just successes

## Blameless Postmortems

When something breaks in production, the instinct is to find who to blame. DevOps replaces that with a **blameless postmortem**:

\`\`\`
1. What happened? (timeline of events)
2. What was the impact?
3. Why did it happen? (5 Whys technique)
4. What did we learn?
5. What actions will prevent recurrence?
\`\`\`

The goal is **learning and system improvement**, not punishment.

## Embracing Failure

> "If you're not failing, you're not innovating."

DevOps teams run **Game Days** — deliberately break things in controlled environments to learn how systems fail and how to recover.

Netflix's **Chaos Engineering** (Chaos Monkey) is the most famous example.

## The CALMS Framework

| Pillar | Meaning |
|--------|---------|
| **C**ulture | Shared ownership, blameless culture |
| **A**utomation | Automate everything repeatable |
| **L**ean | Eliminate waste, small batches |
| **M**easurement | Measure everything, improve from data |
| **S**haring | Open communication, shared tooling |`,
      },
      {
        id: "sdlc-and-devops",
        slug: "sdlc-and-devops",
        title: "SDLC & the DevOps Pipeline",
        description: "How the software development lifecycle maps to a modern CI/CD pipeline.",
        week: 2,
        readTime: 7,
        xp: 50,
        tags: ["devops", "sdlc", "pipeline"],
        content: `# SDLC & the DevOps Pipeline

The Software Development Lifecycle (SDLC) describes how software goes from idea to production. DevOps automates this entire journey.

## Traditional SDLC Phases

1. **Requirements** — What needs to be built?
2. **Design** — How will it be built?
3. **Development** — Build it
4. **Testing** — Does it work correctly?
5. **Deployment** — Release to users
6. **Maintenance** — Keep it running

In Waterfall, these phases happen sequentially over months. In DevOps, they happen **continuously and in parallel**.

## Mapping SDLC to CI/CD

\`\`\`
Code Commit
     ↓
[CI Pipeline]
  ├── Compile/Build
  ├── Unit Tests
  ├── Code Quality (SonarQube)
  ├── Security Scan (SAST)
  └── Package (Docker image)
     ↓
[CD Pipeline]
  ├── Deploy to Staging
  ├── Integration Tests
  ├── Performance Tests
  └── Deploy to Production
     ↓
[Observability]
  ├── Metrics (Prometheus)
  ├── Logs (Loki)
  └── Traces (Jaeger)
\`\`\`

## Shift Left Testing

**Shift left** means moving testing earlier in the pipeline — closer to development. The earlier you catch a bug, the cheaper it is to fix.

| When found | Cost to fix |
|------------|-------------|
| During development | $1 |
| During testing | $10 |
| During staging | $100 |
| In production | $1,000+ |

The goal: catch 90% of bugs before they ever reach production.`,
      },
    ],
  },
  {
    id: "git-github",
    title: "Git & GitHub",
    icon: "🔀",
    color: "#F05032",
    articles: [
      {
        id: "git-fundamentals",
        slug: "git-fundamentals",
        title: "Git Fundamentals",
        description: "Commits, branches, merges — the foundation every DevOps engineer must master.",
        week: 3,
        readTime: 10,
        xp: 75,
        tags: ["git", "version-control", "fundamentals"],
        content: `# Git Fundamentals

Git is the foundation of modern software development. Every DevOps practice builds on it.

## Why Git?

- **Distributed**: every developer has the full history
- **Fast**: operations happen locally
- **Branching**: cheap, instant, powerful
- **Safety net**: nothing is ever truly lost

## Core Concepts

### The Three States

\`\`\`
Working Directory → Staging Area → Repository
    (modified)       (git add)    (git commit)
\`\`\`

### Essential Commands

\`\`\`bash
# Start a repository
git init
git clone <url>

# Track changes
git status
git diff
git add .
git add -p  # Interactive staging

# Save changes
git commit -m "feat: add user authentication"

# History
git log --oneline --graph
git show <hash>

# Branches
git branch feature/login
git checkout -b feature/login  # Create + switch
git switch feature/login       # Modern way
git merge feature/login
git rebase main
\`\`\`

## Conventional Commits

Always write meaningful commit messages. The standard format:

\`\`\`
<type>(<scope>): <description>

feat(auth): add JWT token validation
fix(api): handle null response from payment service
docs(readme): update deployment instructions
chore(deps): upgrade to Node.js 20
\`\`\`

Types: \`feat\`, \`fix\`, \`docs\`, \`style\`, \`refactor\`, \`test\`, \`chore\`

## Branching Strategies

### Git Flow (classic)
\`\`\`
main ─────────────────────────── (production)
  └── develop ──────────────────── (integration)
        └── feature/login ──────── (feature work)
        └── hotfix/payment-bug ─── (urgent fixes)
\`\`\`

### Trunk-Based Development (modern)
\`\`\`
main ─────────────────────────── (everyone commits here)
  └── feature/* (short-lived, <1 day)
\`\`\`

For DevOps teams doing multiple deploys per day, **trunk-based development** is preferred.`,
      },
      {
        id: "github-for-devops",
        slug: "github-for-devops",
        title: "GitHub for DevOps Teams",
        description: "Pull requests, branch protection, Actions, and GitHub as your DevOps hub.",
        week: 3,
        readTime: 9,
        xp: 75,
        tags: ["github", "pull-requests", "code-review"],
        content: `# GitHub for DevOps Teams

GitHub is not just a code host — it's your DevOps command center.

## Pull Requests Done Right

A good PR is **small, focused, and reviewable in 20 minutes**. Large PRs get rubber-stamped.

### PR Template

\`\`\`markdown
## What does this PR do?
Brief description of the change.

## Why?
The motivation — link to the issue or ticket.

## How to test
1. Step-by-step testing instructions
2. Expected outcome

## Checklist
- [ ] Tests added/updated
- [ ] Documentation updated
- [ ] No secrets committed
\`\`\`

## Branch Protection Rules

Always protect your \`main\` branch:

\`\`\`
✅ Require pull request before merging
✅ Require at least 1 approval
✅ Require status checks to pass (CI)
✅ Require branches to be up to date
✅ Do not allow force pushes
✅ Restrict who can push to main
\`\`\`

## GitHub Actions Preview

GitHub Actions is your built-in CI/CD. A minimal pipeline:

\`\`\`yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm test
      - run: npm run build
\`\`\`

## Code Review Culture

The goal of code review is **knowledge transfer and quality**, not gatekeeping.

**As a reviewer:**
- Review the code, not the person
- Ask questions, don't just command changes
- Approve when it's good enough — perfect is the enemy of shipped

**As an author:**
- Keep PRs small
- Write a clear description
- Respond to all comments`,
      },
    ],
  },
  {
    id: "linux-devops",
    title: "Linux for DevOps",
    icon: "🖥️",
    color: "#FFB800",
    articles: [
      {
        id: "linux-essentials",
        slug: "linux-essentials",
        title: "Linux Essentials",
        description: "The shell commands, file system, and permissions every DevOps engineer lives by.",
        week: 4,
        readTime: 12,
        xp: 75,
        tags: ["linux", "shell", "fundamentals"],
        content: `# Linux Essentials

Every server, container, and cloud VM runs Linux. Mastering the shell is non-negotiable for DevOps.

## The File System

\`\`\`
/
├── bin/        # Essential binaries (ls, cp, mv)
├── etc/        # System configuration files
├── home/       # User home directories
├── opt/        # Optional/third-party software
├── tmp/        # Temporary files (cleared on reboot)
├── usr/        # User programs
│   └── local/  # Locally installed software
└── var/        # Variable data (logs, databases)
    └── log/    # System and application logs
\`\`\`

## Daily Shell Commands

\`\`\`bash
# Navigation
ls -lah          # List files (long, all, human-readable)
cd /var/log      # Change directory
pwd              # Print working directory
find . -name "*.log" -mtime -7  # Files modified in last 7 days

# File operations
cp -r src/ dest/   # Copy recursively
mv old.txt new.txt # Move/rename
rm -rf dir/        # Remove directory (careful!)
chmod 755 script.sh
chown user:group file.txt

# Viewing files
cat /etc/nginx/nginx.conf
less /var/log/syslog     # Paginate large files
tail -f /var/log/app.log # Follow log in real-time
head -50 /var/log/app.log

# Search
grep -r "ERROR" /var/log/
grep -n "OutOfMemory" app.log
grep "ERROR" app.log | wc -l
\`\`\`

## Permissions

\`\`\`
-rwxr-xr-- 1 user group 4096 Jan 1 00:00 script.sh
 |||||||||||
 |└──┬──┘└──┬──┘└──┬──┘
 |  owner  group  others
 └─ file type (- file, d directory, l link)

r = read (4), w = write (2), x = execute (1)
755 = rwxr-xr-x = owner: all, group/others: read+execute
644 = rw-r--r-- = owner: read+write, others: read only
600 = rw------- = owner only (private key files)
\`\`\`

## Process Management

\`\`\`bash
ps aux                  # All running processes
ps aux | grep nginx     # Find specific process
kill -9 <pid>           # Force kill
htop                    # Interactive process viewer
jobs                    # List background jobs
nohup ./script.sh &     # Run in background, keep after logout
\`\`\`

## systemd Services

\`\`\`bash
systemctl start nginx
systemctl stop nginx
systemctl restart nginx
systemctl status nginx
systemctl enable nginx   # Start on boot
systemctl disable nginx

journalctl -u nginx -f   # Follow nginx logs via journald
journalctl -n 100        # Last 100 log lines
\`\`\``,
      },
    ],
  },
  {
    id: "cicd-pipelines",
    title: "CI/CD Pipelines",
    icon: "⚙️",
    color: "#9D4EDD",
    articles: [
      {
        id: "cicd-fundamentals",
        slug: "cicd-fundamentals",
        title: "CI/CD Fundamentals",
        description: "What is continuous integration and delivery, and how to build your first pipeline.",
        week: 5,
        readTime: 10,
        xp: 100,
        tags: ["ci/cd", "automation", "pipelines"],
        content: `# CI/CD Fundamentals

Continuous Integration and Continuous Delivery/Deployment is the backbone of DevOps. It transforms "deploy day" from a scary event into a non-event.

## Continuous Integration (CI)

**CI** = automatically build and test every code change.

### The CI Contract

Every developer agrees to:
1. Commit to main (or a short-lived branch) at least daily
2. Never break the build
3. Fix broken builds immediately — it's the top priority

### A Production-Grade CI Pipeline

\`\`\`yaml
# GitHub Actions
name: CI Pipeline
on:
  push:
    branches: [main, 'feature/*']
  pull_request:
    branches: [main]

jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Lint
        run: npm run lint

      - name: Type check
        run: npm run type-check

      - name: Unit tests
        run: npm test -- --coverage

      - name: Build
        run: npm run build

      - name: Security audit
        run: npm audit --audit-level=high

  docker:
    needs: quality
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Build Docker image
        run: docker build -t myapp:${'${'}{ github.sha }} .

      - name: Scan for vulnerabilities
        uses: aquasecurity/trivy-action@master
        with:
          image-ref: myapp:${'${'}{ github.sha }}
\`\`\`

## Continuous Delivery vs Deployment

| | Continuous Delivery | Continuous Deployment |
|--|--|--|
| Definition | Every build is **ready** to deploy | Every build is **automatically** deployed |
| Human step | Manual approval to prod | No human approval needed |
| Risk | Lower — human gate | Higher — requires great test coverage |
| Speed | Fast | Fastest |

## CD Pipeline Example

\`\`\`yaml
deploy:
  needs: docker
  environment:
    name: production
    url: https://myapp.com
  steps:
    - name: Deploy to Kubernetes
      run: |
        kubectl set image deployment/myapp \\
          myapp=myapp:${'${'}{ github.sha }}
        kubectl rollout status deployment/myapp
\`\`\``,
      },
    ],
  },
  {
    id: "containers",
    title: "Docker & Containers",
    icon: "🐳",
    color: "#0DB7ED",
    articles: [
      {
        id: "docker-fundamentals",
        slug: "docker-fundamentals",
        title: "Docker Fundamentals",
        description: "Build, ship, and run any application in a container. The foundation of cloud-native DevOps.",
        week: 6,
        readTime: 12,
        xp: 100,
        tags: ["docker", "containers", "fundamentals"],
        content: `# Docker Fundamentals

Docker solved the "works on my machine" problem forever. A container packages your app + all its dependencies into a single portable unit.

## Container vs Virtual Machine

\`\`\`
Virtual Machine:          Container:
┌──────────────┐          ┌──────────────┐
│   App A      │          │   App A      │
│   Binaries   │          │   Binaries   │
│   Guest OS   │          └──────────────┘
│   Hypervisor │          ┌──────────────┐
│   Host OS    │          │   App B      │
└──────────────┘          │   Binaries   │
                          └──────────────┘
  Heavy (~1GB+)           │  Container   │
  Slow to start (mins)    │  Runtime     │
  Strong isolation        │  Host OS     │
                          └──────────────┘
                            Light (~50MB)
                            Fast (seconds)
                            Process isolation
\`\`\`

## Writing a Dockerfile

\`\`\`dockerfile
# Multi-stage build for Node.js
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Security: don't run as root
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs
USER nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

EXPOSE 3000
CMD ["npm", "start"]
\`\`\`

## Essential Docker Commands

\`\`\`bash
# Build
docker build -t myapp:1.0 .
docker build -t myapp:latest --no-cache .

# Run
docker run -p 3000:3000 myapp:latest
docker run -d --name myapp -p 3000:3000 myapp:latest
docker run -e DATABASE_URL=postgres://... myapp:latest

# Debug
docker ps                    # Running containers
docker ps -a                 # All containers
docker logs myapp -f         # Follow logs
docker exec -it myapp sh     # Shell into container
docker stats                 # Resource usage

# Cleanup
docker stop myapp
docker rm myapp
docker rmi myapp:latest
docker system prune -af      # Remove everything unused
\`\`\`

## Docker Compose

\`\`\`yaml
# docker-compose.yml
version: '3.9'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgres://user:pass@db:5432/myapp
    depends_on:
      db:
        condition: service_healthy

  db:
    image: postgres:16-alpine
    volumes:
      - pgdata:/var/lib/postgresql/data
    environment:
      POSTGRES_PASSWORD: pass
      POSTGRES_USER: user
      POSTGRES_DB: myapp
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U user"]
      interval: 5s
      retries: 5

volumes:
  pgdata:
\`\`\``,
      },
    ],
  },
  {
    id: "kubernetes",
    title: "Kubernetes",
    icon: "⚡",
    color: "#326CE5",
    articles: [
      {
        id: "kubernetes-fundamentals",
        slug: "kubernetes-fundamentals",
        title: "Kubernetes Fundamentals",
        description: "Orchestrate containers at scale. Pods, deployments, services, and self-healing.",
        week: 7,
        readTime: 14,
        xp: 125,
        tags: ["kubernetes", "k8s", "orchestration"],
        content: `# Kubernetes Fundamentals

Kubernetes (K8s) is the operating system of the cloud. It runs your containers at scale, heals them when they crash, and scales them when traffic spikes.

## Core Concepts

### Pod
The smallest deployable unit. Usually one container.

\`\`\`yaml
apiVersion: v1
kind: Pod
metadata:
  name: myapp
spec:
  containers:
  - name: myapp
    image: myapp:1.0
    ports:
    - containerPort: 3000
    resources:
      requests:
        memory: "64Mi"
        cpu: "250m"
      limits:
        memory: "128Mi"
        cpu: "500m"
\`\`\`

### Deployment
Manages a set of identical Pods. Handles rolling updates and rollbacks.

\`\`\`yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: myapp
spec:
  replicas: 3
  selector:
    matchLabels:
      app: myapp
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app: myapp
    spec:
      containers:
      - name: myapp
        image: myapp:1.0
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 30
        readinessProbe:
          httpGet:
            path: /ready
            port: 3000
\`\`\`

### Service
Exposes pods — provides a stable DNS name and load balancing.

\`\`\`yaml
apiVersion: v1
kind: Service
metadata:
  name: myapp
spec:
  selector:
    app: myapp
  ports:
  - port: 80
    targetPort: 3000
  type: ClusterIP  # or LoadBalancer for public access
\`\`\`

## Essential kubectl Commands

\`\`\`bash
# Get resources
kubectl get pods
kubectl get deployments
kubectl get services
kubectl get nodes

# Debug
kubectl describe pod myapp-7d4b9c-xkz2p
kubectl logs myapp-7d4b9c-xkz2p -f
kubectl exec -it myapp-7d4b9c-xkz2p -- sh

# Apply and manage
kubectl apply -f deployment.yaml
kubectl rollout status deployment/myapp
kubectl rollout undo deployment/myapp  # Rollback!
kubectl scale deployment myapp --replicas=5

# Port forwarding (local dev)
kubectl port-forward pod/myapp-7d4b9c-xkz2p 3000:3000
\`\`\``,
      },
    ],
  },
  // The next three modules are filled from src/data/lessons/* (EXTRA below).
  { id: "terraform", title: "Terraform & IaC", icon: "🧱", color: "#7B42BC", articles: [] },
  { id: "azure", title: "Azure Cloud", icon: "☁️", color: "#0078D4", articles: [] },
  { id: "azure-devops", title: "Azure DevOps CI/CD", icon: "🚀", color: "#0078D4", articles: [] },
  {
    id: "gitops",
    title: "GitOps",
    icon: "🔄",
    color: "#00E88F",
    articles: [
      {
        id: "gitops-introduction",
        slug: "gitops-introduction",
        title: "Introduction to GitOps",
        description: "Git as the single source of truth for infrastructure. Declarative, versioned, automatically applied.",
        week: 9,
        readTime: 10,
        xp: 125,
        tags: ["gitops", "argocd", "flux", "kubernetes"],
        content: `# Introduction to GitOps

GitOps is the evolution of DevOps: use Git as the **single source of truth** for both application code and infrastructure configuration.

## The GitOps Principle

> "The desired state of your system is fully described in Git. Any deviation from that state is automatically corrected."

### Traditional CD (Push-based)
\`\`\`
Developer → Git commit → CI builds → Script pushes to cluster
                                     (CI has cluster access!)
\`\`\`

### GitOps (Pull-based)
\`\`\`
Developer → Git commit → CI builds image → Gitops operator
                                           pulls from Git
                                           and applies to cluster
                                     (Cluster has Git access, not vice versa!)
\`\`\`

## Why GitOps?

1. **Security**: No external CI access to your cluster
2. **Auditability**: Every change is a Git commit — full audit trail
3. **Recovery**: Roll back any change with \`git revert\`
4. **Consistency**: Drift is auto-corrected
5. **Developer experience**: "Make a PR to deploy"

## GitOps Operators

### Argo CD

\`\`\`yaml
# Application manifest
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: myapp
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/myorg/myapp-config
    targetRevision: HEAD
    path: k8s/production
  destination:
    server: https://kubernetes.default.svc
    namespace: production
  syncPolicy:
    automated:
      prune: true        # Delete resources removed from Git
      selfHeal: true     # Fix manual changes automatically
    syncOptions:
    - CreateNamespace=true
\`\`\`

### The GitOps Repository Structure

\`\`\`
gitops-config/
├── apps/
│   ├── myapp/
│   │   ├── deployment.yaml
│   │   ├── service.yaml
│   │   └── ingress.yaml
│   └── database/
│       └── statefulset.yaml
├── infrastructure/
│   ├── nginx-ingress/
│   └── cert-manager/
└── environments/
    ├── staging/
    │   └── kustomization.yaml
    └── production/
        └── kustomization.yaml
\`\`\`

## GitOps Workflow

\`\`\`bash
# 1. CI builds and pushes image
docker push myregistry/myapp:abc123

# 2. CI updates the image tag in gitops repo
cd gitops-config
yq e '.spec.template.spec.containers[0].image = "myregistry/myapp:abc123"' \\
  -i apps/myapp/deployment.yaml
git commit -m "chore: bump myapp to abc123"
git push

# 3. Argo CD detects the change and syncs to cluster
# (automatic — no manual step!)
\`\`\``,
      },
      {
        id: "gitops-advanced",
        slug: "gitops-advanced",
        title: "Advanced GitOps Patterns",
        description: "Multi-cluster GitOps, progressive delivery with Argo Rollouts, and secrets management.",
        week: 10,
        readTime: 12,
        xp: 125,
        tags: ["gitops", "argocd", "progressive-delivery", "secrets"],
        content: `# Advanced GitOps Patterns

Once you have basic GitOps working, these patterns take it to production grade.

## Progressive Delivery with Argo Rollouts

Don't deploy to 100% of users at once. Use **canary releases**:

\`\`\`yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: myapp
spec:
  strategy:
    canary:
      steps:
      - setWeight: 10      # 10% of traffic to new version
      - pause: {duration: 10m}
      - analysis:
          templates:
          - templateName: success-rate
      - setWeight: 50      # 50% if analysis passes
      - pause: {duration: 10m}
      - setWeight: 100     # Full rollout

      canaryMetadata:
        labels:
          deployment: canary
      stableMetadata:
        labels:
          deployment: stable
\`\`\`

## Secrets Management in GitOps

**Never commit secrets to Git.** Options:

### Sealed Secrets
\`\`\`bash
# Encrypt a secret for your cluster
kubeseal --format yaml < my-secret.yaml > my-sealed-secret.yaml
# Now safe to commit!
git add my-sealed-secret.yaml
git commit -m "feat: add encrypted database credentials"
\`\`\`

### External Secrets Operator
\`\`\`yaml
apiVersion: external-secrets.io/v1beta1
kind: ExternalSecret
metadata:
  name: database-credentials
spec:
  refreshInterval: 1h
  secretStoreRef:
    name: aws-secrets-manager
    kind: ClusterSecretStore
  target:
    name: database-credentials
  data:
  - secretKey: DATABASE_URL
    remoteRef:
      key: production/database
      property: url
\`\`\`

## Multi-Cluster GitOps

\`\`\`
gitops-config/
├── clusters/
│   ├── staging/
│   │   └── applicationset.yaml
│   └── production/
│       └── applicationset.yaml
└── apps/
    └── myapp/
        ├── base/          # Shared config
        └── overlays/
            ├── staging/   # Staging overrides
            └── production/ # Production overrides
\`\`\``,
      },
    ],
  },
  // Filled from src/data/lessons/observability*.ts (EXTRA_OBSERVABILITY below).
  { id: "observability", title: "Observability: Grafana & Loki", icon: "📈", color: "#F46800", articles: [] },
  {
    id: "ai-devops",
    title: "AI-Powered DevOps",
    icon: "🤖",
    color: "#FF6B35",
    articles: [
      {
        id: "ai-in-devops",
        slug: "ai-in-devops",
        title: "AI in the DevOps Pipeline",
        description: "How AI is transforming CI/CD, incident response, code review, and operations.",
        week: 11,
        readTime: 11,
        xp: 150,
        tags: ["ai", "devops", "llm", "automation"],
        content: `# AI in the DevOps Pipeline

AI is not replacing DevOps engineers — it's supercharging them. Here's how the best teams are using AI in every phase of the pipeline.

## AI-Assisted Code Review

LLMs can review PRs for security issues, performance problems, and logic bugs before humans ever look.

\`\`\`yaml
# GitHub Actions with AI review
- name: AI Code Review
  uses: anthropics/claude-code-review@v1
  with:
    model: claude-opus-4-5
    focus: "security,performance,maintainability"
    post_comments: true
\`\`\`

### What AI catches that humans miss:
- SQL injection in edge cases
- Race conditions in async code
- Hardcoded credentials in comments
- Performance anti-patterns (N+1 queries)

## AI-Powered Incident Response

The mean time to resolution (MTTR) is the most important reliability metric. AI can cut it dramatically.

### Automated Root Cause Analysis

\`\`\`python
# Pseudo-code for AI-powered incident analysis
def analyze_incident(alert):
    context = {
        "alert": alert,
        "recent_deployments": get_recent_deploys(hours=2),
        "error_logs": get_error_logs(minutes=30),
        "metrics": get_anomalous_metrics(),
        "runbooks": search_runbooks(alert.type)
    }

    response = claude.messages.create(
        model="claude-opus-4-5",
        messages=[{
            "role": "user",
            "content": f"Analyze this incident and suggest remediation: {context}"
        }]
    )

    return response  # Probable cause + step-by-step fix
\`\`\`

## AI for Log Analysis

\`\`\`bash
# Traditional: grep for errors
grep "ERROR" app.log | head -100

# AI-powered: understand what's happening
cat app.log | llm "Summarize the main errors,
  identify the root cause, and suggest fixes"
\`\`\`

## Intelligent Test Generation

\`\`\`javascript
// Copilot/Claude generates edge-case tests
// You write the function:
function calculateDiscount(price, userTier, coupon) { ... }

// AI generates tests you wouldn't think of:
test('handles 0 price with premium tier', ...)
test('applies coupon only once even if called twice', ...)
test('rounds to 2 decimal places correctly', ...)
test('throws for negative price', ...)
\`\`\`

## AI-Driven Capacity Planning

Traditional: "Let's add 20% more servers because traffic grew 20%"

AI-driven:
\`\`\`python
# Feed 6 months of metrics to an LLM
prediction = claude.predict_capacity(
    historical_metrics=metrics_df,
    upcoming_events=["Black Friday", "Product launch"],
    cost_constraints={"max_monthly_spend": 50000}
)
# Returns: recommended instance types,
#          auto-scaling policies,
#          projected costs
\`\`\`

## The AI-Native DevOps Stack (2025)

| Phase | AI Tool |
|-------|---------|
| Code | GitHub Copilot, Cursor, Claude |
| Review | AI PR review, automated security scan |
| Testing | AI test generation, visual regression |
| Deploy | AI anomaly detection, smart rollbacks |
| Operate | AI incident response, predictive scaling |
| Observe | AI log summarization, root cause analysis |`,
      },
      {
        id: "llmops",
        slug: "llmops",
        title: "LLMOps: DevOps for AI Systems",
        description: "Deploying and operating LLM-powered applications in production. Evals, versioning, and reliability.",
        week: 12,
        readTime: 13,
        xp: 150,
        tags: ["llmops", "mlops", "llm", "production-ai"],
        content: `# LLMOps: DevOps for AI Systems

Building an LLM app is easy. Running it reliably in production is hard. LLMOps applies DevOps principles to AI systems.

## The LLM Production Stack

\`\`\`
User Request
     ↓
[Gateway Layer]
  ├── Rate limiting
  ├── Auth
  └── Cost tracking
     ↓
[Prompt Management]
  ├── Versioned prompts
  ├── A/B testing
  └── Fallback strategies
     ↓
[LLM API]
  ├── Primary: Claude
  └── Fallback: GPT-4
     ↓
[Observability]
  ├── Latency tracking
  ├── Cost per request
  ├── Token usage
  └── Quality evaluation
\`\`\`

## Prompt Versioning

Treat prompts like code — version them, test them, deploy them.

\`\`\`python
# prompts/incident-analysis/v2.1.0.yaml
version: "2.1.0"
model: claude-opus-4-5
system: |
  You are an expert SRE analyzing production incidents.
  Provide: root cause, impact assessment, immediate remediation steps.
  Format your response as JSON.
user_template: |
  Incident alert: {alert_name}
  Severity: {severity}
  Affected service: {service}
  Error rate: {error_rate}
  Recent changes: {recent_deployments}
  Logs: {error_logs}
\`\`\`

## LLM Evaluation (Evals)

The equivalent of unit tests for AI — measure whether your LLM does what you want.

\`\`\`python
import anthropic

eval_cases = [
    {
        "input": "Critical: payment service 503 errors, 40% error rate",
        "expected_contains": ["payment", "503", "rollback"],
        "expected_severity": "critical"
    },
    # ... more test cases
]

def run_evals(prompt_version):
    results = []
    for case in eval_cases:
        response = claude.messages.create(
            model="claude-opus-4-5",
            system=load_prompt(prompt_version),
            messages=[{"role": "user", "content": case["input"]}]
        )
        score = evaluate_response(response, case)
        results.append(score)
    return sum(results) / len(results)

# Gate deployment: only deploy if eval score > 90%
if run_evals("v2.1.0") > 0.90:
    deploy_prompt("v2.1.0")
\`\`\`

## Cost and Latency Observability

\`\`\`python
# Instrument every LLM call
with tracer.start_as_current_span("llm.incident_analysis") as span:
    start = time.time()
    response = claude.messages.create(...)

    span.set_attribute("llm.model", "claude-opus-4-5")
    span.set_attribute("llm.input_tokens", response.usage.input_tokens)
    span.set_attribute("llm.output_tokens", response.usage.output_tokens)
    span.set_attribute("llm.cost_usd", calculate_cost(response.usage))
    span.set_attribute("llm.latency_ms", (time.time() - start) * 1000)
\`\`\`

## The LLMOps Maturity Model

| Level | Capability |
|-------|-----------|
| 0 | LLM calls hardcoded in app code |
| 1 | Prompts externalized, basic logging |
| 2 | Prompt versioning, eval suite, cost tracking |
| 3 | A/B testing prompts, automated regression testing |
| 4 | Full MLOps: auto-eval, auto-deploy, drift detection |`,
      },
    ],
  },
];

/** Lessons that slot in before/after a module's core episodes, keyed by section id. */
export type Extra = Record<string, { before?: Article[]; after?: Article[] }>;

// Plain-English lessons (src/data/lessons) slot in around each module's core episodes.
const PLAIN: Extra = {
  "devops-foundations": { before: [DEVOPS_PLAIN], after: [DAY_IN_LIFE] },
  "linux-devops": { after: [NETWORK_PLAIN] },
  "cicd-pipelines": { after: [PIPELINE_PLAIN, MONITORING_PLAIN] },
  "containers": { before: [DOCKER_PLAIN] },
  "kubernetes": { before: [K8S_PLAIN] },
};

// Order matters: earlier groups come first within a module.
const GROUPS: Extra[] = [PLAIN, EXTRA_GIT_LINUX, EXTRA_DOCKER_K8S, EXTRA_TERRAFORM_AZURE, EXTRA_ADO_ARGOCD, EXTRA_OBSERVABILITY, EXTRA_AI_DEVOPS];

export const CURRICULUM: Section[] = BASE.map((s) => ({
  ...s,
  articles: [
    ...GROUPS.flatMap((g) => g[s.id]?.before ?? []),
    ...s.articles,
    ...GROUPS.flatMap((g) => g[s.id]?.after ?? []),
  ],
})).filter((s) => s.articles.length > 0);

export function getAllArticles(): Article[] {
  return CURRICULUM.flatMap((s) => s.articles);
}

export function getArticleBySlug(slug: string): Article | undefined {
  return getAllArticles().find((a) => a.slug === slug);
}

export function getSectionByArticleSlug(slug: string): Section | undefined {
  return CURRICULUM.find((s) => s.articles.some((a) => a.slug === slug));
}
