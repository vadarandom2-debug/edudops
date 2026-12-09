// Dockerfile Doctor: reads a Dockerfile and explains what makes the image slow to build, big, or unsafe.

import { fail, scoreOf, str, type Finding, type Tool } from "./types";

export const DOCKER_SAMPLE = `FROM node:latest
RUN apt-get update
RUN apt-get install -y curl git
WORKDIR /app
COPY . .
RUN npm install
ENV API_KEY=sk-live-4242
EXPOSE 3000
CMD npm start
`;

type Ins = { op: string; args: string; line: number };

export function parseDockerfile(text: string): Ins[] {
  const out: Ins[] = [];
  let buf = "", start = 0;
  text.replace(/\r\n?/g, "\n").split("\n").forEach((raw, i) => {
    const t = raw.trim();
    if (!buf && (!t || t.startsWith("#"))) return;
    if (buf && t.startsWith("#")) return; // comments inside a continued RUN
    if (!buf) start = i + 1;
    if (t.endsWith("\\")) { buf += t.slice(0, -1) + " "; return; }
    buf += t;
    const m = /^(\w+)\s*([\s\S]*)$/.exec(buf.trim());
    if (m) out.push({ op: m[1].toUpperCase(), args: m[2].trim(), line: start });
    buf = "";
  });
  if (buf.trim()) { const m = /^(\w+)\s*([\s\S]*)$/.exec(buf.trim()); if (m) out.push({ op: m[1].toUpperCase(), args: m[2].trim(), line: start }); }
  return out;
}

const SECRETY = /pass(word)?|secret|token|api[_-]?key|private[_-]?key|credential|aws_access|client_secret/i;
const BUILD = /\b(npm (ci|install|run build)|yarn( install| build)?|pnpm (i|install)|go build|mvn |gradle|cargo build|dotnet (publish|build)|pip install|composer install)\b/;
const DEPS = /\b(npm (ci|install)|yarn( install)?\b|pnpm (i|install)|pip install|bundle install|go mod download|composer install|mvn dependency)/;

export function dockerDoctor(text: string): Finding[] {
  const ins = parseDockerfile(text);
  if (!ins.length || !ins.some((i) => i.op === "FROM")) throw new Error("No FROM line found: a Dockerfile starts with FROM <image>.");
  const F: Finding[] = [];
  const add = (f: Finding) => F.push(f);
  const froms = ins.filter((i) => i.op === "FROM");
  const lastStage = ins.indexOf(froms[froms.length - 1]);
  const final = ins.slice(lastStage);
  const L = (i: Ins) => `line ${i.line}`;

  for (const f of froms) {
    const image = f.args.split(/\s+/).filter((a) => !a.startsWith("--"))[0] ?? "";
    if (image === "scratch" || froms.some((g) => new RegExp(`\\bAS\\s+${image}$`, "i").test(g.args))) continue;
    const tag = image.includes("@") ? "digest" : /:[^/]+$/.test(image) ? image.split(":").pop()! : "";
    if (!tag || tag === "latest") add({ sev: "error", at: L(f), title: `FROM ${image} is not pinned`, why: "latest moves. The same Dockerfile builds a different image next month, and a new major version of Node or Python can break the build with no change on your side. Pin a version, ideally a slim one.", fix: `FROM ${image.replace(/:latest$/, "")}:22-slim`, lesson: "docker-better-images" });
    else if (!/slim|alpine|distroless|chiseled|minimal|ubi-micro|scratch/.test(tag + image) && f === froms[froms.length - 1]) add({ sev: "info", at: L(f), title: `Final image ${image} is a full OS image`, why: "Full images carry compilers, shells and hundreds of packages you don't run, which means a bigger download and more CVEs in every scan. A -slim, -alpine or distroless base is often 5–10× smaller.", fix: `FROM ${image.split(":")[0]}:${tag.replace(/-slim$/, "")}-slim`, lesson: "docker-better-images" });
  }

  const runs = ins.filter((i) => i.op === "RUN");
  const upd = runs.find((r) => /apt-get update/.test(r.args) && !/apt-get( -\S+)* install/.test(r.args));
  if (upd) add({ sev: "warn", at: L(upd), title: "apt-get update is in its own RUN", why: "Docker caches that layer. Weeks later you add a package, the cached (stale) package list is reused, and the install fails or pulls old versions. Update and install in the same RUN.", fix: "RUN apt-get update \\\n && apt-get install -y --no-install-recommends curl git \\\n && rm -rf /var/lib/apt/lists/*", lesson: "docker-better-images" });
  for (const r of runs.filter((x) => /apt-get( -\S+)* install/.test(x.args))) {
    if (!/--no-install-recommends/.test(r.args)) add({ sev: "info", at: L(r), title: "apt-get install pulls in recommended extras", why: "Without --no-install-recommends, apt adds packages you never asked for: often tens of MB.", fix: "apt-get install -y --no-install-recommends …" });
    if (!/rm -rf \/var\/lib\/apt\/lists/.test(r.args)) add({ sev: "info", at: L(r), title: "apt cache left in the image", why: "The package lists stay in the layer forever (deleting them in a later RUN doesn't shrink the image). Clean up in the same RUN.", fix: "&& rm -rf /var/lib/apt/lists/*" });
  }
  if (runs.some((r) => /apk add/.test(r.args) && !/--no-cache/.test(r.args))) add({ sev: "info", at: L(runs.find((r) => /apk add/.test(r.args))!), title: "apk add without --no-cache", why: "Alpine keeps its package index in the image unless you pass --no-cache.", fix: "RUN apk add --no-cache curl" });
  const pipe = runs.find((r) => /(curl|wget)[^|]*\|\s*(ba|z)?sh/.test(r.args));
  if (pipe) add({ sev: "warn", at: L(pipe), title: "Pipes a download straight into a shell", why: "Whatever that URL serves today runs as root in your build, unchecked. Download a pinned version and verify its checksum first.", fix: "RUN curl -fsSLo tool.tgz https://…/tool-1.2.3.tgz \\\n && echo \"<sha256>  tool.tgz\" | sha256sum -c -" });
  if (runs.some((r) => /\bsudo\b/.test(r.args))) add({ sev: "warn", at: L(runs.find((r) => /\bsudo\b/.test(r.args))!), title: "Uses sudo", why: "Build steps already run as root (until USER), so sudo only adds a tool attackers love. Do root work before the USER line instead." });
  if (runs.some((r) => /\bnpm install\b/.test(r.args))) add({ sev: "info", at: L(runs.find((r) => /\bnpm install\b/.test(r.args))!), title: "npm install instead of npm ci", why: "npm install may change package-lock.json and pick newer versions. npm ci installs exactly what the lockfile says, every time, and is faster.", fix: "RUN npm ci --omit=dev" });

  // cache order: COPY . . before installing dependencies
  const copyAll = ins.findIndex((i) => (i.op === "COPY" || i.op === "ADD") && /(^|\s)\.\/?\s+\S+$/.test(i.args) && !/--from/.test(i.args));
  const depInstall = ins.findIndex((i) => i.op === "RUN" && DEPS.test(i.args));
  if (copyAll >= 0 && depInstall > copyAll && !ins.slice(0, copyAll).some((i) => i.op === "COPY" && /package(-lock)?\.json|package\*\.json|requirements.*\.txt|go\.(mod|sum)|pom\.xml|Gemfile|composer\.json|\.csproj/.test(i.args))) {
    add({ sev: "warn", at: `${L(ins[copyAll])} → ${L(ins[depInstall])}`, title: "Every code change reinstalls all dependencies", why: "COPY . . comes before the install, so changing one line of code invalidates the cache and the next build downloads every package again. Rocket Pizza's builds dropped from 6 minutes to 40 seconds after swapping the order. Copy the lockfile, install, then copy the code.", fix: "COPY package.json package-lock.json ./\nRUN npm ci --omit=dev\nCOPY . .", lesson: "docker-better-images" });
  }
  if (copyAll >= 0) add({ sev: "info", at: L(ins[copyAll]), title: "COPY . . copies the whole folder", why: "Without a .dockerignore, .git, node_modules, local .env files and test data all go into the image (and into the build cache key). Add a .dockerignore next to the Dockerfile.", fix: ".git\nnode_modules\n.env*\n*.log\ncoverage/\nDockerfile" });

  for (const a of ins.filter((i) => i.op === "ADD")) {
    if (/https?:\/\//.test(a.args)) add({ sev: "warn", at: L(a), title: "ADD downloads from a URL", why: "ADD <url> isn't cached sensibly and doesn't verify what it downloads. Use RUN curl with a checksum (or ADD --checksum on newer BuildKit)." });
    else if (!/\.(tar|tgz|tar\.gz|tar\.xz|tar\.bz2)\b/.test(a.args)) add({ sev: "info", at: L(a), title: "ADD used where COPY will do", why: "ADD also unpacks archives and fetches URLs, which can surprise you. COPY does only what it says.", fix: a.args ? `COPY ${a.args}` : undefined });
  }

  for (const e of ins.filter((i) => i.op === "ENV" || i.op === "ARG")) {
    const pairs = e.args.includes("=") ? [...e.args.matchAll(/(\w+)=("[^"]*"|\S*)/g)].map((m) => [m[1], m[2]]) : [e.args.split(/\s+/, 2)];
    for (const [k, val] of pairs) if (SECRETY.test(k ?? "") && val) add({ sev: "error", at: L(e), title: `Secret baked into the image: ${k}`, why: `${e.op} values are stored in the image metadata. Anyone who can pull the image runs docker history or docker inspect and reads it, even if a later line unsets it. Pass secrets at runtime (env, Kubernetes Secret, Key Vault) or use a BuildKit secret mount during the build.`, fix: e.op === "ENV" ? `# at runtime instead:\ndocker run -e ${k} …\n# or during build only:\nRUN --mount=type=secret,id=${(k ?? "").toLowerCase()} …` : `RUN --mount=type=secret,id=${(k ?? "").toLowerCase()} …`, lesson: "docker-better-images" });
  }

  const users = final.filter((i) => i.op === "USER");
  const lastUser = users[users.length - 1];
  if (!lastUser || /^(root|0)(:|$)/.test(lastUser.args)) add({ sev: "error", at: lastUser ? L(lastUser) : "final stage", title: "Container runs as root", why: "If anyone gets code execution through the app, they are root inside the container, and Kubernetes clusters with runAsNonRoot will refuse to start it. Create a user and switch to it near the end.", fix: /alpine/.test(froms[froms.length - 1].args) ? "RUN addgroup -S app && adduser -S app -G app\nUSER app" : /node:/.test(froms[froms.length - 1].args) ? "USER node" : "RUN useradd --system --uid 10001 app\nUSER 10001", lesson: "docker-better-images" });
  else F.push({ sev: "ok", at: L(lastUser), title: `Runs as ${lastUser.args}`, why: "A break-in through the app doesn't start as root." });

  if (froms.length === 1 && runs.some((r) => BUILD.test(r.args) && !/pip install/.test(r.args))) add({ sev: "info", at: L(froms[0]), title: "No multi-stage build", why: "The compilers, dev dependencies and source code used to build the app ship in the final image. Build in one stage, copy only the output into a small runtime stage.", fix: "FROM node:22 AS build\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nRUN npm run build\n\nFROM node:22-slim\nWORKDIR /app\nCOPY --from=build /app/dist ./dist\nCOPY --from=build /app/node_modules ./node_modules\nUSER node\nCMD [\"node\", \"dist/server.js\"]", lesson: "docker-better-images" });
  else if (froms.length > 1) F.push({ sev: "ok", title: `Multi-stage build (${froms.length} stages)`, why: "Build tools stay out of the image you ship." });

  const cmd = [...final].reverse().find((i) => i.op === "CMD" || i.op === "ENTRYPOINT");
  if (!cmd) add({ sev: "info", at: "final stage", title: "No CMD or ENTRYPOINT", why: "The container inherits the base image's command (often a shell), which is rarely what you want." });
  else if (!cmd.args.startsWith("[")) add({ sev: "warn", at: L(cmd), title: `${cmd.op} in shell form`, why: "Shell form runs your app under /bin/sh, so the app doesn't receive SIGTERM. Kubernetes waits 30 seconds on every deploy and then kills it, dropping in-flight orders. Use the JSON (exec) form.", fix: `${cmd.op} ${JSON.stringify(cmd.args.replace(/^exec\s+/, "").split(/\s+/))}`, lesson: "docker-under-the-hood" });
  if (!final.some((i) => i.op === "WORKDIR")) add({ sev: "info", at: "final stage", title: "No WORKDIR", why: "Files land in / and relative paths depend on the base image. Set an explicit working directory.", fix: "WORKDIR /app" });
  if (!ins.some((i) => i.op === "HEALTHCHECK")) add({ sev: "info", title: "No HEALTHCHECK", why: "Plain Docker and Compose can't tell a hung container from a healthy one. (On Kubernetes, use readiness and liveness probes instead; they ignore HEALTHCHECK.)", fix: "HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/healthz || exit 1" });
  if (runs.length >= 6) add({ sev: "info", title: `${runs.length} separate RUN lines`, why: "Each RUN makes a layer. Joining related steps with && makes the image smaller and the build faster." });
  if (!F.some((f) => f.sev !== "ok")) F.push({ sev: "ok", title: "No problems found", why: "Pinned base, non-root user, good cache order and no baked-in secrets." });
  return F;
}

export const DOCKER_DOCTOR: Tool = {
  id: "dockerfile-doctor", name: "Dockerfile Doctor", cat: "review", keywords: "lint hadolint best practices image size cache security",
  blurb: "Paste a Dockerfile to find what makes the image slow to build, too big or unsafe, with the fix for each line and the lesson.",
  fields: [{ id: "in", kind: "text", label: "Dockerfile", init: DOCKER_SAMPLE, rows: 16, mono: true }],
  run(v) {
    try {
      const findings = dockerDoctor(str(v, "in"));
      return { score: scoreOf(findings), findings };
    } catch (e) { return fail(e); }
  },
};
