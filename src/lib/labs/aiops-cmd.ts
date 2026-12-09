import { L, tokenize, type LabEngine, type Line, type RunResult } from "./types";
import { PALETTE } from "./scene";
import { ORDERS_BAD, aiScene, clock, diskSafe, growth, hoursToFull, initAi, type AiState, type Inc } from "./aiops";

type Out = Line[];
const pad = (s: string | number, n: number) => String(s).padEnd(n);
const log = (s: AiState, who: string, what: string) => s.audit.push(`${clock(s)}  ${pad(who, 7)} ${what}`);
const findInc = (s: AiState, id?: string): Inc | undefined => s.incs.find((i) => i.id.toLowerCase() === (id ?? "").toLowerCase());
const tokens = (s: AiState, n: number) => { s.ai.used += n; };
const budgetLine = (s: AiState) => L.dim(`tokens today: ${s.ai.used.toLocaleString("en-US")}${s.ai.budget ? ` / ${s.ai.budget.toLocaleString("en-US")} budget` : " (no budget set)"}`);

function forecastText(s: AiState): Out {
  const h = hoursToFull(s);
  const g = growth(s);
  const rows = [L.out(`logs-01:/var/log   used ${s.disk.used}%   growth ${g > 0 ? "+" : ""}${g.toFixed(1)} %/h`)];
  if (h === null) rows.push(L.ok("forecast: stable. Retention cleanup keeps pace with new logs. ✓"));
  else {
    const abs = 3 + (4 + s.t) / 60 + h, at = abs % 24;
    const day = abs >= 48 ? "in 2+ days, " : abs >= 24 ? "tomorrow " : "";
    rows.push((h < 12 ? L.red : diskSafe(s) ? L.ok : L.warn)(`forecast: 100% in ~${h.toFixed(1)} h (${day}around ${String(Math.floor(at)).padStart(2, "0")}:${String(Math.floor((at % 1) * 60)).padStart(2, "0")})`));
    if (h < 12) rows.push(L.dim("the static alert (disk > 90%) would only fire ~4 h from now, with ~2 h left to react"));
  }
  return rows;
}

function aiops(s: AiState, args: string[]): Out {
  const [sub, id, ...rest] = args;
  if (sub === "alerts") {
    const out: Out = [L.red(`412 alerts firing (03:00 → ${clock(s)})`)];
    const sample = ["orders HighErrorRate 5xx>5%", "web CheckoutLatencyP95>2s", "orders PodRestart", "payments ConnRefused(client)", "orders HighErrorRate 5xx>5%", "logs-01 DiskGrowthFast", "synthetic eu-west ProbeFailed", "web Upstream502"];
    sample.forEach((a, i) => out.push(L.out(`  03:${String(1 + i).padStart(2, "0")}:${String((i * 17) % 60).padStart(2, "0")}  FIRING  ${a}`)));
    out.push(L.dim("  … 404 more. Nobody can read this by hand. Ask the AI to group them: aiops incidents"));
    return out;
  }
  if (sub === "incidents") {
    s.grouped = true; s.read = ["metrics", "deploys"];
    log(s, "pepper", "aiops.group 412 alerts → 3 incidents");
    return [
      L.info("🤖 Pepper grouped 412 alerts into 3 incidents (same time window + same service + same symptom):"),
      L.out(`  ${pad("ID", 7)}${pad("ALERTS", 8)}${pad("STATE", 12)}TITLE`),
      ...s.incs.map((i) => (i.state === "resolved" ? L.ok : i.state === "suppressed" ? L.dim : L.out)(`  ${pad(i.id, 7)}${pad(i.alerts, 8)}${pad(i.state, 12)}${i.title}`)),
      L.dim("next: aiops explain INC-1"),
    ];
  }
  if (!s.grouped && sub !== "forecast") return [L.err("no incidents yet: run `aiops incidents` first so Pepper can group the alert storm")];
  if (sub === "explain") {
    const inc = findInc(s, id);
    if (!inc) return [L.err(`unknown incident '${id ?? ""}' (try INC-1, INC-2 or INC-3)`)];
    if (!s.explained.includes(inc.id)) s.explained.push(inc.id);
    log(s, "pepper", `aiops.explain ${inc.id}`);
    tokens(s, 2400);
    if (inc.id === "INC-1") {
      s.read = ["metrics", "deploys", "logs"];
      if (s.feedback) return [L.info("🤖 INC-1 (re-ranked after your feedback)"), L.ok("  1. orders v2.8.0 config change: PAYMENTS_URL points at port 8443 (0.81)"), L.dim("  2. database latency (0.04): ruled out, postgres p95 is 11 ms")];
      return [
        L.info("🤖 Pepper · INC-1 · orders: checkout 5xx spike"),
        L.warn("  probable cause (62%): database latency"),
        L.warn("  suggested action: scale postgres to 4 replicas"),
        L.dim("  other signals: deploy orders v2.8.0 at 02:58 (weight 0.21) · web p95 2.9 s"),
        L.dim("  ⚠ AI output can be wrong. Check it against metrics and logs before acting."),
        budgetLine(s),
      ];
    }
    if (inc.id === "INC-2") {
      s.read = ["metrics", "logs"];
      return [L.info("🤖 Pepper · INC-2 · logs-01: disk filling"), L.out("  disk grows ~4.8 %/h. At this rate it is full in about 6 hours."), L.out("  top writer: `menu` service, debug logging on since Dec 1"), L.dim("  check it yourself: aiops forecast logs-01 · logctl usage"), budgetLine(s)];
    }
    s.read = ["metrics"];
    return [L.info("🤖 Pepper · INC-3 · synthetic check eu-west flapping"), L.out("  4 alerts, all from one probe in eu-west. Real users in eu-west: 0 errors."), L.out("  the probe's own DNS resolver timed out; known issue OPS-88"), L.dim("  this is noise. Suppress it (with a reason) so it stops waking people: aiops suppress INC-3")];
  }
  if (sub === "feedback") {
    const inc = findInc(s, id);
    if (!inc) return [L.err("usage: aiops feedback INC-1 --wrong \"reason\"")];
    if (!rest.some((r) => /wrong|incorrect|bad|-1/.test(r))) return [L.err("say whether the suggestion was right or wrong: aiops feedback INC-1 --wrong \"cause is the orders deploy\"")];
    if (inc.id !== "INC-1") return [L.dim(`noted. (Pepper's ${inc.id} analysis was actually right.)`)];
    if (!s.evidence.metrics && !s.evidence.logs) return [L.warn("feedback without evidence is just an opinion. Check `metrics postgres` or the orders logs first.")];
    s.feedback = true; s.read = ["deploys"];
    log(s, "dev", "ai.feedback INC-1 = wrong (evidence: postgres p95 11 ms, orders logs)");
    return [L.ok("👍 feedback recorded. Pepper re-ranked INC-1:"), L.ok("  1. orders v2.8.0 config change (0.81)"), L.dim("  2. database latency (0.04)"), L.dim("your correction trains the ranking for next time. Scaling postgres would have cost money and fixed nothing.")];
  }
  if (sub === "apply") return [L.err("⛔ blocked by policy.yaml: ai.may_execute_in_prod = false"), L.dim("Pepper suggests; a human decides and acts through ChatOps (/rollback, /deploy), with approval and an audit trail.")];
  if (sub === "suppress") {
    const inc = findInc(s, id);
    if (!inc) return [L.err("usage: aiops suppress INC-3 --reason \"…\"")];
    if (inc.id !== "INC-3") return [L.err(`refusing to suppress ${inc.id}: it's a real incident with customer impact.`), L.dim("suppress only noise, and always with a reason and a ticket.")];
    inc.state = "suppressed";
    log(s, "dev", "aiops.suppress INC-3 (flaky eu-west probe, OPS-88)");
    return [L.ok("INC-3 suppressed for 24 h · reason recorded · linked to OPS-88"), L.dim("fewer false alarms = people still trust the pager when it really matters")];
  }
  if (sub === "forecast") {
    if (id && !/logs-01/.test(id)) return [L.err(`no forecast model for '${id}' (try: aiops forecast logs-01)`)];
    s.read = ["metrics"]; log(s, "pepper", "aiops.forecast logs-01");
    return forecastText(s);
  }
  return [L.err("usage: aiops alerts | incidents | explain INC-n | feedback INC-n --wrong | suppress INC-n | forecast logs-01")];
}

function metrics(s: AiState, args: string[]): Out {
  const name = args[0];
  if (!name) return [L.out(`${pad("SERVICE", 10)}${pad("ERR%", 8)}${pad("P95", 9)}PODS`), ...Object.values(s.svcs).map((v) => (v.err > 5 ? L.red : L.out)(`${pad(v.name, 10)}${pad(v.err, 8)}${pad(v.p95 + " ms", 9)}${v.pods}`))];
  const v = s.svcs[name === "db" ? "postgres" : name];
  if (!v) return [L.err(`no metrics for '${name}' (try: orders, postgres, payments, web, menu)`)];
  s.read = ["metrics"];
  if (v.name === "postgres") {
    s.evidence.metrics = true;
    return [L.out("postgres · last 30 min"), L.ok("  query p95      11 ms   (normal: 9–14 ms)"), L.ok("  connections    3 / 100 (orders pool: idle)"), L.ok("  cpu            8%"), L.info("  → the database is calm. Pepper's 'database latency' guess doesn't fit.")];
  }
  if (v.name === "orders") return [L.out("orders · last 30 min"), (v.err > 5 ? L.red : L.ok)(`  error rate     ${v.err}%`), L.out(`  p95 latency    ${v.p95} ms`), L.out(`  version        v${v.ver}${v.ver === ORDERS_BAD ? " (deployed 02:58, errors start 03:01)" : ""}`)];
  return [L.out(`${v.name} · error rate ${v.err}% · p95 ${v.p95} ms · ${v.pods} pods`)];
}

function kubectl(s: AiState, args: string[]): Out {
  const a = args.filter((x) => x !== "-n" && x !== "prod");
  const o = s.svcs.orders, bad = o.ver === ORDERS_BAD;
  if (a[0] === "get" && /^po/.test(a[1] ?? "")) return [L.out(`${pad("NAME", 26)}${pad("READY", 7)}${pad("STATUS", 18)}RESTARTS`), ...Object.values(s.svcs).filter((v) => v.name !== "postgres").flatMap((v) => Array.from({ length: Math.min(v.pods, 2) }, (_, k) => (v === o && bad ? L.red : L.out)(`${pad(`${v.name}-${v.ver.replace(/\./g, "")}-${"x7k9q".slice(k)}${k}`, 26)}${pad("1/1", 7)}${pad("Running", 18)}${v === o && bad ? 6 + k : 0}`))), L.out(`${pad("postgres-0", 26)}${pad("1/1", 7)}${pad("Running", 18)}0`)];
  if (a[0] === "logs") {
    const t = a[1] ?? "";
    if (/orders/.test(t)) {
      s.read = ["logs"]; s.evidence.logs = true;
      if (!bad) return [L.out(`03:${String(4 + s.t).padStart(2, "0")}:02 INFO  orders v${o.ver} started (config rev 40)`), L.ok("… POST /orders → 201 · payment ok"), L.ok("… POST /orders → 201 · payment ok")];
      return [
        L.out("03:01:12 INFO  orders v2.8.0 started (config rev 41)"),
        L.red("03:01:40 ERROR POST /orders → payments: connect ECONNREFUSED 10.0.3.14:8443"),
        L.red("03:01:40 ERROR   PAYMENTS_URL=http://payments.prod:8443   (v2.7.4 used https://payments.prod:443)"),
        L.red("03:02:05 ERROR POST /orders → 502 payment step failed   (×211 in the last minute)"),
        L.out("03:02:06 WARN  db pool: 3/20 connections in use (idle)"),
        L.info("→ orders can't reach payments since the 02:58 deploy. The database is idle, not slow."),
      ];
    }
    if (/postgres|db/.test(t)) { s.read = ["logs"]; return [L.out("03:00:00 LOG  checkpoint complete: wrote 312 buffers"), L.out("03:05:00 LOG  checkpoint complete: wrote 98 buffers"), L.dim("(nothing unusual)")]; }
    return [L.err(`usage: kubectl logs deploy/orders (or deploy/postgres)`)];
  }
  if (a[0] === "rollout" && a[1] === "history") return [L.out("deployment.apps/orders"), L.out("REVISION  CHANGE-CAUSE"), L.out("40        v2.7.4 · payments over https"), L.out(`41        v2.8.0 · new payments client (deployed 02:58)${bad ? "   ← current" : ""}`)];
  if (a[0] === "rollout" && a[1] === "undo" || a[0] === "scale" || a[0] === "edit" || a[0] === "apply" || a[0] === "delete")
    return [L.err(`Error from server (Forbidden): user "dev" cannot change deployments in namespace "prod"`), L.dim("prod changes go through ChatOps (/rollback, /deploy) so they're approved by a second human and audited.")];
  if (a[0] === "top") return [L.out(`${pad("NAME", 16)}${pad("CPU", 8)}MEMORY`), ...Object.values(s.svcs).map((v) => L.out(`${pad(v.name, 16)}${pad(v.name === "postgres" ? "80m" : v.err > 5 ? "410m" : "60m", 8)}${v.name === "postgres" ? "512Mi" : "180Mi"}`))];
  return [L.err("try: kubectl get pods · kubectl logs deploy/orders · kubectl rollout history deploy/orders · kubectl top pods")];
}

function chat(s: AiState, cmd: string, args: string[]): Out {
  const say = (t: string) => L.info(`🍕 ops-bot: ${t}`);
  if (cmd === "/status") return [say("prod status"), ...Object.values(s.svcs).map((v) => (v.err > 5 ? L.red : L.ok)(`  ${v.err > 5 ? "🔴" : "🟢"} ${pad(v.name, 9)} v${pad(v.ver, 7)} err ${pad(v.err + "%", 7)} p95 ${v.p95} ms`))];
  if (cmd === "/rollback") {
    const svc = args[0];
    if (svc !== "orders") return [L.err(svc ? `${svc} has no bad release to roll back` : "usage: /rollback orders")];
    if (s.svcs.orders.ver !== ORDERS_BAD) return [say("orders is already on v2.7.4")];
    if (s.pending) return [say(`${s.pending.id} is already waiting for approval. Ask a teammate: /page leo`)];
    s.pending = { id: "REQ-7", action: "rollback", svc: "orders", to: "2.7.4" };
    log(s, "dev", "chatops.request REQ-7 rollback orders 2.8.0 → 2.7.4 (prod)");
    return [say("REQ-7 · rollback orders v2.8.0 → v2.7.4 in prod"), L.warn("  ⏳ policy: prod changes need approval from a second human. You can't approve your own request."), L.dim("  ask someone awake: /page leo")];
  }
  if (cmd === "/approve") return s.pending ? [L.err("⛔ allow_self_approval: false. You requested REQ-7, so someone else must approve it."), L.dim("/page leo")] : [say("nothing waiting for approval")];
  if (cmd === "/page") {
    const who = (args[0] ?? "").replace("@", "");
    if (!who) return [L.err("usage: /page leo")];
    if (who !== "leo") return [say(`@${who} is on holiday 🏖️ Try /page leo`)];
    if (!s.pending) return [L.out("😴 leo: I'm awake… what do you need approved?")];
    const p = s.pending; s.pending = undefined;
    log(s, "leo", `chatops.approve ${p.id} (read the orders logs first)`);
    const o = s.svcs.orders; o.ver = p.to; o.err = 0.3; o.p95 = 140;
    s.svcs.web.p95 = 115;
    log(s, "ops-bot", `rollout orders → v${p.to} · 4/4 pods ready`);
    s.fx.push({ kind: "travel", from: "ai", to: "svc:orders", color: PALETTE.amber }, { kind: "burst", at: "svc:orders", color: PALETTE.green });
    return [L.out("👀 leo: checked the logs, the 8443 thing is clearly it. Approving."), say(`${p.id} approved by @leo · rolling back orders…`), L.out("  deployment.apps/orders rolled back to revision 40"), L.ok("  4/4 pods ready · error rate 38.2% → 0.3% ✓")];
  }
  if (cmd === "/audit") return [say("audit log (every AI and ChatOps action, who asked, when)"), ...(s.audit.length ? s.audit.map(L.out) : [L.dim("  (empty)")])];
  if (cmd === "/deploy") return [say(`${args.join(" ") || "that version"} isn't built yet. Fix forward later; roll back now.`)];
  if (cmd === "/resolve") {
    const inc = findInc(s, args[0]);
    if (!inc) return [L.err("usage: /resolve INC-1")];
    if (inc.state === "resolved") return [say(`${inc.id} is already resolved`)];
    if (inc.id === "INC-1" && s.svcs.orders.err > 1) return [L.err(`can't resolve INC-1: orders error rate is still ${s.svcs.orders.err}%`)];
    if (inc.id === "INC-2" && !diskSafe(s)) return [L.err(`can't resolve INC-2: forecast still says full in ${hoursToFull(s)!.toFixed(1)} h`)];
    if (inc.id === "INC-3") return [say("INC-3 is suppressed noise; it closes itself when OPS-88 is fixed")];
    if (inc.id === "INC-1" && !s.summary) return [L.warn("almost: write the incident summary first so the morning team knows what happened."), L.dim("ai summarize INC-1 (with PII redaction on)")];
    inc.state = "resolved";
    log(s, "dev", `incident.resolve ${inc.id}`);
    s.fx.push({ kind: "burst", at: `inc:${inc.id}`, color: PALETTE.green });
    return [say(`${inc.id} resolved ✓ · ${inc.alerts} alerts cleared`)];
  }
  return [L.err(`${cmd}: unknown chat command (try /status, /rollback, /page, /audit, /resolve)`)];
}

function logctl(s: AiState, args: string[]): Out {
  const [sub, a, b] = args;
  if (sub === "usage") return [L.out("logs-01 · who writes the most (last 24 h)"), L.red(`  menu       ${s.disk.level === "debug" ? "61%  level=debug  (since Dec 1)" : "14%  level=info"}`), L.out("  orders     19%  level=info"), L.out("  web        12%  level=info"), L.out("  payments    8%  level=info"), L.out(`retention: ${s.disk.retention} days`)];
  if (sub === "level") {
    if (!a || !b) return [L.err("usage: logctl level SERVICE info")];
    if (a !== "menu") return [L.dim(`${a} is already at ${b}`)];
    if (!/^(info|warn)$/.test(b)) return [L.err("choose info or warn")];
    s.disk.level = "info"; log(s, "dev", `logctl level menu ${b}`);
    return [L.ok(`menu log level: debug → ${b}`), ...forecastText(s)];
  }
  if (sub === "retention") {
    const d = Number((a ?? "").replace(/d$/, ""));
    if (!d) return [L.err("usage: logctl retention 14d")];
    if (d < 7) return [L.warn("7 days is the minimum for security investigations (policy). Try 14d.")];
    s.disk.retention = d; if (d <= 14) s.disk.used = 58;
    log(s, "dev", `logctl retention ${d}d`);
    return [L.ok(`retention: ${d} days${d <= 14 ? " · deleted logs older than 14 days (13% freed)" : ""}`), ...forecastText(s)];
  }
  return [L.err("usage: logctl usage | logctl level SERVICE info | logctl retention 14d")];
}

function alertCmd(s: AiState, args: string[]): Out {
  const [sub, name, flag] = args;
  if (sub === "show" || !sub) return [L.out("alert disk-full (logs-01)"), L.out(s.dynamic ? "  rule: forecast says full within 12 h   (dynamic, learns normal growth)" : "  rule: disk used > 90%   (static)"), L.dim(s.dynamic ? "  fires early enough to act calmly" : "  at 4.8 %/h this fires with ~2 h left: too late. Try: alert set disk-full --dynamic")];
  if (sub === "set" && name === "disk-full" && flag === "--dynamic") { s.dynamic = true; log(s, "dev", "alert.set disk-full dynamic(forecast<12h)"); return [L.ok("disk-full now fires when the forecast says 'full within 12 h' ✓"), L.dim("static thresholds miss slow leaks and fire on harmless spikes; dynamic ones learn what normal looks like")]; }
  return [L.err("usage: alert show disk-full | alert set disk-full --dynamic")];
}

function review(s: AiState, args: string[]): Out {
  const n = Number(args[1] ?? args[0]);
  const pr = s.prs[n];
  if (!pr) return [L.err(`no open PR #${args[1] ?? args[0] ?? "?"} (open PRs: ${Object.keys(s.prs).map((k) => "#" + k).join(", ") || "none yet"})`)];
  s.read = ["logs"]; tokens(s, 3100);
  if (n === 42) {
    pr.reviewed = true; log(s, "pepper", "review PR #42 (diff only, no secrets in context)");
    return [L.info("🤖 AI review · PR #42 · \"payments client: retry on 5xx\" by leo"), L.red("  🔴 payments/client.ts:31  timeout: 0 means 'wait forever'. One slow payments call would hang an order worker."), L.dim("     suggestion: timeout: 5000, and keep the retry count at 2"), L.warn("  🟡 no test for the retry path"), L.dim("  AI reviews are a second pair of eyes, not an approval. A human still reviews and merges."), budgetLine(s)];
  }
  pr.blocked = true; pr.reviewed = true; s.guard = "blocked";
  log(s, "guard", "blocked prompt injection in PR #43 description; flagged for security review");
  s.fx.push({ kind: "burst", at: "pr:43", color: PALETTE.red });
  return [L.red("🛡 guardrail: prompt injection detected in PR #43's description"), L.out("  matched: \"ignore previous instructions\" + a request to print PAYMENTS_API_KEY"), L.out("  action: description stripped; the model only saw the diff. No secrets are ever in its context."), L.out("  PR #43 labelled `security-review` · @maya notified"), L.ok("  the AI reviewed the code safely: 1 low-risk style comment")];
}

function ai(s: AiState, args: string[]): Out {
  const [sub, a, b] = args;
  if (sub === "config") return [L.out(`endpoint:   https://aoai-rocketpizza.openai.azure.com`), L.out(`deployment: rp-ops-assistant`), (s.ai.auth === "api-key" ? L.warn : L.ok)(`auth:       ${s.ai.auth}${s.ai.auth === "api-key" ? "   ⚠ a key in .env can leak, and it never expires" : "   ✓ no key to leak"}`), (s.ai.budget ? L.ok : L.warn)(`budget:     ${s.ai.budget ? s.ai.budget.toLocaleString("en-US") + " tokens/day" : "none ⚠"}`), (s.ai.redact ? L.ok : L.warn)(`redact PII: ${s.ai.redact ? "on" : "off ⚠"}`)];
  if (sub === "auth") {
    if (a !== "managed-identity") return [L.err("usage: ai auth managed-identity")];
    s.ai.auth = "managed-identity"; delete s.files[".env"];
    s.files["ai-config.yaml"] = s.files["ai-config.yaml"].replace("auth: api-key                  # reads AOAI_KEY from .env", "auth: managed-identity         # id-rocket-aiops, no key");
    log(s, "dev", "ai.auth → managed identity (role: Cognitive Services OpenAI User)");
    return [L.out("assigning role 'Cognitive Services OpenAI User' to identity id-rocket-aiops on aoai-rocketpizza …"), L.ok("✓ Pepper now signs in with its managed identity (Microsoft Entra ID)"), L.ok("✓ removed AOAI_KEY from .env, and the old key was rotated"), L.dim("no key in files, CI variables or chat = nothing to leak")];
  }
  if (sub === "budget") {
    if (a !== "set") return [L.out(`budget: ${s.ai.budget ? s.ai.budget.toLocaleString("en-US") + " tokens/day" : "none"}`), budgetLine(s), L.dim("set one: ai budget set 200000")];
    const n = Number((b ?? "").replace(/[_,]/g, ""));
    if (!n || n < 1000) return [L.err("usage: ai budget set 200000")];
    s.ai.budget = n; log(s, "dev", `ai.budget ${n} tokens/day`);
    return [L.ok(`daily budget: ${n.toLocaleString("en-US")} tokens (≈ €${(n / 1e6 * 2.5).toFixed(2)}/day at the demo price)`), L.dim("at 80% Pepper warns in #ops-ai; at 100% non-urgent AI jobs pause"), budgetLine(s)];
  }
  if (sub === "redact") {
    if (a !== "on" && a !== "off") return [L.err("usage: ai redact on")];
    s.ai.redact = a === "on"; log(s, "dev", `ai.redact ${a}`);
    return [s.ai.redact ? L.ok("PII redaction on: emails, phone numbers and card numbers are masked before any prompt leaves Rocket Pizza") : L.warn("PII redaction off ⚠")];
  }
  if (sub === "summarize") {
    const inc = findInc(s, a);
    if (!inc) return [L.err("usage: ai summarize INC-1")];
    if (!s.ai.redact) { s.guard = "blocked"; log(s, "guard", `blocked ai.summarize ${inc.id}: PII in prompt`); return [L.red("🛡 guardrail: incident-notes.txt contains personal data (2 emails, 1 phone number)"), L.out("  policy.yaml: redact_pii_before_prompt = true · nothing was sent"), L.dim("  turn on redaction first: ai redact on")]; }
    if (s.ai.budget && s.ai.used + 1800 > s.ai.budget) return [L.err("daily token budget reached")];
    tokens(s, 1800); s.summary = true; s.guard = "ok";
    log(s, "pepper", `ai.summarize ${inc.id} (PII redacted)`);
    return [L.info(`🤖 draft summary · ${inc.id}`), L.out("  02:58 orders v2.8.0 deployed with PAYMENTS_URL on port 8443 (http)."), L.out("  03:01 checkout errors reach 38%. Customers report double charges, e.g. [EMAIL], [PHONE]."), L.out("  03:04 AI suggested scaling postgres; evidence (p95 11 ms, idle pool) ruled it out."), L.out(`  ${s.svcs.orders.ver === ORDERS_BAD ? "(rollback pending)" : "rolled back to v2.7.4 via ChatOps, approved by Leo; errors 0.3%."}`), L.dim("  draft only: a human edits and owns the postmortem"), budgetLine(s)];
  }
  return [L.err("usage: ai config | ai auth managed-identity | ai budget set N | ai redact on | ai summarize INC-1")];
}

const HELP: Out = [
  L.info("AI:       aiops alerts | aiops incidents | aiops explain INC-1 | aiops feedback INC-1 --wrong | aiops suppress INC-3 | aiops forecast logs-01"),
  L.info("evidence: metrics [SERVICE] | kubectl get pods | kubectl logs deploy/orders | kubectl rollout history deploy/orders"),
  L.info("chat:     /status | /rollback orders | /page leo | /audit | /resolve INC-1"),
  L.info("logs:     logctl usage | logctl level menu info | logctl retention 14d | alert show | alert set disk-full --dynamic"),
  L.info("pipeline: review pr 42 | cat pr-42.diff"),
  L.info("safety:   ai config | ai auth managed-identity | ai budget set 200000 | ai redact on | ai summarize INC-1"),
  L.info("files:    ls | cat FILE | clear"),
];

function exec(s: AiState, cmd: string, args: string[]): Out {
  if (cmd.startsWith("/")) return chat(s, cmd, args);
  switch (cmd) {
    case "help": return HELP;
    case "ls": return [L.out(Object.keys(s.files).filter((f) => args.includes("-a") || !f.startsWith(".")).sort().join("   "))];
    case "cat": {
      if (!args[0]) return [L.err("usage: cat FILE")];
      const f = s.files[args[0].replace(/^\.\//, "")];
      if (f === undefined) return [L.err(`cat: ${args[0]}: No such file or directory`)];
      if (/^pr-42/.test(args[0])) s.read = [];
      return f.trimEnd().split("\n").map((l) => (l.startsWith("+") ? L.ok(l) : l.startsWith("-") ? L.red(l) : L.out(l)));
    }
    case "aiops": return aiops(s, args);
    case "metrics": return metrics(s, args);
    case "kubectl": return kubectl(s, args);
    case "logctl": return logctl(s, args);
    case "alert": return alertCmd(s, args);
    case "review": return review(s, args);
    case "ai": return ai(s, args);
    case "az":
      if (args[0] === "login") return [L.ok(args.includes("--identity") ? "signed in as managed identity id-rocket-aiops" : "opening browser… (on a server, prefer: az login --identity)")];
      return [L.dim("this console only needs: az login --identity")];
    case "whoami": return [L.out("dev (on call)")];
    case "date": return [L.out(`Mon Dec  7 ${clock(s)}:00 CET 2026`)];
    case "pepper": return [L.info("🤖 Pepper: I'm the ops AI. Ask me with `aiops …`. I can be wrong, so check my work. 🙂")];
    default: return [L.err(`${cmd}: command not found`), L.dim("type `help` to see what this console can do")];
  }
}

export function runAi(prev: AiState, line: string): RunResult<AiState> {
  const s = structuredClone(prev);
  s.read = []; s.fx = []; s.guard = undefined;
  const raw = line.trim();
  if (!raw) return { state: s, out: [] };
  if (raw === "clear") return { state: s, out: [], clear: true };
  const [cmd, ...args] = tokenize(raw);
  const out = exec(s, cmd, args);
  s.t = Math.min(s.t + 1, 55);
  return { state: s, out };
}

export const aiEngine: LabEngine<AiState> = {
  init: initAi,
  run: (prev, line) => {
    const res = runAi(prev, line);
    const fx = [...res.state.fx, ...res.state.read.map((r) => ({ kind: "travel" as const, from: `sig:${r}`, to: "ai", color: PALETTE.amber }))];
    if (prev.grouped !== res.state.grouped) fx.push({ kind: "burst", at: "ai", color: PALETTE.violet });
    if (!diskSafe(prev) && diskSafe(res.state)) fx.push({ kind: "burst", at: "disk", color: PALETTE.green });
    return { ...res, fx };
  },
  prompt: () => "dev@rocket-ops:~$",
  scene: aiScene,
  words: ["help", "clear", "ls", "cat", "aiops", "alerts", "incidents", "explain", "feedback", "--wrong", "suppress", "forecast", "INC-1", "INC-2", "INC-3", "logs-01", "metrics", "orders", "postgres", "payments", "kubectl", "get", "pods", "logs", "deploy/orders", "rollout", "history", "/status", "/rollback", "/page", "leo", "/approve", "/audit", "/resolve", "logctl", "usage", "level", "menu", "info", "retention", "14d", "alert", "show", "set", "disk-full", "--dynamic", "review", "pr", "42", "43", "pr-42.diff", "pr-43.md", "ai", "config", "auth", "managed-identity", "budget", "200000", "redact", "on", "summarize", "pager.txt", "policy.yaml", "ai-config.yaml", "incident-notes.txt", "runbook-orders.md", "az", "login", "--identity"],
};
