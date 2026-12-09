import type { Article } from "@/data/curriculum";

// Module 09 · AI DevOps, the plain-English opener. Continues the Rocket Pizza story.

export const AI_DEVOPS_PLAIN: Article = {
  id: "ai-devops-plain-english",
  slug: "ai-devops-plain-english",
  title: "AI DevOps: What It Really Means",
  description: "Copilot, AIOps, predictive monitoring and ChatOps: where AI really helps a DevOps team, and where it doesn't.",
  week: 11,
  readTime: 14,
  xp: 125,
  tags: ["ai", "copilot", "aiops", "chatops", "plain-english"],
  content: `# AI DevOps: What It Really Means

You've built the whole machine: Git, Linux, Docker, Kubernetes, Terraform, Azure, pipelines and ArgoCD. This last module adds a helper that works alongside all of it: **AI**.

Think of AI as a very fast, very well-read junior colleague. It types quickly, it has read millions of examples, and it never gets tired at 3 a.m. But it sometimes sounds confident about things that are wrong. So you let it help, and **you** stay responsible.

> AI doesn't replace DevOps engineers. It gives each one more reach.

## Why AI DevOps? The New Era

At Rocket Pizza, Maya looks after dozens of services. Before AI, a lot of her day went on slow, repetitive work. Here's what changes:

| The old way | With AI helping |
|-------------|-----------------|
| Type every line of code and YAML by hand | AI drafts it, you review and fix it |
| Alert when CPU goes above a fixed number | Alert when something is unusual *for that time of day* |
| Read 10,000 log lines to find the cause | AI groups related errors and points at a likely cause |
| Fix things after they break | Get warned hours before they break |
| Repeat the same toil every week | Automate the toil, spend time on real problems |

Teams report big gains: faster coding with AI assistants, far fewer pager alerts once alerts are grouped, and quicker fixes during incidents. The exact numbers vary a lot between teams, so measure your own before and after.

**The mindset shift:** AI is not a magic "fix it" button. The engineers who do well are the ones who learn to *direct* AI: ask clearly, check the answer, and own the result.

## AI Across the Pipeline

AI isn't one extra step in the pipeline. It's a layer that can help at every step.

[[diagram:ai-pipeline-layer]]

| Stage | How AI helps at Rocket Pizza |
|-------|-----------------------------|
| Plan | Turns "customers want order tracking" into user stories with acceptance checks |
| Code | Suggests functions, tests, Dockerfiles and Kubernetes YAML |
| Build | Reads a failed build log and explains the cause in one paragraph |
| Deploy | Flags risky changes (a database migration on a Friday) and suggests a safer time |
| Operate | Spots unusual behaviour and can run a known fix, like restarting a stuck pod |
| Feedback | Writes the first draft of the incident summary and updates the runbook |

Notice the pattern: at every stage, AI turns **reacting** into **preparing**. You stop firefighting and start steering.

## AI-Assisted Coding with GitHub Copilot

**GitHub Copilot** is an AI pair programmer inside your editor (VS Code, JetBrains and others). As you type, it suggests the next line or a whole function. **Copilot Chat** lets you ask questions in everyday language.

Leo needs a small script that checks every Rocket Pizza service is healthy. He writes a clear comment and lets Copilot draft the rest:

\`\`\`python
# Check each Rocket Pizza service's /health URL.
# Print OK or FAIL for each one, and exit with code 1 if any failed.
import sys
import requests

SERVICES = {
    "menu": "https://menu.rocketpizza.example/health",
    "orders": "https://orders.rocketpizza.example/health",
}

def check_all() -> bool:
    all_ok = True
    for name, url in SERVICES.items():
        try:
            ok = requests.get(url, timeout=5).status_code == 200
        except requests.RequestException:
            ok = False
        print(f"{name}: {'OK' if ok else 'FAIL'}")
        all_ok = all_ok and ok
    return all_ok

if __name__ == "__main__":
    sys.exit(0 if check_all() else 1)
\`\`\`

Leo then **reads every line**. He notices Copilot's first draft had no \`timeout\`, so one hanging service would freeze the whole script. He adds \`timeout=5\` and the \`try/except\`. That's the job: Copilot drafts, Leo makes it right.

[[diagram:ai-copilot-loop]]

### The Copilot tools you'll use most

| Feature | What it does |
|---------|--------------|
| Inline suggestions | Grey "ghost text" as you type. **Tab** accepts, **Esc** dismisses |
| \`/explain\` | Explains the selected code in simple words. Great for learning |
| \`/tests\` | Drafts unit tests for the selected code |
| \`/fix\` | Suggests a fix for an error or a bug |
| \`/doc\` | Drafts comments and documentation |
| Copilot Chat | Ask anything: "write a Dockerfile for this FastAPI app" |

Newer versions can also review pull requests and work on small issues by themselves. The same rule applies: a human reviews before anything is merged.

### Getting good answers

- **Be specific.** "Write a function" gets a guess. "Write a Python function that returns the 3 most-ordered pizzas from this list of orders" gets something useful.
- **Give context.** Keep related files open. Copilot reads what's around your cursor.
- **Ask for small pieces.** One function at a time is easier to check than 300 lines.

### What not to trust

- **Security code** (logins, permissions, encryption). Check it twice, or ask a security-minded colleague.
- **Library names and versions.** AI sometimes invents packages that don't exist. Attackers register those fake names, so always check a package is real before installing it.
- **"It compiles" isn't "it works".** Run the tests every time.

## AIOps: Intelligent Operations

**AIOps** means "AI for IT operations". It uses machine learning on the data you already collect (metrics, logs, traces and events) to find problems faster.

| Capability | What it means |
|------------|------------------|
| Anomaly detection | Learns what "normal" looks like and flags anything odd |
| Noise reduction | Groups 500 alerts about one problem into one incident |
| Root-cause analysis | Links events across services to find where it really started |
| Predictive alerts | "The disk will be full in 3 hours", before it's full |
| Auto-remediation | Runs an approved fix: restart a pod, add a replica, roll back |
| Capacity planning | Spots growth trends so you add servers before you run out |

### A real night at Rocket Pizza

Saturday, 23:10. The orders database disk fills up. Within minutes, **every** service that talks to the database starts failing: menu, orders, payments, delivery tracking. Old-style monitoring sends Maya's phone 1,000 alerts in one night. She can't tell which one matters.

With AIOps, those alerts are grouped by time and by which services depend on which. Maya gets **one** incident: "Orders DB disk full. 14 services affected."

[[diagram:ai-aiops-funnel]]

**The biggest win from AIOps is usually noise reduction.** On-call engineers can sleep, and when the phone does ring, it's real.

One catch: **AIOps is only as good as your data.** The metrics, logs and dashboards you set up with Azure Monitor are exactly what it learns from. Missing data means missed problems.

## Predictive Monitoring

Ordinary monitoring says "something broke". Predictive monitoring says "something **is about to** break".

### Dynamic thresholds: learning what "normal" means

A fixed rule like "alert if CPU is over 80%" is too simple. Rocket Pizza is busy at 7 p.m. and quiet at 3 a.m. 70% CPU at dinner time is fine. 70% CPU at 3 a.m. means something strange is going on, maybe a runaway job or someone abusing the API.

Azure Monitor alerts can use **dynamic thresholds**: instead of one number, they learn each metric's normal daily and weekly pattern and alert when it leaves that pattern.

[[diagram:ai-dynamic-threshold]]

You can try the same idea yourself in **Log Analytics** with KQL (the query language from the Azure module):

\`\`\`kql
Perf
| where ObjectName == "K8SContainer" and CounterName == "cpuUsageNanoCores"
| make-series cpu = avg(CounterValue) on TimeGenerated from ago(14d) to now() step 1h
| extend (anomalies, score, baseline) = series_decompose_anomalies(cpu, 1.5)
| render anomalychart with (anomalycolumns=anomalies)
\`\`\`

| Line | What it means |
|------|---------------|
| \`Perf\` | Start from the performance data that Container insights collects from AKS |
| \`where ...\` | Keep only container CPU readings |
| \`make-series ... step 1h\` | Turn 14 days of readings into one value per hour |
| \`series_decompose_anomalies(cpu, 1.5)\` | Learn the normal daily pattern and mark hours that don't fit. Lower numbers flag more |
| \`render anomalychart\` | Draw the chart with the odd hours highlighted |

### Forecasting: seeing it coming

The same maths can look **forward**. At 21:00, the menu service's disk is only about half full, so no normal alert fires. But it's filling with logs faster than usual, and the forecast says it hits 100% at 03:10.

[[diagram:ai-predictive-chart]]

Maya gets the warning at 21:00, finds a debug setting someone forgot to turn off, fixes it, and goes to bed. Nobody gets woken up.

### The five steps of predictive monitoring

1. **Learn the baseline:** study weeks of data to learn what normal looks like, hour by hour.
2. **Spot anomalies:** flag values that don't fit the pattern, not just values above a fixed line.
3. **Forecast:** project the trend forward ("full in 3 hours").
4. **Alert smartly:** only tell people about real, actionable problems.
5. **Fix automatically (optional):** for well-understood problems, run an approved fix, like scaling up.

## ChatOps: Operations from Chat

**ChatOps** brings operations into the team chat (Slack or Microsoft Teams). A bot connected to your tools lets people ask questions and run approved actions right where the team is already talking. Add a language model, and people can ask in everyday language.

\`\`\`text
leo:    @bot is the menu service healthy in prod?
bot:    menu (prod): 3/3 pods ready, CPU 41%, 0 errors in the last hour.

leo:    @bot deploy menu v2.1 to staging
bot:    Deploying menu v2.1 to staging... synced and healthy (52s).

maya:   @bot why did last night's prod deploy fail?
bot:    The readiness probe timed out. /health took over 5s while the
        cache warmed up. Suggestion: set initialDelaySeconds to 20.
        (This is a suggestion. Check the logs before changing anything.)

leo:    @bot roll back menu in prod
bot:    Production change. Waiting for approval from @maya...
\`\`\`

[[diagram:ai-chatops-flow]]

| Benefit | Why it matters |
|---------|----------------|
| Shared view | Everyone sees what's happening in one channel |
| Faster | No switching between five dashboards |
| Built-in history | Every action is recorded in the chat, with who asked |
| Everyday language | You don't need to remember every command |
| Easier onboarding | New people learn operations by watching the channel |

### ChatOps guardrails

- **Reading is open, changing is limited.** Anyone can ask for status. Only certain roles can deploy.
- **Production needs a person to approve.** The bot asks, a human confirms.
- **The bot uses the same pipeline.** "@bot deploy" should trigger your normal pipeline or a Git change for ArgoCD, never a shortcut around it.
- **The bot's AI answers are suggestions.** "Why did it fail?" is a starting point, not proof.

## When AI Gets It Wrong: A Real Story

During an incident, Leo asks Copilot Chat how to free up disk space on a node. It confidently suggests a command that deletes **all** stopped containers and unused images, including the image for a rollback they might need.

Maya stops him: "Read it out loud first. What does it delete?" They pick a safer command that only removes images older than a week. The lesson: **AI answers sound sure even when they're risky.** In production, read every command before you run it.

## Try It Yourself

1. Install the GitHub Copilot extension in VS Code. There's a free plan.
2. In a new file, write the comment from the health-check example above and let Copilot draft the code.
3. Read every line. Is there a timeout? What happens if a service is down?
4. Select the function, run \`/tests\` in Copilot Chat, and run the tests with \`pytest\`.
5. Use \`/explain\` on a piece of the Kubernetes YAML from the earlier modules.
6. **Bonus:** in a Log Analytics workspace, run the KQL query above against your own AKS cluster.

## Key Takeaways

- AI is a **helper layer across the whole pipeline**, not one extra step.
- **Copilot** drafts code, tests and YAML. You read it, test it and own it.
- **AIOps** turns floods of alerts into a few real incidents with likely causes. It needs good data.
- **Predictive monitoring** learns normal patterns and warns you before things break.
- **ChatOps** puts operations in team chat, with open reading, limited changing and human approval for production.

Next: [build a real AI feature and an AI reviewer for Rocket Pizza](/learn/azure-openai-pipeline).`,
};
