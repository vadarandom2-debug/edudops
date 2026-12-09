import { arrow, box, path, pill, step, svg, text, zone, type Diagram } from "./kit";

// Diagrams for the plain-English lessons in src/data/lessons/plain-basics.ts.
export const D_BASICS: Record<string, Diagram> = {
  "plain-ship-flow": {
    title: "How 'Track My Order' reaches customers",
    caption: "Each change is small and checked by robots. It goes to a few customers first, and if anything looks wrong, one click rolls it back.",
    svg: svg(800, 240, "A change goes from Leo through automatic tests to 5% of customers, then everyone, with a rollback path",
      box(20, 70, 130, 70, { tone: "amber", label: "Leo's change", sub: "one small piece" }),
      box(200, 70, 150, 70, { tone: "violet", label: "Robot tests", sub: "400 tests · 8 min" }),
      box(400, 70, 150, 70, { tone: "cyan", label: "5% of customers", sub: "watch the dashboard" }),
      box(600, 70, 180, 70, { tone: "ok", label: "Everyone", sub: "the feature is live" }),
      arrow(152, 105, 198, 105, { flow: true }), arrow(352, 105, 398, 105, { flow: true }), arrow(552, 105, 598, 105, { flow: true }),
      text(575, 60, "looks good", { anchor: "middle", cls: "tiny", tone: "ok" }),
      path("M475 142C475 210 85 210 85 144", { tone: "danger" }),
      pill(280, 196, "something wrong? roll back in 2 minutes", "danger"),
      text(275, 50, "red = stop, nothing ships", { anchor: "middle", cls: "tiny", tone: "danger" }),
    ),
  },

  "plain-maya-day": {
    title: "Maya's Tuesday at a glance",
    caption: "Building, fixing and improving, all in one day. The 15:30 alert is the only part that's unplanned, and it's handled in six minutes.",
    svg: svg(800, 230, "A timeline of Maya's day from the 09:00 stand-up to the 17:30 cost check",
      arrow(30, 110, 775, 110, { tone: "amber" }),
      ...([
        ["09:00", "Stand-up", "ink"], ["09:30", "Review\nserver code", "violet"], ["11:00", "Fix stuck\npipeline", "amber"],
        ["14:00", "Build a\ntemplate", "cyan"], ["15:30", "Alert!\nRoll back", "danger"], ["16:30", "Postmortem", "pink"], ["17:30", "Cost check", "ok"],
      ] as const).map(([t, l, tone], i) => {
        const x = 70 + i * 110;
        const up = i % 2 === 0;
        return step(x, 110, "", tone) + text(x, up ? 72 : 150, t, { anchor: "middle", cls: "mono", bold: true }) + text(x, up ? 40 : 172, l, { anchor: "middle", cls: "sub" });
      }),
    ),
  },

  "plain-net-journey": {
    title: "The trip your order takes",
    caption: "Seven hops in about 200 milliseconds. Each hop is something a DevOps engineer sets up, and something that can break.",
    svg: svg(800, 250, "Phone to DNS, then over HTTPS to the load balancer, through the firewall to the app servers and the database",
      box(20, 90, 100, 64, { tone: "pink", label: "Your phone", sub: "taps Order" }),
      box(20, 10, 100, 52, { tone: "violet", label: "DNS", sub: "name → IP" }),
      arrow(70, 88, 70, 64, { both: true, tone: "violet" }),
      text(130, 30, "1 · api.rocketpizza.com = 203.0.113.10", { cls: "tiny" }),
      box(220, 90, 120, 64, { tone: "cyan", label: "Load balancer", sub: "port 443" }),
      arrow(122, 122, 218, 122, { flow: true, tone: "cyan" }), pill(170, 104, "HTTPS", "ok"),
      `<rect x="372" y="70" width="14" height="150" rx="4" class="bx danger"/>`,
      text(379, 238, "firewall", { anchor: "middle", cls: "tiny", tone: "danger" }),
      box(420, 40, 120, 44, { tone: "amber", label: "app 1" }),
      box(420, 100, 120, 44, { tone: "amber", label: "app 2" }),
      box(420, 160, 120, 44, { tone: "amber", label: "app 3" }),
      arrow(342, 112, 418, 62, { flow: true }), arrow(342, 122, 418, 122, { flow: true }), arrow(342, 132, 418, 182, { flow: true }),
      box(620, 90, 160, 64, { tone: "ok", label: "Database", sub: "saves the order" }),
      arrow(542, 122, 618, 122, { flow: true }), text(580, 112, "5432", { anchor: "middle", cls: "tiny" }),
      text(700, 190, "→ kitchen screen 🍕", { anchor: "middle", cls: "sub" }),
    ),
  },

  "plain-tcp-handshake": {
    title: "The TCP handshake",
    caption: "Three quick messages, like 'can you hear me?' on a phone call. Only after this does your order get sent.",
    svg: svg(800, 230, "Phone sends SYN, server replies SYN-ACK, phone answers ACK",
      box(60, 20, 140, 44, { tone: "pink", label: "Your phone" }), box(600, 20, 140, 44, { tone: "cyan", label: "Server" }),
      `<line x1="130" y1="64" x2="130" y2="215" class="ln" stroke-dasharray="3 5"/>`,
      `<line x1="670" y1="64" x2="670" y2="215" class="ln" stroke-dasharray="3 5"/>`,
      arrow(132, 90, 668, 115, { tone: "pink", flow: true }), pill(400, 92, "SYN · can you hear me?", "pink"),
      arrow(668, 140, 132, 165, { tone: "cyan", flow: true }), pill(400, 142, "SYN-ACK · yes! can you hear me?", "cyan"),
      arrow(132, 190, 668, 205, { tone: "ok", flow: true }), pill(400, 187, "ACK · yes! let's talk", "ok"),
    ),
  },

  "plain-net-zones": {
    title: "Rocket Pizza's network, with the guest list",
    caption: "Only the load balancer faces the internet. The app and the database sit on a private street, and each firewall rule opens just one door.",
    svg: svg(800, 260, "Internet reaches the load balancer in the public subnet on 443; it reaches app servers on 8080 and the database on 5432 in a private subnet",
      box(20, 100, 110, 60, { label: "Internet", sub: "customers" }),
      zone(170, 30, 170, 200, "PUBLIC 10.0.0.0/24", "cyan"),
      box(190, 100, 130, 60, { tone: "cyan", label: "Load balancer" }),
      zone(390, 30, 390, 200, "PRIVATE 10.0.1.0/24", "violet"),
      box(410, 100, 140, 60, { tone: "amber", label: "App servers" }),
      box(620, 100, 140, 60, { tone: "ok", label: "Database" }),
      arrow(132, 130, 188, 130, { flow: true }), pill(160, 130, "443", "ok"),
      arrow(322, 130, 408, 130, { flow: true }), pill(365, 130, "8080", "ok"),
      arrow(552, 130, 618, 130, { flow: true }), pill(585, 130, "5432", "ok"),
      path("M75 162C75 245 690 245 690 162", { tone: "danger" }),
      pill(380, 224, "internet → database directly: blocked", "danger"),
    ),
  },

  "plain-outside-in": {
    title: "Troubleshoot from the outside in",
    caption: "Check one layer at a time, starting where the customer is. The first layer that fails is where the problem lives.",
    svg: svg(800, 190, "Checks in order: DNS passes, HTTPS times out, port times out, firewall rule found missing",
      ...([
        ["DNS", "dig +short", "resolves ✓", "ok"], ["Website", "curl -sv", "timed out ✗", "danger"],
        ["Port 443", "nc -zv", "timed out ✗", "danger"], ["Firewall", "check the rules", "443 missing!", "amber"],
      ] as const).map(([l, c, r, tone], i) => {
        const x = 20 + i * 195;
        return step(x + 85, 30, i + 1, tone) + box(x, 52, 170, 96, { tone, label: l, sub: `${c}\n${r}` }) + (i < 3 ? arrow(x + 172, 100, x + 193, 100, { flow: true }) : "");
      }),
      text(400, 178, "\"timed out\" usually means a firewall is silently dropping traffic", { anchor: "middle", cls: "sub" }),
    ),
  },
};
