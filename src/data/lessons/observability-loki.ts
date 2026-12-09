import type { Article } from "@/data/curriculum";

// Observability module, part 2: Grafana Loki, with a full local example.

export const OBS_LOKI: Article = {
  id: "grafana-loki-logs",
  slug: "grafana-loki-logs",
  title: "Grafana Loki: Logs You Can Actually Search",
  description: "How Loki stores logs cheaply, labels and streams, a complete Loki + Alloy + Grafana stack you run with one command, and LogQL from first query to error rates.",
  week: 11,
  readTime: 16,
  xp: 150,
  tags: ["observability", "loki", "logql", "alloy", "grafana"],
  content: `# Grafana Loki: Logs You Can Actually Search

Before Loki, Rocket Pizza's logs lived on each server. During an incident Leo would \`ssh\` into four machines, run \`grep timeout /var/log/orders.log\` on each, and paste the results into Slack. When Kubernetes restarted a pod, its logs were simply **gone**.

**Grafana Loki** collects every log line from every app into one place, keeps it for as long as you like, and lets you search all of it in seconds from Grafana.

> Loki in one sentence: "like Prometheus, but for logs". It indexes only a few **labels** per log stream, not every word, which makes it cheap to run and simple to operate.

## The Big Idea: Index the Label, Not the Book

Imagine a library. One way to make books findable is to index **every word on every page**. Searching is instant, but the index ends up bigger than the books, and you pay for all that storage and memory. That's how Elasticsearch works.

Loki does it differently. It only writes a few labels on each shelf: \`app=orders\`, \`env=prod\`, \`level=error\`. When you search, Loki goes straight to the right shelves and reads those books fast, in parallel.

| | Full-text index (Elasticsearch) | Loki |
|---|---|---|
| What gets indexed | every word in every line | only the labels |
| Storage cost | high (index can be larger than the logs) | low (compressed chunks in cheap object storage) |
| Search speed | instant for any word | fast when you narrow by labels and time first |
| Running it | a cluster to tune and babysit | one binary to start, object storage to scale |

The trade-off: **always narrow by labels and time first**, then search the text.

## Streams and Labels

A **stream** is all the log lines that share exactly the same set of labels. Each unique combination is its own stream:

[[diagram:loki-streams]]

\`\`\`
{app="orders",   env="prod", level="info"}    ← stream 1
{app="orders",   env="prod", level="error"}   ← stream 2
{app="payments", env="prod", level="info"}    ← stream 3
\`\`\`

Loki keeps each stream's lines together, compressed in **chunks**. A small number of streams with lots of lines each is what Loki loves.

### The #1 Loki Mistake: Too Many Labels

Leo once added the order number as a label: \`order="88121"\`. Friday night has 18,000 orders, so Loki suddenly had **18,000 streams**, each with one or two lines. Memory exploded and queries crawled.

This is called **high cardinality**. The rule:

| Good labels (few values) | Bad labels (endless values) |
|---|---|
| \`app\`, \`env\`, \`cluster\`, \`namespace\`, \`level\` | \`order_id\`, \`user_id\`, \`trace_id\`, \`ip\`, \`email\` |
| Where did the log **come from**? | What **happened** in it? |

Order ids still belong **in the log line**. You find them with a filter (\`|= "88121"\`) or a parser (\`| json | order = 88121\`), not with a label. (Loki 3 can also attach ids like \`trace_id\` as **structured metadata**: stored next to the line, but never turned into a stream.)

## What Runs Inside Loki

[[diagram:loki-architecture]]

| Part | Job | Pizza analogy |
|---|---|---|
| **Distributor** | receives pushed logs, checks them, hashes each stream to an ingester | the front desk |
| **Ingester** | builds chunks in memory, then flushes them to storage | the packing table |
| **Object storage** | keeps chunks and the label index (Azure Blob, S3, GCS, or local disk) | the warehouse |
| **Query frontend** | splits a big query into small time slices | the manager |
| **Querier** | runs the slices in parallel over ingesters and storage | the pickers |
| **Compactor** | merges index files and deletes old data (retention) | the cleaner |

You don't need to run these separately on day one. Loki has three ways to deploy:

- **Monolithic:** everything in one process. Perfect for laptops and small teams (what we use below).
- **Simple scalable:** three groups (read, write, backend) you scale separately. Good for most companies.
- **Microservices:** every part on its own, for very large volumes.

On Kubernetes you install it with the official Helm chart (\`grafana/loki\`) and point storage at Azure Blob or S3.

## Example: Run Loki, Alloy and Grafana on Your Laptop

Let's build the real thing. You need Docker with Compose. We'll run four containers:

- **orders:** a fake Rocket Pizza service that writes one JSON log line per second (some of them errors)
- **alloy:** reads the log file and ships it to Loki
- **loki:** stores the logs
- **grafana:** where you search them

Make a folder with these four files:

\`\`\`
rocket-obs/
├── docker-compose.yml
├── loki.yaml
├── config.alloy
└── grafana/
    └── datasources.yaml
\`\`\`

### 1. docker-compose.yml

\`\`\`yaml
services:
  loki:
    image: grafana/loki:latest            # pin a version in real projects
    command: -config.file=/etc/loki/config.yaml
    ports: ["3100:3100"]
    volumes: ["./loki.yaml:/etc/loki/config.yaml:ro"]

  alloy:
    image: grafana/alloy:latest
    command: run --server.http.listen-addr=0.0.0.0:12345 --storage.path=/var/lib/alloy/data /etc/alloy/config.alloy
    ports: ["12345:12345"]                # Alloy's own UI: see your pipeline live
    volumes:
      - ./config.alloy:/etc/alloy/config.alloy:ro
      - logs:/logs:ro
    depends_on: [loki]

  grafana:
    image: grafana/grafana:latest
    ports: ["3000:3000"]
    environment:
      GF_AUTH_ANONYMOUS_ENABLED: "true"
      GF_AUTH_ANONYMOUS_ORG_ROLE: Admin   # local demo only, never in prod
    volumes: ["./grafana:/etc/grafana/provisioning/datasources:ro"]
    depends_on: [loki]

  orders:                                 # fake app: one JSON log line per second
    image: busybox
    volumes: ["logs:/logs"]
    command:
      - sh
      - -c
      - |
        i=0
        while true; do
          i=$$((i+1))
          if [ $$((i % 7)) -eq 0 ]; then
            echo "{\\"level\\":\\"error\\",\\"order\\":$$i,\\"status\\":500,\\"duration_ms\\":3000,\\"version\\":\\"2.8.0\\",\\"msg\\":\\"payments timeout after 3000ms\\"}" >> /logs/orders.log
          else
            echo "{\\"level\\":\\"info\\",\\"order\\":$$i,\\"status\\":200,\\"duration_ms\\":$$((RANDOM % 300 + 40)),\\"version\\":\\"2.8.0\\",\\"msg\\":\\"order paid\\"}" >> /logs/orders.log
          fi
          sleep 1
        done

volumes:
  logs:
\`\`\`

(\`$$\` is how you write a plain \`$\` inside a Compose file.)

### 2. loki.yaml

A single-process Loki that keeps data on local disk for 7 days:

\`\`\`yaml
auth_enabled: false            # one tenant; turn on for multi-team setups

server:
  http_listen_port: 3100

common:
  instance_addr: 127.0.0.1
  path_prefix: /loki
  storage:
    filesystem:                # in the cloud: azure / s3 / gcs instead
      chunks_directory: /loki/chunks
      rules_directory: /loki/rules
  replication_factor: 1
  ring:
    kvstore:
      store: inmemory

schema_config:
  configs:
    - from: 2024-01-01
      store: tsdb              # the current index format
      object_store: filesystem
      schema: v13
      index:
        prefix: index_
        period: 24h

limits_config:
  retention_period: 168h       # keep logs 7 days

compactor:
  working_directory: /loki/compactor
  retention_enabled: true      # the compactor deletes logs older than 7 days
  delete_request_store: filesystem
\`\`\`

### 3. config.alloy

Alloy's config is a chain of small blocks. Each block does one job and forwards to the next:

\`\`\`alloy
// 1. find the log files, and give them their labels
local.file_match "orders" {
  path_targets = [{"__path__" = "/logs/*.log", "app" = "orders", "env" = "dev"}]
}

// 2. tail those files
loki.source.file "orders" {
  targets    = local.file_match.orders.targets
  forward_to = [loki.process.orders.receiver]
}

// 3. read "level" out of each JSON line and make it a label
loki.process "orders" {
  stage.json {
    expressions = { level = "level" }
  }
  stage.labels {
    values = { level = "" }
  }
  forward_to = [loki.write.local.receiver]
}

// 4. push to Loki
loki.write "local" {
  endpoint {
    url = "http://loki:3100/loki/api/v1/push"
  }
}
\`\`\`

Notice the labels: \`app\`, \`env\` and \`level\`. Three labels, all with few values. The order number stays in the line.

### 4. grafana/datasources.yaml

This tells Grafana where Loki is, so you don't have to click through setup:

\`\`\`yaml
apiVersion: 1
datasources:
  - name: Loki
    type: loki
    access: proxy
    url: http://loki:3100
    isDefault: true
\`\`\`

### 5. Start it and check it

\`\`\`bash
docker compose up -d
curl -s localhost:3100/ready                   # → ready  (give it ~15 seconds)
curl -s localhost:3100/loki/api/v1/labels      # → {"status":"success","data":["app","env","filename","level",…]}
\`\`\`

Then open **http://localhost:3000**, go to **Explore**, pick **Loki**, and type your first query: \`{app="orders"}\`. Lines appear, one per second. You just built a log platform.

Also open **http://localhost:12345**: Alloy's UI draws your pipeline as a graph, so you can see logs moving from file to Loki.

## LogQL: Asking Loki Questions

Every LogQL query starts by choosing streams with labels, then optionally narrows, parses and reshapes the lines:

[[diagram:logql-pipeline]]

Try each of these in Grafana Explore against the example above.

### Pick streams (always first)

\`\`\`logql
{app="orders"}                         # every orders line
{app="orders", level="error"}          # only error streams
{app=~"orders|payments", env!="dev"}   # regex match, and "not equal"
\`\`\`

### Filter lines (fast text search)

\`\`\`logql
{app="orders"} |= "timeout"            # contains
{app="orders"} != "health"             # does not contain
{app="orders"} |~ "time(out|d out)"    # regex
\`\`\`

Put filters **right after** the selector. They're the cheapest step, and they shrink what the slower steps have to read.

### Parse and filter on fields

\`| json\` turns every JSON field into something you can filter on. (\`| logfmt\` does the same for \`key=value\` logs, and \`| pattern\` for plain text like nginx access logs.)

\`\`\`logql
{app="orders"} | json | status >= 500
{app="orders"} | json | duration_ms > 1000 and version = "2.8.0"
{app="orders"} | json | order = 88121              # find one order, no label needed
\`\`\`

### Reshape what you see

\`\`\`logql
{app="orders"} | json | status >= 500
  | line_format "order {{.order}} failed after {{.duration_ms}} ms on v{{.version}}"
\`\`\`

Output: \`order 88121 failed after 3000 ms on v2.8.0\`. Much easier to read at 3 a.m.

### Turn logs into numbers (metric queries)

Wrap a query in a range function and you get a graph instead of lines. This is how you build dashboards and alerts **from logs**:

\`\`\`logql
# error lines per second, per app, over the last 5 minutes
sum by (app) (rate({env="dev", level="error"}[5m]))

# what share of all orders fail? (0.14 = 14%)
sum(rate({app="orders", level="error"}[5m]))
  /
sum(rate({app="orders"}[5m]))

# lines per minute, split by level
sum by (level) (count_over_time({app="orders"}[1m]))

# p95 checkout time, read from the duration_ms field in each line
quantile_over_time(0.95, {app="orders"} | json | unwrap duration_ms [5m]) by (app)
\`\`\`

With the fake app, the error share sits around **0.14** (one line in seven is an error) and p95 sits at **3000 ms**. Those are exactly the numbers you'd want an alert on, which is what the next episode does.

## Loki From the Terminal: logcli

Grafana is the usual way in, but \`logcli\` is great for scripts and quick checks:

\`\`\`bash
export LOKI_ADDR=http://localhost:3100

logcli labels                                       # which labels exist?
logcli labels level                                 # which values does "level" have?
logcli query '{app="orders"} |= "timeout"' --since=15m --limit=20
logcli series '{app="orders"}' --analyze-labels     # how many streams, and which label makes the most?
\`\`\`

That last one is your cardinality check. If one label has thousands of values, it shouldn't be a label.

## Tidy Up

\`\`\`bash
docker compose down -v     # stop everything and delete the volumes
\`\`\`

## Try It Yourself

1. Run the stack and get the error share query showing about 0.14.
2. Change the fake app so every **3rd** line is an error. Restart it with \`docker compose up -d orders\` and watch the number climb to about 0.33.
3. Add \`"region" = "eu-west"\` to \`path_targets\` in \`config.alloy\`, restart Alloy, and query \`{region="eu-west"}\`.
4. Break the rules on purpose: make \`order\` a label in \`stage.labels\`, restart, and run \`logcli series '{app="orders"}' --analyze-labels\`. Watch the stream count grow every second. Then put it back.

## Key Takeaways

- Loki indexes **labels only** and stores the log text in compressed chunks: cheap, simple, fast when you narrow first.
- A **stream** is one unique set of labels. Keep labels few and boring: where the log came from, never ids.
- **Alloy** tails files (or pods), adds labels and pushes to Loki. Promtail is retired; use Alloy.
- LogQL order: **select streams → filter text → parse → filter fields → format**, or wrap it in \`rate\` / \`count_over_time\` / \`quantile_over_time\` to get numbers.
- You now have a working Loki + Alloy + Grafana stack in four files.
`,
};
