import { arrow, box, icon, path, pill, svg, text, zone, type Diagram, type Tone } from "./kit";

/** A numbered/marked circle with a tinted fill, so the text inside stays readable. */
const num = (cx: number, cy: number, n: number | string, tone: Tone = "amber") =>
  `<circle cx="${cx}" cy="${cy}" r="13" class="pill ${tone}"/>` + text(cx, cy + 4.5, String(n), { anchor: "middle", cls: "tiny", bold: true, tone });

// Diagrams for the pipeline/monitoring lessons and the Docker module.

export const D_DELIVERY: Record<string, Diagram> = {
  "delivery-pipeline": {
    title: "What happens after git push",
    caption: "Every push goes through the same three gates in the same order. If one fails, nothing after it runs.",
    svg: svg(800, 240, "Push, then Test, Build and Deploy; any failure stops the pipeline",
      text(400, 34, "every push runs the same checks, in the same order", { anchor: "middle", cls: "sub" }),
      box(30, 60, 160, 70, { label: "git push", sub: "Leo's change" }),
      box(223, 60, 160, 70, { tone: "amber", label: "1 · Test", sub: "npm test · ~3 min" }),
      box(416, 60, 160, 70, { tone: "violet", label: "2 · Build", sub: "Docker image · ~2 min" }),
      box(609, 60, 160, 70, { tone: "ok", label: "3 · Deploy", sub: "main only · ~2 min" }),
      arrow(192, 95, 221, 95, { flow: true }),
      arrow(385, 95, 414, 95, { flow: true }),
      arrow(578, 95, 607, 95, { flow: true }),
      arrow(303, 132, 303, 168, { tone: "danger" }),
      arrow(496, 132, 496, 168, { tone: "danger" }),
      box(223, 170, 353, 50, { tone: "danger", label: "Fails? Stop and tell Leo", sub: "broken code never reaches customers" }),
      arrow(689, 132, 689, 168, { tone: "ok", flow: true }),
      icon(689, 186, "🍕", 22),
      text(689, 220, "customers", { anchor: "middle", cls: "sub" }),
    ),
  },
  "delivery-golden-signals": {
    title: "The four golden signals",
    caption: "A good dashboard starts with these four numbers. Each one answers a simple question about your customers' experience.",
    svg: svg(800, 250, "Dashboard with latency, traffic, errors and saturation",
      ...([
        [30, "amber", "⏱️", "Latency", "how long one\norder takes", "p95 · 0.8 s"],
        [220, "cyan", "📈", "Traffic", "how many orders\nper minute", "420 / min"],
        [410, "danger", "⚠️", "Errors", "how many\norders fail", "0.3 %"],
        [600, "violet", "🔥", "Saturation", "how full the\novens are", "CPU 72 %"],
      ] as const).map(([x, tone, emoji, title, sub, metric]) =>
        box(x, 30, 170, 180, { tone }) +
        icon(x + 85, 62, emoji, 24) +
        text(x + 85, 108, title, { anchor: "middle", bold: true }) +
        text(x + 85, 130, sub, { anchor: "middle", cls: "sub" }) +
        text(x + 85, 192, metric, { anchor: "middle", cls: "mono", bold: true, tone })),
      text(400, 238, "watch these four and you catch most problems", { anchor: "middle", cls: "sub" }),
    ),
  },
};

export const D_DOCKER: Record<string, Diagram> = {
  "docker-vm-vs-container": {
    title: "Virtual machines vs containers",
    caption: "Each VM carries a whole guest operating system. Containers share the host's kernel, so they are tiny and start in about a second.",
    svg: svg(800, 300, "Virtual machines each have a guest OS; containers share one host OS",
      text(200, 24, "Virtual machines · GBs, minutes", { anchor: "middle", bold: true }),
      text(600, 24, "Containers · MBs, seconds", { anchor: "middle", bold: true }),
      ...[40, 150, 260].map((x, i) =>
        box(x, 40, 100, 36, { tone: "amber", label: `App ${"ABC"[i]}` }) +
        box(x, 80, 100, 36, { label: "Libraries" }) +
        box(x, 120, 100, 36, { tone: "danger", label: "Guest OS" })),
      box(40, 160, 320, 36, { label: "Hypervisor" }),
      box(40, 200, 320, 36, { label: "Host operating system" }),
      box(40, 240, 320, 36, { label: "Server hardware" }),
      text(600, 60, "no guest OS inside each box", { anchor: "middle", cls: "sub" }),
      ...[440, 550, 660].map((x, i) =>
        box(x, 80, 100, 36, { tone: "amber", label: `App ${"ABC"[i]}` }) +
        box(x, 120, 100, 36, { label: "Libraries" })),
      box(440, 160, 320, 36, { tone: "cyan", label: "Docker engine" }),
      box(440, 200, 320, 36, { tone: "ok", label: "Host OS · one shared kernel" }),
      box(440, 240, 320, 36, { label: "Server hardware" }),
      `<line x1="400" y1="40" x2="400" y2="276" class="ln" stroke-dasharray="4 6"/>`,
    ),
  },
  "docker-architecture": {
    title: "Client, daemon and registry",
    caption: "You type commands into the client. The daemon does the real work. Registries are the shops where images are stored and shared.",
    svg: svg(800, 295, "Docker client talks to the daemon, which pulls and pushes images from registries",
      zone(20, 40, 230, 220, "YOUR TERMINAL", "amber"),
      box(40, 90, 190, 64, { tone: "amber", label: "Docker client", sub: "docker build · run · pull" }),
      text(135, 196, "you type\ncommands here", { anchor: "middle", cls: "sub" }),
      zone(290, 40, 280, 220, "DOCKER HOST", "violet"),
      box(310, 70, 240, 56, { tone: "violet", label: "Docker daemon", sub: "dockerd does the work" }),
      box(310, 150, 110, 60, { tone: "cyan", label: "Images", sub: "the recipes" }),
      box(440, 150, 110, 60, { tone: "ok", label: "Containers", sub: "running copies" }),
      arrow(365, 128, 365, 148),
      arrow(495, 128, 495, 148),
      arrow(422, 180, 438, 180),
      zone(610, 40, 170, 220, "REGISTRIES", "pink"),
      box(625, 80, 140, 64, { tone: "pink", label: "Docker Hub", sub: "public images" }),
      box(625, 170, 140, 64, { tone: "pink", label: "ACR", sub: "private, in Azure" }),
      arrow(232, 112, 308, 98, { flow: true, tone: "amber" }),
      arrow(552, 98, 623, 112, { flow: true, tone: "pink", both: true }),
      arrow(552, 110, 623, 190, { flow: true, tone: "pink", both: true }),
      text(400, 285, "docker run nginx → client asks daemon → daemon pulls the image → starts a container", { anchor: "middle", cls: "sub" }),
    ),
  },
  "docker-lifecycle": {
    title: "A container's life",
    caption: "A container is created from an image, runs, can be paused or stopped and started again, and is finally removed.",
    svg: svg(800, 210, "Image to created, running, stopped, removed; running can be paused",
      box(30, 70, 120, 56, { label: "Image", sub: "nginx:alpine" }),
      box(185, 70, 120, 56, { tone: "cyan", label: "Created", sub: "docker create" }),
      box(340, 70, 120, 56, { tone: "ok", label: "Running", sub: "docker run" }),
      box(495, 70, 120, 56, { tone: "amber", label: "Stopped", sub: "docker stop" }),
      box(650, 70, 120, 56, { tone: "danger", label: "Removed", sub: "docker rm" }),
      arrow(152, 98, 183, 98, { flow: true }),
      arrow(307, 98, 338, 98, { flow: true }),
      arrow(462, 98, 493, 98, { flow: true }),
      arrow(617, 98, 648, 98, { flow: true }),
      path("M555 68C540 30 420 30 405 68", { lx: 480, ly: 34, label: "docker start" }),
      box(340, 150, 120, 46, { tone: "violet", label: "Paused", sub: "pause / unpause" }),
      arrow(400, 128, 400, 148, { both: true }),
    ),
  },
  "docker-layers": {
    title: "An image is a stack of layers",
    caption: "Each Dockerfile line adds a layer. On a rebuild Docker reuses every layer below the first one that changed, which is why dependency files are copied before the code.",
    svg: svg(800, 300, "Six Dockerfile layers and which ones are rebuilt after a change",
      text(470, 30, "you edit server.js", { anchor: "middle", cls: "sub", bold: true }),
      text(660, 30, "you edit package.json", { anchor: "middle", cls: "sub", bold: true }),
      ...([
        ["FROM node:22-slim", "ink", true, true],
        ["WORKDIR /app", "ink", true, true],
        ["COPY package*.json ./", "cyan", true, false],
        ["RUN npm ci", "amber", true, false],
        ["COPY . .", "pink", false, false],
        ['CMD ["node", "server.js"]', "violet", false, false],
      ] as const).map(([label, tone, a, b], i) => {
        const y = 250 - i * 40;
        return box(40, y, 340, 34, { tone, label, mono: true }) +
          pill(470, y + 17, a ? "cached ✓" : "rebuilt", a ? "ok" : "amber") +
          pill(660, y + 17, b ? "cached ✓" : "rebuilt", b ? "ok" : "amber");
      }),
    ),
  },
  "docker-multistage": {
    title: "Multi-stage build",
    caption: "Stage 1 has all the heavy tools needed to build. Only the finished output is copied into a small, clean stage 2, and only stage 2 ships.",
    svg: svg(800, 300, "Builder stage with full tools copies only dist into a slim runtime stage",
      zone(30, 30, 320, 170, "STAGE 1 · BUILDER (thrown away)", "amber"),
      box(50, 66, 280, 34, { tone: "amber", label: "FROM node:22  (full, ~1 GB)", mono: true }),
      box(50, 108, 280, 34, { label: "npm ci  · all dev tools", mono: true }),
      box(50, 150, 280, 34, { label: "npm run build → dist/", mono: true }),
      zone(450, 30, 320, 170, "STAGE 2 · RUNTIME (ships)", "ok"),
      box(470, 66, 280, 34, { tone: "ok", label: "FROM node:22-slim", mono: true }),
      box(470, 108, 280, 34, { label: "COPY --from=builder dist/", mono: true }),
      box(470, 150, 280, 34, { label: "USER node · CMD", mono: true }),
      arrow(352, 125, 448, 125, { flow: true, tone: "ok" }),
      pill(400, 104, "only dist/", "ok"),
      text(30, 242, "one stage", { cls: "sub" }),
      `<rect x="150" y="229" width="500" height="18" rx="6" class="bx danger"/>`,
      text(662, 243, "~900 MB", { cls: "mono", bold: true }),
      text(30, 280, "multi-stage", { cls: "sub" }),
      `<rect x="150" y="267" width="67" height="18" rx="6" class="bx ok"/>`,
      text(229, 281, "~120 MB · faster pulls, fewer holes for attackers", { cls: "mono", bold: true }),
    ),
  },
  "docker-build-context": {
    title: ".dockerignore is the bouncer",
    caption: "docker build sends your folder to the daemon. .dockerignore keeps the heavy and secret files out, so builds are faster and secrets never end up in an image.",
    svg: svg(800, 240, "Project files pass through .dockerignore; only needed files reach the build",
      zone(30, 30, 250, 190, "YOUR PROJECT FOLDER"),
      ...([
        ["src/", "ok"], ["package.json", "ok"], ["Dockerfile", "ok"],
        ["node_modules/  300 MB", "danger"], [".git/", "danger"], [".env  🔑 secrets", "danger"],
      ] as const).map(([f, tone], i) => text(50, 72 + i * 25, f, { cls: "mono", tone })),
      box(330, 95, 150, 70, { tone: "violet", label: ".dockerignore", sub: "checks every file" }),
      arrow(282, 130, 328, 130, { flow: true }),
      arrow(482, 130, 528, 130, { flow: true, tone: "ok" }),
      zone(530, 30, 240, 190, "SENT TO THE BUILD", "ok"),
      ...["src/", "package.json", "Dockerfile"].map((f, i) => text(550, 72 + i * 25, f, { cls: "mono", tone: "ok" })),
      text(550, 172, "small, fast and\nno secrets inside", { cls: "sub" }),
    ),
  },
  "docker-storage": {
    title: "Three ways to keep data",
    caption: "A container's own files vanish when it is removed. Volumes live outside it: named volumes for real data, bind mounts for live code, tmpfs for throwaway data in memory.",
    svg: svg(800, 280, "Named volume, bind mount and tmpfs compared",
      ...([
        [30, "Named volume", "cyan", "db container", "/var/lib/postgresql/data", "ok", "pgdata volume", "managed by Docker\nsurvives docker rm", "-v pgdata:/var/lib/…"],
        [290, "Bind mount", "cyan", "menu (dev mode)", "/app", "amber", "~/code/menu", "a folder on your laptop\nedit → see it live", "-v $(pwd):/app"],
        [550, "tmpfs", "cyan", "worker", "/tmp/cache", "violet", "memory (RAM)", "never touches disk\ngone when it stops", "--tmpfs /tmp/cache"],
      ] as const).map(([x, title, t1, c, cpath, t2, s, ssub, flag]) =>
        text(x + 110, 28, title, { anchor: "middle", bold: true }) +
        box(x, 44, 220, 60, { tone: t1, label: c, sub: cpath }) +
        arrow(x + 110, 106, x + 110, 146, { both: true, flow: true }) +
        box(x, 148, 220, 76, { tone: t2, label: s, sub: ssub }) +
        text(x + 110, 252, flag, { anchor: "middle", cls: "mono" })),
    ),
  },
  "docker-network": {
    title: "Containers talk by name",
    caption: "On the same Docker network, containers reach each other by their names, like extensions on an office phone. Only published ports are reachable from outside.",
    svg: svg(800, 250, "Containers on one network find each other by name; outsiders cannot connect",
      icon(60, 98, "🧑", 30),
      text(60, 140, "customer", { anchor: "middle", cls: "sub" }),
      arrow(84, 108, 178, 108, { flow: true, tone: "amber" }),
      pill(130, 88, "port 80", "amber"),
      zone(160, 40, 490, 180, "NETWORK: pizza-net", "cyan"),
      box(180, 80, 130, 56, { tone: "amber", label: "web", sub: "nginx" }),
      box(335, 80, 130, 56, { tone: "violet", label: "menu", sub: "node app" }),
      box(490, 80, 130, 56, { tone: "ok", label: "db", sub: "postgres" }),
      arrow(312, 108, 333, 108, { flow: true }),
      arrow(467, 108, 488, 108, { flow: true }),
      text(405, 172, "menu connects to  db:5432  (the name works like a phone extension)", { anchor: "middle", cls: "sub" }),
      box(680, 80, 100, 56, { tone: "danger", label: "other app", sub: "other network" }),
      `<line x1="678" y1="108" x2="624" y2="108" class="ln danger" stroke-dasharray="4 5"/>`,
      text(651, 100, "✕", { anchor: "middle", tone: "danger", bold: true }),
    ),
  },
  "docker-compose-stack": {
    title: "One file, one command, the whole app",
    caption: "Compose reads one YAML file and starts every service, joins them to a shared network and attaches their volumes.",
    svg: svg(800, 270, "compose.yml starts web, menu and db on one network with a volume",
      box(30, 70, 190, 130, { tone: "amber", label: "compose.yml", sub: "services:\nweb · menu · db\nvolumes:\npgdata" }),
      arrow(222, 135, 298, 135, { flow: true, tone: "amber" }),
      pill(260, 115, "up -d", "amber"),
      zone(300, 30, 470, 220, "STARTED BY docker compose up", "cyan"),
      box(320, 70, 130, 56, { tone: "amber", label: "web", sub: "port 80" }),
      box(475, 70, 130, 56, { tone: "violet", label: "menu", sub: "build: ./menu" }),
      box(630, 70, 120, 56, { tone: "ok", label: "db", sub: "postgres:17" }),
      arrow(452, 98, 473, 98, { flow: true }),
      arrow(607, 98, 628, 98, { flow: true }),
      box(320, 175, 285, 50, { tone: "cyan", label: "shared network", sub: "made for you automatically" }),
      box(630, 175, 120, 50, { tone: "ok", label: "pgdata", sub: "volume" }),
      arrow(690, 128, 690, 173, { both: true }),
    ),
  },
  "docker-acr-pipeline": {
    title: "Docker inside the pipeline",
    caption: "The image is built once, tested, pushed to the registry with the build number as its tag, and that exact image is what Kubernetes runs.",
    svg: svg(800, 210, "Code, build, test, push to ACR, deploy to AKS",
      ...([
        [20, "ink", "Code", "git push"],
        [175, "amber", "Build", "docker build"],
        [330, "amber", "Test", "tests run inside it"],
        [485, "pink", "Package", "docker push → ACR"],
        [640, "ok", "Deploy", "AKS pulls the image"],
      ] as const).map(([x, tone, label, sub], i) =>
        num(x + 65, 36, i + 1, tone === "ink" ? "cyan" : tone) +
        box(x, 60, 140, 70, { tone, label, sub }) +
        (i < 4 ? arrow(x + 142, 95, x + 153, 95, { flow: true }) : "")),
      pill(555, 154, "tag: build 4812", "pink"),
      text(400, 196, "one image, built once, travels the whole way", { anchor: "middle", cls: "sub" }),
    ),
  },
};
