import type { Article } from "@/data/curriculum";

// Observability module, part 3: Grafana dashboards, alerts and SLOs on top of the Loki example.

export const OBS_GRAFANA: Article = {
  id: "grafana-dashboards-alerts",
  slug: "grafana-dashboards-alerts",
  title: "Grafana: Dashboards and Alerts That Matter",
  description: "Build a golden-signals dashboard from Loki logs, keep it in Git, write alerts that wake people only when customers hurt, and use SLOs and error budgets.",
  week: 11,
  readTime: 14,
  xp: 150,
  tags: ["observability", "grafana", "alerting", "slo", "loki"],
  content: `# Grafana: Dashboards and Alerts That Matter

Rocket Pizza's first Grafana had 41 dashboards. Nobody knew which one to open. The pager went off 60 times a week, mostly for things like "CPU above 80% for 1 minute", which fixed themselves. After a month, the on-call engineers muted the channel. Then a real outage happened and nobody saw it.

More graphs and more alerts didn't help. **Fewer, better ones** did. This episode builds them, on top of the Loki stack from the last episode.

## Grafana in Five Words

| Thing | What it is |
|---|---|
| **Data source** | a connection to a store: Loki, Prometheus, Tempo, Azure Monitor, Postgres… |
| **Explore** | a scratchpad for running queries during an incident |
| **Dashboard** | a page of panels for one service or one question |
| **Panel** | one graph, number or table, powered by one or more queries |
| **Alert rule** | a query plus a condition that's checked every minute |

Grafana stores none of your data. Every panel runs its query live against the data source.

## Example: A Golden-Signals Dashboard From Logs

One dashboard per service, four panels, the four golden signals. Here's the Rocket Pizza **orders** dashboard, using only Loki (the fake app from the last episode works as-is):

[[diagram:grafana-dashboard]]

| Panel | Type | LogQL query |
|---|---|---|
| **Traffic** (orders/s) | Time series | \`sum(rate({app="$app"}[1m]))\` |
| **Errors** (% failing) | Stat, red above 2% | \`sum(rate({app="$app", level="error"}[5m])) / sum(rate({app="$app"}[5m]))\` |
| **Latency** (p95 ms) | Time series | p95 of the \`duration_ms\` field (query below) |
| **Latest errors** | Logs | the newest error lines, reshaped (query below) |

The two queries with pipes in them:

\`\`\`logql
# Latency: p95 checkout time
quantile_over_time(0.95, {app="$app"} | json | unwrap duration_ms [5m]) by (app)

# Latest errors: one short line per failed order
{app="$app", level="error"} | json | line_format "{{.order}} {{.msg}}"
\`\`\`

Step by step in Grafana:

1. **Dashboards → New → Add visualization**, pick **Loki**.
2. Paste the Traffic query, set the title, **Back to dashboard**. Repeat for the others.
3. For Errors, choose the **Stat** visualization, set **Unit → Percent (0.0-1.0)** and a red **threshold at 0.02**.
4. Add a **variable**: Dashboard settings → Variables → New, type **Query**, data source Loki, query type **Label values**, label \`app\`. Now \`$app\` is a dropdown, and one dashboard works for orders, payments and menu.
5. **Save.**

Rule of thumb: the four golden signals at the top, then anything specific to that service underneath. If a panel never helped anyone during an incident, delete it.

## Dashboards as Code

Clicking dashboards together is fine for learning. In a team, dashboards live **in Git**, like everything else in DevOps. Grafana can load them from files on startup (this is called **provisioning**).

Export the dashboard (Share → Export → Save to file), save it as \`dashboards/orders.json\`, and add a second provisioning file:

\`\`\`yaml
# grafana/dashboards.yaml
apiVersion: 1
providers:
  - name: rocket-pizza
    folder: Rocket Pizza
    type: file
    options:
      path: /var/lib/grafana/dashboards     # mount ./dashboards here
\`\`\`

A minimal dashboard file looks like this. Give the Loki data source a fixed \`uid: loki\` in \`datasources.yaml\` so the JSON can point at it:

\`\`\`json
{
  "title": "Rocket Pizza · orders",
  "schemaVersion": 39,
  "panels": [
    {
      "type": "timeseries",
      "title": "Traffic (orders/s)",
      "gridPos": { "x": 0, "y": 0, "w": 12, "h": 8 },
      "datasource": { "type": "loki", "uid": "loki" },
      "targets": [{ "refId": "A", "expr": "sum(rate({app=\\"orders\\"}[1m]))" }]
    }
  ]
}
\`\`\`

Now a dashboard change is a pull request: reviewed, versioned, and easy to roll back. Larger teams generate these files with Terraform's Grafana provider or with Grafana's own as-code tools.

## Alerts That Wake People Only When Customers Hurt

Alerting in Grafana has four parts. They form a chain:

[[diagram:grafana-alert-flow]]

| Part | Job | Rocket Pizza example |
|---|---|---|
| **Alert rule** | a query + a condition, checked on a schedule | error share > 5%, checked every 1 min |
| **Pending period** | how long it must stay true before firing | 5 minutes |
| **Notification policy** | routes by labels | \`severity=page\` → on-call; \`severity=ticket\` → team channel |
| **Contact point** | where it goes | Slack, email, Microsoft Teams, PagerDuty, webhook |

### Example: "Checkout is failing"

In Grafana: **Alerting → Alert rules → New alert rule.**

1. **Query** (Loki): \`sum(rate({app="orders", level="error"}[5m])) / sum(rate({app="orders"}[5m]))\`
2. **Condition:** threshold, **is above 0.05**.
3. **Evaluation:** every **1m**, pending period **5m**. A 30-second blip never pages anyone.
4. **Labels:** \`severity=page\`, \`team=checkout\`.
5. **Summary:** \`Checkout errors at {{ humanizePercentage $values.A.Value }}\`. Add a **runbook URL** so whoever is woken up knows the first three steps.
6. **Save.** Then test it: in the fake app, make every 3rd line an error. After 5 minutes the rule goes **Normal → Pending → Firing**, and Slack lights up.

The contact point can be provisioned from a file too, so it's in Git:

\`\`\`yaml
# grafana/alerting/contact-points.yaml
apiVersion: 1
contactPoints:
  - orgId: 1
    name: oncall-slack
    receivers:
      - uid: oncall-slack
        type: slack
        settings:
          url: \${SLACK_WEBHOOK_URL}   # from an env var, never committed
\`\`\`

### Good Alert, Bad Alert

| Bad alert | Why it's bad | Better alert |
|---|---|---|
| CPU > 80% for 1 min | customers don't feel CPU; fixes itself | checkout p95 > 800 ms for 10 min |
| any single error log line | there's always one | error **share** > 5% for 5 min |
| disk > 90% | fires at 2 a.m. with hours to spare | disk **full within 4 h** (trend, not level) |
| 12 alerts for one outage | alert storm, nobody reads them | one alert on the symptom; group the rest |

Three rules Maya's team now follows:

1. **Page only for symptoms users feel** (golden signals). Everything else becomes a ticket, not a phone call.
2. **Every page needs an action.** If the answer is "wait and see", it shouldn't page.
3. **Every alert has a runbook link** and an owner.

Result: from 60 pages a week to 4, and every one of the 4 was real.

## SLOs and Error Budgets

Alerting on "error share > 5%" works, but how do you pick 5%? **SLOs** answer that.

| Word | Meaning | Rocket Pizza |
|---|---|---|
| **SLI** (indicator) | what you measure | % of checkouts that succeed in under 1 s |
| **SLO** (objective) | the target | 99.5% over 30 days |
| **Error budget** | how much failure that allows | 0.5% of 30 days ≈ **3.6 hours** |

[[diagram:slo-error-budget]]

The error budget turns arguments into arithmetic:

- **Budget left?** Ship features, try risky deploys.
- **Budget almost gone?** Freeze risky changes, spend the time on reliability.

And it gives better alerts. Instead of "errors > 5%", alert on **burn rate**: *"at this speed we'll use up a month's budget in 2 days"*. A short spike that burns little budget doesn't page; a slow leak that would empty it does.

## Connecting Logs, Metrics and Traces

Remember the labels from episode 1? Grafana uses them to jump between signals:

- From a **metric** graph spike → **Explore logs** for the same \`app\` and time range.
- In a **Loki** line, a \`trace_id=…\` can become a clickable link to **Tempo** (set it up as a **derived field** on the Loki data source).
- From a **trace** span → the logs from that exact request.

That's the 7-minute incident from episode 1: alert → dashboard → logs → cause.

## Where Grafana Runs

| Option | When |
|---|---|
| **Docker / Helm** (self-hosted) | learning, or full control |
| **Azure Managed Grafana** | you're on Azure and want Microsoft to patch and scale it; signs in with Entra ID |
| **Grafana Cloud** | Grafana Labs hosts Grafana, Loki, Mimir and Tempo for you; has a free tier |

On AKS, a common setup is Alloy as a DaemonSet (one per node, reading every pod's logs), Loki from the Helm chart storing chunks in Azure Blob, and Azure Managed Grafana on top.

## Try It Yourself

1. Build the four-panel dashboard with the \`$app\` variable against your local stack.
2. Export it to JSON, provision it from a file, delete it in the UI and restart Grafana. It comes back from the file.
3. Create the "Checkout is failing" alert. Use a free webhook tester as the contact point, raise the error rate, and watch it go Pending → Firing → Resolved.
4. Write the SLO for one of your own apps: the SLI, the target, and how many minutes of budget per month that gives.

## Key Takeaways

- A good dashboard answers one question: the four golden signals first, details underneath.
- Keep dashboards and alerts **in Git** with provisioning files; changes go through pull requests.
- Alert chain: **rule → pending period → notification policy → contact point**.
- Page only for symptoms customers feel; every page needs an action and a runbook.
- SLOs and error budgets decide when to ship and when to fix, and burn-rate alerts beat fixed thresholds.
`,
};
