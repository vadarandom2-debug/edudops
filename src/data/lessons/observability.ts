import type { Article } from "@/data/curriculum";

// Observability module, part 1: what it is, the three signals, and the Grafana stack.

export const OBS_INTRO: Article = {
  id: "observability-explained",
  slug: "observability-explained",
  title: "Observability: Seeing Inside a Running System",
  description: "Monitoring vs observability, logs, metrics and traces with real examples, the golden signals, and how Grafana, Loki, Prometheus and Tempo fit together.",
  week: 11,
  readTime: 11,
  xp: 100,
  tags: ["observability", "grafana", "loki", "monitoring", "sre"],
  content: `# Observability: Seeing Inside a Running System

Friday, 7:42 p.m. Rocket Pizza's busiest hour. Customers start tweeting that checkout "spins forever". Leo opens the old monitoring screen: **CPU fine. Memory fine. All servers green.** Everything looks healthy, and nothing works.

Maya asks one question: *"Which orders are slow, since when, and where does the time go?"* Nobody can answer it. The team can see that servers are alive, but they can't see **inside** the app.

That gap is what observability fixes.

> Observability in one sentence: you can answer **new** questions about your running system, from the outside, without shipping new code to find out.

## Monitoring vs Observability

They're friends, not rivals.

| | Monitoring | Observability |
|---|---|---|
| Question it answers | "Is it broken?" | "**Why** is it broken, and for whom?" |
| You decide in advance | which checks to run | which data to collect |
| Works best for | problems you've seen before | problems you've never seen |
| Rocket Pizza example | "Alert if checkout errors > 2%" | "Show me every slow checkout from Berlin since 19:30, grouped by app version" |

Monitoring is the smoke detector. Observability is being able to walk into the kitchen and see exactly which pan is burning.

## The Three Signals

Every running app can tell you three kinds of things. Here's the same slow order seen through all three.

[[diagram:obs-three-signals]]

| Signal | What it is | Rocket Pizza example | Stored in |
|---|---|---|---|
| **Logs** | Lines of text the app writes as it works, each with a timestamp | \`19:42:07 level=error order=88121 msg="payments timeout after 3000ms" version=2.8.0\` | **Loki** |
| **Metrics** | Numbers measured every few seconds | \`checkout_requests_total{status="500"}\` went from 2/min to 140/min | **Prometheus** (or Mimir) |
| **Traces** | One request followed through every service, with timings | Order 88121: web 40 ms → orders 30 ms → payments **3000 ms** ✗ | **Tempo** |

How they work together on a bad night:

1. A **metric** tells you something is wrong: errors jumped at 19:31.
2. A **trace** tells you where: the payments call is the slow step.
3. A **log** tells you why: \`timeout after 3000ms\`, only in \`version=2.8.0\`.

Metrics are cheap and fast, so they drive alerts. Logs are rich, so they explain. Traces connect the dots across services.

## The Four Golden Signals

If you only measure four things for each service, measure these (from Google's SRE book):

| Signal | Question | Rocket Pizza checkout |
|---|---|---|
| **Latency** | How long do requests take? | p95 under 800 ms |
| **Traffic** | How many requests? | 300 orders/min on Friday |
| **Errors** | How many fail? | under 0.5% |
| **Saturation** | How full is it? | DB connections under 80% |

Notice: "CPU fine" isn't on the list. Customers don't feel CPU. They feel latency and errors. That's why Leo's old screen was green while checkout was broken.

## The Grafana Stack (LGTM)

The most popular open-source way to do all of this is Grafana Labs' **LGTM** stack. Each letter is one tool, and each tool stores one signal:

| Letter | Tool | Stores | Query language |
|---|---|---|---|
| **L** | Loki | Logs | LogQL |
| **G** | Grafana | Nothing! It's the screen | (talks to all the others) |
| **T** | Tempo | Traces | TraceQL |
| **M** | Mimir / Prometheus | Metrics | PromQL |

And one more piece collects everything: **Grafana Alloy**, a single agent that reads logs, scrapes metrics and receives traces, then ships each to the right store. (Alloy replaced the older **Promtail** log shipper, which reached end of life in 2026. Old tutorials still mention Promtail; use Alloy for anything new.)

[[diagram:obs-lgtm-stack]]

Read the diagram left to right:

1. **Apps** write logs, expose metrics and send traces (usually with **OpenTelemetry**, the vendor-neutral standard for this).
2. **Alloy** collects all three and adds labels like \`app\`, \`env\` and \`cluster\`.
3. **Loki, Prometheus and Tempo** each store one signal.
4. **Grafana** queries all three, draws dashboards and fires alerts to Slack, email or the pager.

The big idea: **Grafana doesn't store your data.** It's a window. That's why one Grafana can show logs from Loki, metrics from Prometheus and costs from Azure Monitor on the same dashboard.

## Labels: The Glue

Every signal in the stack carries the same **labels**:

\`\`\`
{app="orders", env="prod", cluster="rocket-aks", version="2.8.0"}
\`\`\`

Because the labels match, Grafana can jump from a spike on a metric graph straight to the logs from the same app at the same minute, then to a trace. Same labels everywhere is the single most useful habit in observability.

## What Changed for Rocket Pizza

After the bad Friday, Maya's team added the Grafana stack. The next incident went like this:

| Time | What happened |
|---|---|
| 19:31 | Leo deploys orders v2.8.0 |
| 19:33 | Alert fires: *checkout errors 4.1% for 2 min* (from a metric) |
| 19:34 | Maya opens the Grafana dashboard: errors only on \`orders\` |
| 19:35 | Clicks the spike → Loki shows \`payments timeout after 3000ms\`, every line has \`version=2.8.0\` |
| 19:36 | Rollback. Errors back to 0.2% by 19:38 |

Seven minutes, start to finish. The last Friday incident took two hours, because nobody could see inside.

## Try It Yourself

- Pick any app you've built. Write down its four golden signals and a target for each.
- Look at one log line from it. Does it have a timestamp, a level, and something you could search on, like an order or request id? If not, that's your first fix.
- Then read the next episode and run Loki and Grafana on your laptop with one command.

## Key Takeaways

- Monitoring says **that** something broke; observability lets you ask **why**, even for problems you've never seen.
- Logs explain, metrics alert, traces locate. You want all three.
- The LGTM stack: **L**oki for logs, **G**rafana for screens, **T**empo for traces, **M**imir/Prometheus for metrics, with **Alloy** collecting everything.
- Grafana stores nothing; it queries the stores.
- Use the same labels (\`app\`, \`env\`, \`version\`) on every signal so you can jump between them.
`,
};
