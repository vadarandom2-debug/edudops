import type { Article } from "@/data/curriculum";

// Plain-English delivery lessons, continuing the Rocket Pizza story.

export const PIPELINE_PLAIN: Article = {
  id: "first-pipeline-plain-english",
  slug: "first-pipeline-plain-english",
  title: "Your First Pipeline, Line by Line",
  description: "A real GitHub Actions pipeline for Rocket Pizza, with every line explained.",
  week: 5,
  readTime: 10,
  xp: 100,
  tags: ["cicd", "github-actions", "plain-english"],
  content: `# Your First Pipeline, Line by Line

A **pipeline** is a robot that takes every code change, checks it and, if it's good, ships it. Think of it as a quality inspector plus a delivery truck that never gets tired and never skips a step.

In this lesson we'll read Rocket Pizza's real pipeline, one line at a time.

## What Happens When Leo Pushes Code

Leo fixes a bug in the menu page and pushes it to GitHub. Here's what happens next, automatically:

1. **Test:** the robot downloads the code and runs all the tests (about 3 minutes).
2. **Build:** it packages the app into a Docker image, a sealed box with everything the app needs (2 minutes).
3. **Deploy:** if the change is on the main branch, it ships the box to the live servers (2 minutes).

If any step fails, everything stops and Leo gets a message. Broken code never reaches customers.

[[diagram:delivery-pipeline]]

## The Whole Pipeline

This file lives in the repo at \`.github/workflows/ci.yml\`:

\`\`\`yaml
name: ci

on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm test

  build:
    needs: test
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - run: docker build -t ghcr.io/rocketpizza/menu:\${{ github.sha }} .
      - run: docker push ghcr.io/rocketpizza/menu:\${{ github.sha }}

  deploy:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production
    steps:
      - run: ./scripts/deploy.sh \${{ github.sha }}
\`\`\`

## What It All Means

| Line | What it means |
|------|---------------|
| \`on: push: branches: [main]\` | Run this whenever someone pushes to the main branch |
| \`pull_request:\` | Also run it on every pull request, so changes are checked **before** they're merged |
| \`jobs:\` | The list of big steps: test, build, deploy |
| \`runs-on: ubuntu-latest\` | Borrow a fresh Linux computer from GitHub for this job |
| \`actions/checkout@v4\` | Download the code onto that computer |
| \`setup-node\` with \`node-version: 22\` | Install Node.js version 22, the same version production uses |
| \`npm ci\` | Install the exact library versions from the lock file. Same result every time |
| \`npm test\` | Run all the tests. If one fails, the pipeline stops here |
| \`needs: test\` | Only start building if testing passed |
| \`permissions:\` | Give this job only the access it needs, nothing more |
| \`secrets.GITHUB_TOKEN\` | A password GitHub creates for this one run. It's never written in the code |
| \`github.sha\` | The unique ID of this commit, used as the image label so you always know what's running |
| \`if: github.ref == 'refs/heads/main'\` | Only deploy from main, never from a work-in-progress branch |
| \`environment: production\` | Use production's settings, and wait for approval if the team requires it |

## When It Goes Red: A Real Failure

One morning the pipeline fails on Leo's pull request:

\`\`\`
FAIL  src/price.test.js
  ✕ adds delivery fee to orders under €15
    Expected: 17.5
    Received: 15
\`\`\`

The test caught a real bug: Leo's change forgot the delivery fee. Without the pipeline, customers would have paid less and Rocket Pizza would have lost money on every small order. Leo fixes it, pushes again, and the pipeline goes green.

**This is the whole point.** The pipeline is cheaper and faster than finding bugs in production.

## Common Beginner Mistakes

- **Writing passwords in the YAML file.** Always use secrets.
- **Building different images for staging and production.** Build once, test that exact image, then ship that same image.
- **Using "latest" for everything.** Pin versions (\`@v4\`, \`node 22\`) so your build doesn't change overnight.
- **Ignoring a flaky test.** A test that fails "sometimes" trains people to ignore red. Fix it or remove it.
- **Deploying on Friday evening with nobody watching.** Ship when people are around to react.

## Try It Yourself

1. Create a free GitHub repo with a tiny Node or Python project.
2. Add the \`test\` job above (just the first job).
3. Push a change and open the **Actions** tab to watch it run.
4. Break a test on purpose, push, and see it go red. Then fix it.

## Key Takeaways

- A pipeline **tests, builds and deploys** every change automatically.
- Each job only starts if the one before it passed (\`needs:\`).
- Secrets stay out of code, versions are pinned, and production only deploys from main.

Practise in the [Robots at Work Actions lab](/labs/github-actions).`,
};

export const MONITORING_PLAIN: Article = {
  id: "monitoring-plain-english",
  slug: "monitoring-plain-english",
  title: "After the Deploy: Monitoring & Incidents",
  description: "Logs, metrics, alerts and a real Friday-night outage, explained without jargon.",
  week: 5,
  readTime: 9,
  xp: 100,
  tags: ["monitoring", "sre", "plain-english"],
  content: `# After the Deploy: Monitoring & Incidents

Shipping code is only half the job. The other half is knowing **right away** when something goes wrong, ideally before customers notice.

## Monitoring Is a Car Dashboard

When you drive, you don't open the engine every five minutes. You glance at the dashboard: speed, fuel, warning lights. Monitoring does the same for software.

| Tool | What it means | Rocket Pizza example |
|------|---------------|----------------------|
| Metrics | Numbers measured over time | Orders per minute, checkout time |
| Logs | A diary the app writes as it works | "Order 4812 paid, sent to kitchen" |
| Traces | Following one request through every service | One order: app → payments → kitchen, with the time spent at each step |
| Alerts | A smoke detector that wakes someone up | "Checkout failures above 2% for 5 minutes" |

## The Four Things Worth Watching

Google's SRE book calls these the **four golden signals**. In pizza terms:

1. **Latency:** how long does an order take to go through? (Target: under 1 second.)
2. **Traffic:** how many orders per minute? (Friday night is 10× Tuesday morning.)
3. **Errors:** how many orders fail?
4. **Saturation:** how full is the system, like ovens running at 95%? (CPU, memory, disk, database connections.)

If you only watch these four, you'll catch most problems.

[[diagram:delivery-golden-signals]]

## A Real Incident: Friday, 7:42 p.m.

The busiest hour of the week. Here's what happened, minute by minute:

| Time | What happened |
|------|---------------|
| 19:30 | A new version of the payment service is deployed |
| 19:42 | Alert: payment errors at 8% (normal is under 0.5%) |
| 19:43 | Maya acknowledges the alert and opens the incident channel |
| 19:45 | The dashboard shows errors started right after the 19:30 deploy |
| 19:46 | Decision: roll back first, investigate later |
| 19:48 | Rollback finished; errors drop back to 0.3% |
| 19:55 | Maya posts an update: "Fixed. About 300 orders failed between 19:31 and 19:48." |
| Monday | A blameless postmortem |

The rollback took one command:

\`\`\`bash
kubectl rollout undo deployment/payments
\`\`\`

The cause, found on Monday: the new version had a shorter timeout when talking to the card provider. On a quiet test system it was fine; under Friday traffic, the card provider was slower and payments timed out.

## The Blameless Postmortem

"Blameless" doesn't mean nobody is responsible. It means asking **"what let this happen?"** instead of **"who did this?"** People who fear blame hide mistakes; people who feel safe report them early.

Rocket Pizza's postmortem, in five lines:

- **Impact:** about 300 failed payments over 17 minutes on Friday evening.
- **Cause:** a timeout was set too short for peak traffic.
- **What went well:** the alert fired within 12 minutes and the rollback took 2.
- **What went badly:** tests never ran under realistic load.
- **Actions:** add a load test to the pipeline (owner: Leo, by next Friday); release payment changes to 5% of users first (owner: Maya).

## SLOs: Agreeing What "Good Enough" Means

No system is perfect 100% of the time. An **SLO** (service level objective) is a promise the team makes to itself, for example:

> 99.9% of orders go through successfully in under 2 seconds, measured over 30 days.

99.9% sounds like "almost always", and it is: it allows about **43 minutes** of bad service per month. That allowance is called the **error budget**.

- Budget left? Ship new features with confidence.
- Budget used up? Slow down and spend time on reliability.

It turns endless arguments ("is it stable enough?") into a simple number everyone can see.

## Good Alerts vs Bad Alerts

| Bad alert | Better alert |
|-----------|--------------|
| CPU above 80% (might be totally fine) | Checkout taking over 2 seconds for 5 minutes |
| Fires 30 times a night | Fires only when a customer is actually affected |
| "Something is wrong" | Says what's broken and links to a runbook with the first steps |

Rule of thumb: if an alert wakes someone up, it must be **urgent, real and fixable**.

## Key Takeaways

- Watch **latency, traffic, errors and saturation**.
- In an incident: **mitigate first** (roll back), find the cause later.
- Postmortems are blameless, short, and end with owned actions.
- An SLO plus an error budget tells you when to ship and when to fix.`,
};

export const DOCKER_PLAIN: Article = {
  id: "docker-plain-english",
  slug: "docker-plain-english",
  title: "Docker: Why Containers Exist",
  description: "Why \"it works on my machine\" stops being a problem, with a real Dockerfile explained line by line.",
  week: 6,
  readTime: 9,
  xp: 100,
  tags: ["docker", "containers", "plain-english"],
  content: `# Docker: Why Containers Exist

## The Problem: "It Works on My Machine"

Leo builds the new menu service on his laptop. It works perfectly. Maya puts it on the server and it crashes immediately.

Why? Leo's laptop has **Node.js 22**, but the server has **Node.js 18**. A tiny difference, a total failure. Multiply that by libraries, settings and operating systems, and you see why shipping software used to be painful.

## The Fix: Pack Everything in a Box

A **container** is like a lunchbox. Instead of sending just the sandwich (your code), you send the sandwich, the sauce, the napkin and the fork (the right Node version, the libraries, the settings), all sealed in one box. Wherever you open it, everything is there.

Two words to know:

- **Image:** the packed lunchbox, sealed and ready. It never changes once it's built.
- **Container:** an image that's running, someone actually eating the lunch.

One image can start as many containers as you like, like printing many copies of the same lunch.

## Containers vs Virtual Machines

| | Virtual machine | Container |
|--|-----------------|-----------|
| What it is | A whole pretend computer, with its own operating system | Just your app and what it needs, sharing the host's system |
| Size | Gigabytes | Often tens of megabytes |
| Start-up time | Minutes | About a second |
| Analogy | Renting a whole house | Renting a room with a lock on the door |

[[diagram:docker-vm-vs-container]]

## A Real Dockerfile, Line by Line

This is Rocket Pizza's menu service. The file is called \`Dockerfile\` and sits next to the code:

\`\`\`dockerfile
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
USER node
EXPOSE 8080
CMD ["node", "server.js"]
\`\`\`

| Line | What it means |
|------|------------------|
| \`FROM node:22-slim\` | Start from a small, ready-made box that already has Node.js 22 |
| \`WORKDIR /app\` | Work inside a folder called /app |
| \`COPY package.json ...\` | Copy in the shopping list of libraries first |
| \`RUN npm ci --omit=dev\` | Install exactly those libraries, skipping ones only needed for development |
| \`COPY . .\` | Now copy in the rest of the code |
| \`USER node\` | Run as a normal user, not the all-powerful root. Safer if someone breaks in |
| \`EXPOSE 8080\` | Note that the app listens on port 8080 |
| \`CMD [...]\` | The command that starts the app when the box is opened |

**Why copy the library list before the code?** Docker remembers each step. If only the code changed, it reuses the already-installed libraries, and the build takes seconds instead of minutes.

## Using It

\`\`\`bash
docker build -t rocketpizza/menu:1.0 .      # pack the lunchbox
docker run -d -p 8080:8080 --name menu rocketpizza/menu:1.0   # open it and run it
docker ps                                  # what's running?
docker logs -f menu                        # read the app's diary
docker stop menu                           # stop it
\`\`\`

\`-p 8080:8080\` connects port 8080 on your computer to port 8080 inside the box, so you can open http://localhost:8080 in your browser.

## Running the App and a Database Together

The menu service needs a database. **Docker Compose** starts several containers together, described in one file:

\`\`\`yaml
services:
  menu:
    build: .
    ports: ["8080:8080"]
    environment:
      DATABASE_URL: postgres://pizza:secret@db:5432/menu
    depends_on: [db]
  db:
    image: postgres:17
    environment:
      POSTGRES_USER: pizza
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: menu
    volumes: ["dbdata:/var/lib/postgresql/data"]
volumes:
  dbdata:
\`\`\`

One command, \`docker compose up\`, and any new developer has the whole system running in a minute. Notice the app reaches the database at the name \`db\`: Compose gives each service a name the others can use. (The password here is fine for a laptop, never for production.)

## Common Mistakes

- **Putting passwords in the image.** Anyone with the image can read them. Pass them in when the container starts.
- **Huge images.** Use slim base images, and a \`.dockerignore\` file so you don't copy in junk like \`node_modules\` or \`.git\`.
- **Saving data inside the container.** When it's deleted, the data is gone. Use a **volume**, like \`dbdata\` above.
- **Always using the "latest" tag.** You never know what you'll get. Use clear version numbers.

## Key Takeaways

- A container packs your app **and everything it needs**, so it runs the same everywhere.
- An **image** is the sealed box; a **container** is that box running.
- A Dockerfile is just a recipe, read top to bottom.
- Use Compose to run several containers together on your laptop.`,
};

export const K8S_PLAIN: Article = {
  id: "kubernetes-plain-english",
  slug: "kubernetes-plain-english",
  title: "Kubernetes: Containers at Scale",
  description: "The restaurant manager that keeps your app running: self-healing, scaling and updates, with real commands.",
  week: 7,
  readTime: 11,
  xp: 125,
  tags: ["kubernetes", "containers", "plain-english"],
  content: `# Kubernetes: Containers at Scale

Docker puts your app in a box. But Rocket Pizza now has 12 boxes running on 5 servers. Who decides where each box runs? Who restarts a box that crashes at 3 a.m.? Who adds more boxes when Friday-night orders spike?

That's **Kubernetes** (often written **K8s**, because there are 8 letters between the K and the s).

## Kubernetes Is a Restaurant Manager

Imagine a manager with one simple rule: **"Make reality match the plan."**

- The plan says: three cooks at the pizza station.
- A cook goes home sick, so only two are left.
- The manager notices within seconds and calls in a replacement.

You never tell Kubernetes **how** to do things step by step. You tell it **what you want**, and it keeps checking and fixing until reality matches. This is called **desired state**.

[[diagram:k8s-desired-state]]

## The Words, Translated

| Kubernetes word | What it means | In the restaurant |
|-----------------|---------------|-------------------|
| Cluster | All the machines Kubernetes manages | The whole restaurant |
| Node | One machine (server) | One kitchen |
| Pod | One running copy of your app (one or more containers) | One cook at a station |
| Deployment | The plan: which app, which version, how many copies | The staffing plan: "3 pizza cooks" |
| Service | One stable address in front of all the copies | The front counter phone number, whichever cook answers |
| Ingress | The front door from the internet | The street entrance with the sign |

## A Real Example: Running the Menu Service

This file tells Kubernetes what Rocket Pizza wants:

\`\`\`yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: menu
spec:
  replicas: 3
  selector:
    matchLabels: { app: menu }
  template:
    metadata:
      labels: { app: menu }
    spec:
      containers:
        - name: menu
          image: ghcr.io/rocketpizza/menu:1.4.2
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /health, port: 8080 }
\`\`\`

Simply put:

- **replicas: 3** · always keep 3 copies running.
- **image** · run this exact version of the menu box.
- **requests** · each copy needs about a tenth of a CPU and 128 MB of memory, so Kubernetes finds a node with room.
- **limits** · never let one copy use more than 256 MB. A memory leak can't take down the whole node.
- **readinessProbe** · only send customers to a copy once \`/health\` says it's ready.

Apply it and check:

\`\`\`bash
kubectl apply -f menu.yaml
kubectl get pods
\`\`\`

\`\`\`
NAME                    READY   STATUS    RESTARTS   AGE
menu-7d9f8c6b5-2xkqp    1/1     Running   0          20s
menu-7d9f8c6b5-8hj4n    1/1     Running   0          20s
menu-7d9f8c6b5-wq7zt    1/1     Running   0          20s
\`\`\`

## Watch It Heal Itself

Let's be the sick cook. Delete one copy on purpose:

\`\`\`bash
kubectl delete pod menu-7d9f8c6b5-2xkqp
kubectl get pods
\`\`\`

Within seconds there are three again, one of them brand new. Nobody was paged. The same happens if a whole server dies: Kubernetes moves its pods to the other nodes.

## Friday Night: Scaling Up

Orders triple at 7 p.m. You can add copies by hand:

\`\`\`bash
kubectl scale deployment menu --replicas=10
\`\`\`

Or let Kubernetes do it automatically with a **HorizontalPodAutoscaler**: "keep average CPU around 60%, with between 3 and 20 copies". It adds cooks during the rush and sends them home afterwards, which saves money.

## Updating Without Downtime

Version 1.4.3 is ready. Change the image and Kubernetes does a **rolling update**: it starts a new copy, waits until it's ready, then removes an old one, one at a time. Customers never see the site go down.

\`\`\`bash
kubectl set image deployment/menu menu=ghcr.io/rocketpizza/menu:1.4.3
kubectl rollout status deployment/menu     # watch it happen
kubectl rollout undo deployment/menu       # the undo button, if something's wrong
\`\`\`

## When Things Go Wrong

| Status you see | What it usually means | First thing to try |
|----------------|----------------------|--------------------|
| Pending | No node has room, or a rule blocks it | \`kubectl describe pod NAME\` and read Events |
| ImagePullBackOff | Wrong image name or tag, or no permission to the registry | Check the image name and tag carefully |
| CrashLoopBackOff | The app starts, crashes and restarts over and over | \`kubectl logs NAME --previous\` |
| OOMKilled | The app used more memory than its limit | Fix the leak or raise the limit |

## Do You Even Need Kubernetes?

Honest answer: not always. If you have one small app and a small team, a simpler platform (a managed container service or a single server) may be easier. Kubernetes shines when you have **many services, many copies and traffic that changes a lot**. That's why most large companies use it.

## Key Takeaways

- Kubernetes keeps reality matching your plan: **desired state**.
- Pods are copies of your app; a Deployment says how many; a Service gives them one address.
- It heals itself, scales up and down, and updates with no downtime.
- When stuck, \`kubectl describe\` and \`kubectl logs\` answer most questions.`,
};
