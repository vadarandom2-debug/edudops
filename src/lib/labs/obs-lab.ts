import { L, type Lab, type LastCmd } from "./types";
import { obsEngine } from "./obs-cmd";
import { LEO_ALLOY, type ObsState } from "./obs";

const ran = (l: LastCmd, re: RegExp) => re.test(l.raw.trim());
const RATIO = `sum(rate({app="orders", level="error"}[5m])) / sum(rate({app="orders"}[5m]))`;

export const obsLab: Lab<ObsState> = {
  id: "observability",
  title: "Grafana & Loki",
  kicker: "Lab 14",
  story: { title: "Checkout Is Spinning: Friday Night With Loki", tagline: "Every server is green and nobody can pay. Turn on Loki and Grafana, ask the logs, and catch it next time before customers do." },
  blurb: "Start Loki, Alloy and Grafana with Docker Compose, query logs with logcli and LogQL (selectors, filters, json, line_format), turn logs into error rates, connect Grafana, build panels, fire a real alert to Slack, roll back and watch it resolve, then defuse a label cardinality bomb.",
  color: "#F46800",
  icon: "grafana",
  article: "grafana-loki-logs",
  acts: ["Turn it on", "Ask the logs", "Numbers from logs", "Grafana", "Fix it", "Keep Loki healthy"],
  narrator: { name: "Maya", role: "SRE lead", channel: "#checkout-help", initial: "M" },
  welcome: [
    L.dim("you@rocket-obs · Friday 19:42 · you are on call"),
    L.red("📣 #checkout-help: 'checkout spins forever' · 'paid twice?' · 'app is broken'"),
    L.dim("old dashboard: CPU fine, memory fine, all green. Type `help` · `cat PAGE.txt` · Tab completes"),
  ],
  legend: [["#fb7185", "failing / alert firing"], ["#f59e0b", "Loki · log streams"], ["#a78bfa", "Alloy · collector"], ["#4ade80", "healthy / Grafana"], ["#22d3ee", "dashboard panels"]],
  finale: "You turned on a real log pipeline (Alloy → Loki → Grafana), found the cause in four LogQL queries, turned logs into an error rate, and built an alert that fired after its pending period and resolved after the rollback. Then you kept Loki healthy by keeping ids out of labels. Next Friday, the alert pings Slack before the first customer tweets.",
  engine: obsEngine,
  missions: [
    // ACT 1 · Turn it on
    {
      id: "page", act: 0, title: "Read the page", xp: 10,
      say: "Hi, Maya here 👋 Checkout is failing and every graph we have is green. The team set up Loki this week but never switched it on. Read the page, then look at the compose file.",
      brief: "Read PAGE.txt and docker-compose.yml.",
      hints: ["cat PAGE.txt", "cat docker-compose.yml"],
      learn: "Three services: Loki stores logs, Alloy collects them from every pod and pushes them to Loki, Grafana is the screen. Grafana stores nothing itself.",
      check: (_, l) => ran(l, /^cat\s+docker-compose\.yml/),
    },
    {
      id: "up", act: 0, title: "Start the stack", xp: 10,
      say: "Bring it up. One command.",
      brief: "Start Loki, Alloy and Grafana.",
      hints: ["docker compose up -d"],
      learn: "`-d` runs the containers in the background. Watch the map: Alloy starts tailing pod logs and pushing them into Loki.",
      check: (s) => s.up.loki && s.up.alloy && s.up.grafana,
    },
    {
      id: "ready", act: 0, title: "Is Loki ready?", xp: 10,
      say: "Loki takes a few seconds to start. Don't guess, ask it.",
      brief: "Check Loki's /ready endpoint.",
      hints: ["curl -s localhost:3100/ready"],
      learn: "`/ready` answers `ready` once Loki can accept logs and queries. Kubernetes uses the same endpoint as a readiness probe.",
      check: (s) => s.ready,
    },
    {
      id: "labels", act: 0, title: "What labels exist?", xp: 10,
      say: "Before searching, see how the logs are organised. Which labels did Alloy attach?",
      brief: "List Loki's labels, then the values of `app`.",
      hints: ["logcli labels", "logcli labels app"],
      learn: "Only labels are indexed: app, env, level. Each unique combination is a stream. Few labels with few values each is how Loki stays cheap and fast.",
      check: (s) => s.did.includes("labels"),
    },
    // ACT 2 · Ask the logs
    {
      id: "select", act: 1, title: "Your first LogQL query", xp: 15,
      say: "Every LogQL query starts by picking streams with labels. Show me the orders service.",
      brief: "Query every log line from the orders app.",
      hints: [`logcli query '{app="orders"}'`],
      learn: "`{app=\"orders\"}` is a stream selector. Loki uses the label index to jump straight to those streams. See the red lines? The map just stopped lying to you.",
      check: (s) => s.did.includes("query"),
    },
    {
      id: "filter", act: 1, title: "Grep, but for everything", xp: 15,
      say: "Too many lines. Customers say 'spinning', which smells like a timeout. Filter for it.",
      brief: "Show only orders lines that contain \"timeout\".",
      hints: [`logcli query '{app="orders"} |= "timeout"'`],
      learn: "`|=` keeps lines containing the text (`!=` drops them, `|~` is a regex). Line filters are the cheapest step: put them right after the selector.",
      check: (s, l) => s.did.includes("filter") && ran(l, /\|[=~]/),
    },
    {
      id: "json", act: 1, title: "Parse the JSON", xp: 20,
      say: "Our apps log JSON. Parse it, and you can filter on real fields like status.",
      brief: "Parse orders lines as JSON and keep only status >= 500.",
      hints: [`logcli query '{app="orders"} | json | status >= 500'`],
      learn: "`| json` turns every field into something you can filter on: `status >= 500`, `duration_ms > 1000`, `order = 84521`. Ids stay in the line, never in labels.",
      check: (s, l) => s.did.includes("json") && ran(l, /\|\s*json/),
    },
    {
      id: "cause", act: 1, title: "Find the cause", xp: 30, boss: true,
      say: "Boss ⚔ Make the errors readable: order, version and message on one short line. What do all the failures have in common?",
      brief: "Reshape the 500s with line_format to show order, version and message.",
      hints: [`logcli query '{app="orders"} | json | status >= 500 | line_format "{{.order}} v{{.version}} {{.msg}}"'`],
      learn: "Every failing order is v2.8.0, and they all time out calling payments after 3000 ms. Leo deployed 2.8.0 at 19:31. CPU was fine the whole time, which is why the old dashboard stayed green.",
      check: (s, l) => s.did.includes("cause") && ran(l, /line_format/),
    },
    // ACT 3 · Numbers from logs
    {
      id: "rate", act: 2, title: "Errors per second", xp: 20,
      say: "How bad is it, and is it only orders? Turn the logs into numbers.",
      brief: "Get the error-line rate per app over 5 minutes.",
      hints: [`logcli query 'sum by (app) (rate({env="prod", level="error"}[5m]))'`],
      learn: "`rate(...[5m])` counts matching lines per second over 5 minutes, `sum by (app)` adds them up per app. Orders is the one on fire; web's few errors are its calls to orders timing out.",
      check: (s, l) => s.did.includes("rate") && ran(l, /\brate\(/),
    },
    {
      id: "ratio", act: 2, title: "What share is failing?", xp: 20,
      say: "A rate alone doesn't tell me how many customers hurt. What fraction of orders fail?",
      brief: "Divide orders error lines by all orders lines.",
      hints: [`logcli query '${RATIO}'`],
      learn: "About 0.14: one order in seven fails. A share is a far better alert signal than a raw count, because it doesn't change just because Friday is busy.",
      check: (s, l) => s.did.includes("ratio") && ran(l, /\)\s*\/\s*sum/),
    },
    // ACT 4 · Grafana
    {
      id: "datasource", act: 3, title: "Connect Grafana to Loki", xp: 15,
      say: "Now make it visible for everyone. Add Loki as a data source in Grafana. Careful with the URL: Grafana runs in its own container.",
      brief: "Add Loki as a Grafana data source.",
      hints: ["grafana datasource add loki http://loki:3100"],
      learn: "Inside a container, `localhost` means the container itself. Compose services reach each other by service name, so Grafana talks to `http://loki:3100`.",
      check: (s) => s.ds,
    },
    {
      id: "panels", act: 3, title: "Build the dashboard", xp: 20,
      say: "Two panels to start: the error share, and traffic. Golden signals first.",
      brief: "Add an Errors panel and a Traffic panel.",
      hints: [`grafana panel add "Errors" '${RATIO}'`, `grafana panel add "Traffic" 'sum(rate({app="orders"}[1m]))'`],
      learn: "Every panel runs its LogQL live against Loki. In a real team you'd export this dashboard as JSON and keep it in Git (dashboards as code).",
      check: (s) => s.panels.length >= 2,
    },
    {
      id: "alert", act: 3, title: "Write the alert", xp: 25,
      say: "Never again do we hear about this from Twitter. Page us when more than 5% of orders fail for 5 minutes.",
      brief: "Create a Slack contact point and a checkout-failing alert rule.",
      hints: ["grafana contact add oncall-slack --type slack", `grafana alert create checkout-failing --expr '${RATIO}' --above 0.05 --for 5m --notify oncall-slack`],
      learn: "Alert rule = query + condition + pending period. The rule goes Pending first; it only fires if it stays true for the whole 5 minutes, so a short blip never wakes anyone.",
      check: (s) => !!s.alert,
    },
    {
      id: "fire", act: 3, title: "Watch it fire", xp: 20,
      say: "It's Pending. Wait out the pending period and watch Slack.",
      brief: "Let 5 minutes pass and see the alert fire.",
      hints: ["grafana alert list", "sleep 5m", "grafana alert list"],
      learn: "Normal → Pending → Firing. The message landed in #oncall-slack with the value, so whoever's on call knows how bad it is before opening a laptop.",
      check: (s) => !!s.alert?.fired,
    },
    // ACT 5 · Fix it
    {
      id: "rollback", act: 4, title: "Roll back and resolve", xp: 35, boss: true,
      say: "Boss ⚔ The evidence says v2.8.0. Roll orders back, then wait and make sure the alert resolves on its own.",
      brief: "Roll back orders and see the alert resolve.",
      hints: ["kubectl rollout history deploy/orders", "kubectl rollout undo deploy/orders", "sleep 5m", "grafana alert list"],
      learn: "The fix is proven by the same signal that raised the alarm: the error share fell below 5% and Grafana sent RESOLVED to Slack. Nobody had to declare victory by gut feeling.",
      check: (s) => !!s.alert?.resolved,
    },
    // ACT 6 · Keep Loki healthy
    {
      id: "series", act: 5, title: "Why is Loki slow?", xp: 20,
      say: "An hour later, Loki is crawling and memory is at 92%. Leo just pushed an Alloy change. Count the streams and find the label with the most values.",
      brief: "Analyze the labels on orders streams.",
      hints: [`logcli series '{app="orders"}' --analyze-labels`],
      learn: "order_id has a new value for every single order, so every order became its own stream. That's a cardinality bomb: thousands of tiny streams instead of a few big ones.",
      check: (s) => s.did.includes("series") && s.orderIdLabel,
      setup: (st) => {
        const s = structuredClone(st);
        s.files["config.alloy"] = LEO_ALLOY;
        s.orderIdLabel = true;
        s.dirty = false;
        return { state: s, out: [L.warn("📣 Leo: added order_id as a label so we can find orders faster 🚀 (restarted Alloy)"), L.red("⚠ loki: memory 92% · query latency p95 14 s · streams growing every second")] };
      },
    },
    {
      id: "defuse", act: 5, title: "Defuse the cardinality bomb", xp: 40, boss: true,
      say: "Final boss ⚔ Take order_id out of the labels, restart Alloy, and show Leo he can still find any order without it.",
      brief: "Remove order_id from stage.labels in config.alloy and restart Alloy.",
      hints: ["cat config.alloy", `sed -i 's/, order_id = ""//' config.alloy`, "docker compose restart alloy", `logcli query '{app="orders"} | json | order = 84521'`],
      learn: "Labels say where a log came from (app, env, level); ids stay in the line, found with `|=` or `| json`. Need fast id lookups anyway? Loki 3's structured metadata stores them beside the line without creating streams.",
      check: (s) => !s.orderIdLabel && !s.dirty,
    },
  ],
};
