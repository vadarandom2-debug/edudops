import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import { PALETTE } from "./scene";
import { GOOD, apply, evalMetric, hhmmss, isMetric, labelStr, logs, parseLog } from "./obs-logql";
import { errShare, initObs, labelsOrderId, obsScene, streamCount, type ObsState } from "./obs";

type Out = Line[];
const pad = (s: string | number, n: number) => String(s).padEnd(n);
const flag = (args: string[], name: string) => {
  const i = args.findIndex((a) => a === name || a.startsWith(`${name}=`));
  if (i < 0) return undefined;
  return args[i].includes("=") ? args[i].split("=").slice(1).join("=") : args[i + 1];
};
const dur = (v: string | undefined, dflt: number) => {
  const m = /^(\d+)([smh])$/.exec(v ?? "");
  return m ? Number(m[1]) * ({ s: 1, m: 60, h: 3600 } as Record<string, number>)[m[2]] : dflt;
};
const mark = (s: ObsState, k: string) => { if (!s.did.includes(k)) s.did.push(k); };
const stackDown = [L.err("error: Loki is not running at http://localhost:3100"), L.dim("start the stack first: docker compose up -d")];

function help(): Out {
  return [
    L.info("rocket-obs · commands"),
    L.out("  ls · cat <file> · sed -i 's/a/b/' <file> · sleep 5m · clear"),
    L.out("  docker compose up -d | ps | restart <service>"),
    L.out("  curl -s localhost:3100/ready · curl -s localhost:3100/loki/api/v1/labels"),
    L.out("  logcli labels [name] · logcli query '<LogQL>' [--since=15m] [--limit=20]"),
    L.out("  logcli series '<selector>' --analyze-labels"),
    L.out("  grafana datasource add loki <url> · grafana panel add \"<title>\" '<query>'"),
    L.out("  grafana contact add <name> --type slack · grafana alert create <name> --expr '<query>' --above <n> --for 5m --notify <contact>"),
    L.out("  grafana alert list · kubectl rollout history|undo deploy/orders"),
    L.dim("  (`grafana …` stands in for clicks in the Grafana UI)"),
  ];
}

function compose(s: ObsState, args: string[]): Out {
  const [sub, svc] = args;
  if (sub === "up") {
    const was = { ...s.up };
    s.up = { ...s.up, loki: true, alloy: true, grafana: true };
    if (!was.alloy) s.fx.push({ kind: "travel", from: "app:orders", to: "alloy", color: PALETTE.violet }, { kind: "travel", from: "alloy", to: "loki", color: PALETTE.amber });
    return [
      L.dim("[+] Running 4/4"),
      ...(["network rocket-obs_default", "Container rocket-obs-loki-1", "Container rocket-obs-alloy-1", "Container rocket-obs-grafana-1"] as const).map((n, i) =>
        L.ok(` ✔ ${pad(n, 34)}${i === 0 ? "Created" : was.loki ? "Running" : "Started"}`)),
      L.dim("Alloy is tailing /var/log/pods and pushing to Loki. Give Loki a few seconds, then check it's ready."),
    ];
  }
  if (sub === "ps") {
    if (!s.up.loki) return [L.out("NAME   IMAGE   STATUS   PORTS"), L.dim("(nothing running)")];
    return [
      L.out(`${pad("NAME", 24)}${pad("IMAGE", 24)}${pad("STATUS", 12)}PORTS`),
      L.out(`${pad("rocket-obs-loki-1", 24)}${pad("grafana/loki:3.5", 24)}${pad("Up", 12)}0.0.0.0:3100->3100/tcp`),
      L.out(`${pad("rocket-obs-alloy-1", 24)}${pad("grafana/alloy:latest", 24)}${pad("Up", 12)}12345/tcp`),
      L.out(`${pad("rocket-obs-grafana-1", 24)}${pad("grafana/grafana:latest", 24)}${pad("Up", 12)}0.0.0.0:3000->3000/tcp`),
    ];
  }
  if (sub === "restart") {
    if (!s.up.loki) return stackDown;
    if (svc !== "alloy") return [L.ok(` ✔ Container rocket-obs-${svc ?? "all"}-1  Started`)];
    s.dirty = false;
    s.orderIdLabel = labelsOrderId(s.files["config.alloy"]);
    s.fx.push({ kind: "burst", at: "alloy", color: PALETTE.violet });
    return [L.ok(" ✔ Container rocket-obs-alloy-1  Started"), L.dim(`Alloy reloaded config.alloy · labels: app, env, level${s.orderIdLabel ? ", order_id" : ""}`)];
  }
  return [L.err(`docker compose: unknown command '${sub ?? ""}'`), L.dim("try: docker compose up -d · ps · restart alloy")];
}

function curl(s: ObsState, args: string[]): Out {
  const url = args.find((a) => !a.startsWith("-")) ?? "";
  const port = /:(\d+)/.exec(url)?.[1];
  if (port === "3100") {
    if (!s.up.loki) return [L.err("curl: (7) Failed to connect to localhost port 3100: Connection refused")];
    if (url.endsWith("/ready")) { s.ready = true; s.fx.push({ kind: "burst", at: "loki", color: PALETTE.green }); return [L.ok("ready")]; }
    if (url.includes("/loki/api/v1/labels")) return [L.out(`{"status":"success","data":["app","env","level"${s.orderIdLabel ? ',"order_id"' : ""}]}`)];
    return [L.out("404 page not found")];
  }
  if (port === "3000") {
    if (!s.up.grafana) return [L.err("curl: (7) Failed to connect to localhost port 3000: Connection refused")];
    return [L.out('{"database":"ok","version":"12.x"}')];
  }
  return [L.err(`curl: could not reach '${url}'`), L.dim("Loki listens on localhost:3100, Grafana on localhost:3000")];
}

function showLogs(s: ObsState, q: string, args: string[]): Out {
  const lq = parseLog(q);
  if (typeof lq === "string") return [L.err(lq)];
  const since = dur(flag(args, "--since"), 3600);
  const limit = Number(flag(args, "--limit") ?? 30) || 30;
  const rows = apply(lq, logs(s, Math.max(0, s.now - since), s.now)).reverse();
  mark(s, "query");
  if (lq.stages.some((x) => x.kind === "line" && (x.op === "|=" || x.op === "|~"))) mark(s, "filter");
  if (lq.parsed && lq.stages.some((x) => x.kind === "field")) mark(s, "json");
  const shown = rows.slice(0, Math.min(limit, 8));
  const fmt = lq.stages.some((x) => x.kind === "format");
  if (fmt && shown.length && shown.every((r) => r.e.labels.level === "error") && shown.some((r) => r.line.includes("2.8.0")) && !shown.some((r) => r.line.includes(GOOD))) mark(s, "cause");
  s.fx.push({ kind: "burst", at: "loki", color: PALETTE.amber });
  if (!rows.length) return [L.dim(`http://localhost:3100/loki/api/v1/query_range?direction=BACKWARD&limit=${limit}`), L.warn("(no lines matched in this time range)")];
  const out: Out = [L.dim(`http://localhost:3100/loki/api/v1/query_range?direction=BACKWARD&limit=${limit}`)];
  const stream = labelStr(rows[0].labels);
  if (rows.every((r) => labelStr(r.labels) === stream)) out.push(L.dim(`Common labels: ${stream}`));
  for (const r of shown) {
    const many = labelStr(r.labels) !== stream || !rows.every((x) => labelStr(x.labels) === stream);
    out.push((r.e.labels.level === "error" ? L.red : L.out)(`${hhmmss(r.e.ts)}  ${many ? labelStr(r.labels) + "  " : ""}${r.line}`));
  }
  const total = Math.min(rows.length, limit);
  if (total > shown.length) out.push(L.dim(`… ${total - shown.length} more of ${total} lines (newest first)`));
  return out;
}

function showMetric(s: ObsState, q: string): Out {
  const v = evalMetric(s, q);
  if (typeof v === "string") return [L.err(v)];
  mark(s, "query");
  if (/\bby\s*\(/.test(q) && /rate\(/.test(q)) mark(s, "rate");
  if (/\)\s*\/\s*sum/.test(q)) mark(s, "ratio");
  s.fx.push({ kind: "burst", at: "loki", color: PALETTE.cyan });
  if (!v.length) return [L.warn("(empty result)")];
  const w = Math.max(...v.map((x) => labelStr(x.labels).length)) + 3;
  return [
    L.dim(`instant query at ${hhmmss(s.now)}`),
    ...v.sort((a, b) => b.value - a.value).map((x) => (x.value > 0.05 && /\//.test(q) ? L.red : L.out)(`${pad(labelStr(x.labels), w)}${+x.value.toFixed(3)}`)),
  ];
}

function logcli(s: ObsState, args: string[]): Out {
  if (!s.up.loki) return stackDown;
  const [sub, a1, ...rest] = args;
  if (sub === "labels") {
    mark(s, "labels");
    if (!a1) return [L.out("app"), L.out("env"), L.out("level"), ...(s.orderIdLabel ? [L.warn("order_id")] : [])];
    const vals = [...new Set(logs(s, s.now - 3600, s.now).map((e) => e.labels[a1]).filter(Boolean))].sort();
    return vals.length ? vals.slice(0, 12).map((v) => L.out(v)).concat(vals.length > 12 ? [L.warn(`… ${vals.length - 12} more values`)] : []) : [L.warn(`no values for label '${a1}'`)];
  }
  if (sub === "query" || sub === "instant-query") {
    if (!a1) return [L.err("logcli query: a LogQL query is required, in single quotes"), L.dim(`example: logcli query '{app="orders"}'`)];
    return isMetric(a1) ? showMetric(s, a1) : showLogs(s, a1, rest);
  }
  if (sub === "series") {
    const lq = parseLog(a1 ?? "");
    if (typeof lq === "string") return [L.err(lq)];
    const es = apply(lq, logs(s, s.now - 300, s.now));
    const streams = new Map<string, Record<string, string>>();
    for (const r of es) streams.set(labelStr(r.labels), r.labels);
    if (!args.includes("--analyze-labels")) return [...streams.keys()].slice(0, 10).map((k) => L.out(k)).concat(streams.size > 10 ? [L.warn(`… ${streams.size - 10} more streams`)] : []);
    mark(s, "series");
    const keys = new Map<string, Set<string>>();
    for (const l of streams.values()) for (const [k, v] of Object.entries(l)) { if (!keys.has(k)) keys.set(k, new Set()); keys.get(k)!.add(v); }
    const rows = [...keys.entries()].sort((a, b) => b[1].size - a[1].size);
    return [
      L.out(`Total Streams:  ${streams.size}`),
      L.out(`Unique Labels:  ${keys.size}`),
      L.out(""),
      L.out(`${pad("Label Name", 14)}${pad("Unique Values", 16)}Found In Streams`),
      ...rows.map(([k, v]) => (v.size > 50 ? L.red : L.out)(`${pad(k, 14)}${pad(v.size, 16)}${[...streams.values()].filter((l) => k in l).length}`)),
    ];
  }
  return [L.err(`logcli: unknown command '${sub ?? ""}'`), L.dim("try: logcli labels · logcli query '{app=\"orders\"}' · logcli series '{app=\"orders\"}' --analyze-labels")];
}

function grafana(s: ObsState, args: string[]): Out {
  if (!s.up.grafana) return [L.err("Grafana isn't running (http://localhost:3000)"), L.dim("start the stack: docker compose up -d")];
  const [what, verb, a1, a2] = args;
  if (what === "datasource") {
    if (verb === "list") return s.ds ? [L.out("Loki   loki   http://loki:3100   default")] : [L.dim("no data sources")];
    if (verb !== "add" || a1 !== "loki" || !a2) return [L.err("usage: grafana datasource add loki <url>")];
    if (/localhost|127\.0\.0\.1/.test(a2)) return [L.err(`✗ Data source connected, but no labels were received. (${a2}: connection refused)`), L.warn("inside the Grafana container, localhost is Grafana itself. Use the compose service name: http://loki:3100")];
    if (!/^https?:\/\/loki:3100\/?$/.test(a2)) return [L.err(`✗ Unable to connect with Loki at ${a2}`)];
    s.ds = true;
    s.fx.push({ kind: "travel", from: "loki", to: "grafana", color: PALETTE.green });
    return [L.ok("✓ Data source successfully connected. Labels found: app, env, level"), L.dim("Grafana can now query Loki: Explore, panels and alerts all go through this data source.")];
  }
  if (!s.ds && what !== "contact") return [L.err("no Loki data source yet: grafana datasource add loki http://loki:3100")];
  if (what === "panel") {
    if (verb === "list") return s.panels.length ? s.panels.map((p) => L.out(`▦ ${p}`)) : [L.dim("no panels yet")];
    if (verb !== "add" || !a1 || !a2) return [L.err(`usage: grafana panel add "<title>" '<LogQL query>'`)];
    const test = isMetric(a2) ? evalMetric(s, a2) : parseLog(a2);
    if (typeof test === "string") return [L.err(`panel query: ${test}`)];
    if (!s.panels.includes(a1)) s.panels.push(a1);
    s.fx.push({ kind: "travel", from: "loki", to: "grafana", color: PALETTE.cyan });
    const v = Array.isArray(test) && test.length === 1 ? ` · now ${+test[0].value.toFixed(3)}` : "";
    return [L.ok(`✓ panel "${a1}" added to dashboard "Rocket Pizza · orders"${v}`)];
  }
  if (what === "contact") {
    if (verb === "list") return s.contacts.length ? s.contacts.map((c) => L.out(`💬 ${c} (slack)`)) : [L.dim("no contact points")];
    if (verb !== "add" || !a1) return [L.err("usage: grafana contact add <name> --type slack")];
    if (!s.contacts.includes(a1)) s.contacts.push(a1);
    return [L.ok(`✓ contact point "${a1}" (${flag(args, "--type") ?? "slack"}) saved · webhook URL read from SLACK_WEBHOOK_URL`)];
  }
  if (what === "alert") {
    if (verb === "list") {
      if (!s.alert) return [L.dim("no alert rules")];
      const a = s.alert;
      const share = evalMetric(s, a.expr);
      const now = Array.isArray(share) && share.length ? +share[0].value.toFixed(3) : "n/a";
      return [L.out(`${pad("NAME", 20)}${pad("STATE", 10)}${pad("VALUE", 8)}CONDITION`), (a.state === "firing" ? L.red : a.state === "pending" ? L.warn : L.ok)(`${pad(a.name, 20)}${pad(a.state, 10)}${pad(now, 8)}> ${a.above} for ${a.forSec / 60}m → ${a.notify}`)];
    }
    if (verb !== "create" || !a1) return [L.err("usage: grafana alert create <name> --expr '<query>' --above <n> --for 5m --notify <contact>")];
    const expr = flag(args, "--expr"), above = Number(flag(args, "--above")), notify = flag(args, "--notify");
    if (!expr || Number.isNaN(above)) return [L.err("an alert needs --expr '<metric query>' and --above <number>")];
    if (!isMetric(expr)) return [L.err("alert rules need a metric query (a number), not log lines: wrap it in rate(...) or count_over_time(...)")];
    const v = evalMetric(s, expr);
    if (typeof v === "string") return [L.err(v)];
    if (v.length !== 1) return [L.warn(`this query returns ${v.length} series; aggregate it to one number with sum(...)`)];
    if (!notify || !s.contacts.includes(notify)) return [L.err(`unknown contact point '${notify ?? ""}'`), L.dim("create it first: grafana contact add oncall-slack --type slack")];
    s.alert = { name: a1, expr, above, forSec: dur(flag(args, "--for"), 300), notify, since: null, state: "normal", fired: false, resolved: false };
    return [L.ok(`✓ alert rule "${a1}" saved · evaluated every 1m · pending period ${s.alert.forSec / 60}m`)];
  }
  return [L.err(`grafana: unknown command '${what ?? ""}'`), L.dim("try: grafana datasource add · panel add · contact add · alert create · alert list")];
}

function kubectl(s: ObsState, args: string[]): Out {
  const raw = args.join(" ");
  if (/^rollout\s+history\s+deploy(ment)?\/orders/.test(raw)) return [
    L.out("deployment.apps/orders"), L.out("REVISION  CHANGE-CAUSE"),
    L.out("7         orders v2.7.4 · 2 days ago"),
    (s.ordersVer === GOOD ? L.out : L.warn)(`8         orders v2.8.0 · 19:31 today (leo)${s.ordersVer === GOOD ? "" : "   ← current"}`),
    ...(s.ordersVer === GOOD ? [L.ok("9         orders v2.7.4 · rollback   ← current")] : []),
  ];
  if (/^rollout\s+undo\s+deploy(ment)?\/orders/.test(raw)) {
    if (s.ordersVer === GOOD) return [L.dim("deployment.apps/orders skipped rollback (current template already matches revision 7)")];
    s.ordersVer = GOOD; s.rollbackAt = s.now;
    s.fx.push({ kind: "burst", at: "app:orders", color: PALETTE.green });
    return [L.ok("deployment.apps/orders rolled back"), L.dim("new pods run v2.7.4. The error share is a 5-minute average, so it falls over the next few minutes.")];
  }
  if (/^get\s+pods/.test(raw)) return [L.out("NAME                      READY   STATUS    RESTARTS"), L.out("orders-7d9c6b5f4-2kq8x    1/1     Running   0"), L.out("orders-7d9c6b5f4-x7mzn    1/1     Running   0"), L.dim("pods are Running and CPU is fine… the logs will tell the real story")];
  return [L.err(`kubectl: try 'kubectl rollout history deploy/orders' or 'kubectl rollout undo deploy/orders'`)];
}

function sed(s: ObsState, args: string[]): Out {
  const file = args[args.length - 1];
  const expr = args.find((a) => /^(s\/|\/)/.test(a));
  if (!args.includes("-i") || !expr || !(file in s.files)) return [L.err("usage: sed -i 's/old/new/' <file>   or   sed -i '/pattern/d' <file>")];
  const before = s.files[file];
  let m: RegExpExecArray | null;
  if ((m = /^s\/((?:[^/\\]|\\.)*)\/((?:[^/\\]|\\.)*)\/(g?)$/.exec(expr))) {
    const find = m[1].replace(/\\\//g, "/"), repl = m[2].replace(/\\\//g, "/");
    s.files[file] = before.split("\n").map((l) => (m![3] ? l.split(find).join(repl) : l.replace(find, repl))).join("\n");
  } else if ((m = /^\/((?:[^/\\]|\\.)*)\/d$/.exec(expr))) {
    s.files[file] = before.split("\n").filter((l) => !l.includes(m![1])).join("\n");
  } else return [L.err(`sed: unsupported expression '${expr}'`)];
  if (s.files[file] === before) return [L.warn(`sed: nothing matched in ${file}`)];
  if (file === "config.alloy") s.dirty = true;
  return [L.dim(`${file} updated${file === "config.alloy" ? " · restart Alloy to apply it: docker compose restart alloy" : ""}`)];
}

/** Grafana evaluates the alert rule as time passes */
function evaluate(s: ObsState, out: Out) {
  const a = s.alert;
  if (!a) return;
  const v = evalMetric(s, a.expr);
  const val = Array.isArray(v) && v.length ? v[0].value : 0;
  if (val > a.above) {
    if (a.state === "normal") { a.state = "pending"; a.since = s.now; }
    if (a.state === "pending" && s.now - (a.since ?? s.now) >= a.forSec) {
      a.state = "firing"; a.fired = true;
      const msg = `🔥 [FIRING] ${a.name} · value ${val.toFixed(3)} > ${a.above} · ${hhmmss(s.now)}`;
      s.slack.push(msg);
      out.push(L.red(`💬 #${a.notify}: ${msg}`));
      s.fx.push({ kind: "travel", from: "alert", to: "slack", color: PALETTE.red });
    }
  } else if (a.state !== "normal") {
    if (a.state === "firing") {
      a.resolved = true;
      const msg = `✅ [RESOLVED] ${a.name} · value ${val.toFixed(3)} · ${hhmmss(s.now)}`;
      s.slack.push(msg);
      out.push(L.ok(`💬 #${a.notify}: ${msg}`));
      s.fx.push({ kind: "travel", from: "alert", to: "slack", color: PALETTE.green });
    }
    a.state = "normal"; a.since = null;
  }
}

function exec(s: ObsState, cmd: string, args: string[]): Out {
  switch (cmd) {
    case "help": return help();
    case "ls": return [L.out(Object.keys(s.files).join("  "))];
    case "cat": {
      const f = args[0];
      if (!f) return [L.err("cat: missing file")];
      if (!(f in s.files)) return [L.err(`cat: ${f}: No such file or directory`)];
      return s.files[f].trimEnd().split("\n").map((l) => (/order_id/.test(l) ? L.warn(l) : L.out(l)));
    }
    case "docker": return args[0] === "compose" ? compose(s, args.slice(1)) : [L.err("try: docker compose up -d")];
    case "curl": return curl(s, args);
    case "logcli": return logcli(s, args);
    case "grafana": return grafana(s, args);
    case "kubectl": return kubectl(s, args);
    case "sed": return sed(s, args);
    case "sleep": {
      const sec = dur(args[0], NaN);
      if (Number.isNaN(sec)) return [L.err("usage: sleep 5m")];
      s.now += Math.min(sec, 1800) - 10;
      return [L.dim(`⏱ ${hhmmss(s.now + 10)}`)];
    }
    case "echo": return [L.out(args.join(" "))];
    case "whoami": return [L.out("you · on call tonight")];
    default: return [L.err(`${cmd}: command not found`), L.dim("type `help` to see what this console can do")];
  }
}

export function runObs(prev: ObsState, line: string): RunResult<ObsState> {
  const s = structuredClone(prev);
  s.fx = []; s.read = [];
  const raw = line.trim();
  if (!raw) return { state: s, out: [] };
  if (raw === "clear") return { state: s, out: [], clear: true };
  const [cmd, ...args] = tokenize(raw);
  const out = exec(s, cmd, args);
  s.now += 10;
  evaluate(s, out);
  return { state: s, out };
}

export const obsEngine: LabEngine<ObsState> = {
  init: initObs,
  run: (prev, line) => {
    const res = runObs(prev, line);
    return { ...res, fx: res.state.fx };
  },
  prompt: () => "you@rocket-obs:~$",
  scene: obsScene,
  words: ["help", "clear", "ls", "cat", "docker", "compose", "up", "-d", "ps", "restart", "alloy", "curl", "-s", "localhost:3100/ready", "localhost:3100/loki/api/v1/labels",
    "logcli", "labels", "query", "series", "--analyze-labels", "--since=15m", "--limit=20", "grafana", "datasource", "add", "loki", "http://loki:3100", "panel", "contact", "oncall-slack", "--type", "slack",
    "alert", "create", "list", "--expr", "--above", "--for", "5m", "--notify", "kubectl", "rollout", "history", "undo", "deploy/orders", "sed", "-i", "sleep", "config.alloy", "docker-compose.yml", "PAGE.txt"],
};

export { errShare, streamCount };
