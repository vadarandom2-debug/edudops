// Docker Shipyard: a tiny, deterministic model of a Docker host for the lab.
// Pure data (structuredClone-able). Commands live in docker-cmd.ts, the 3D view in docker-scene.ts.

export type Layer = { step: string; size: number };
export type Image = { repo: string; tag: string; id: string; size: number; layers: Layer[]; created: number; user?: string };
export type Container = {
  id: string; name: string; image: string; status: "running" | "exited";
  exit?: number; ports: [number, number][]; env: Record<string, string>; mounts: string[]; nets: string[];
  started: number; logs: string[]; alias?: string; orders?: number; user: string;
};
export type DEv = { kind: "pull" | "run" | "build" | "push" | "stop" | "talk" | "fail"; a: string; b?: string };
export type DockerState = {
  files: Record<string, string>;
  images: Image[];
  containers: Container[];
  volumes: Record<string, { orders: number }>;
  networks: string[];
  cache: string[];
  acrLogin: boolean;
  pushed: string[];
  lastBuild?: { ref: string; context: number; cached: number; steps: number; file: string };
  compose: boolean;
  clock: number;
  /** set by a mission's setup(): "things after this moment" */
  mark: number;
  ev: DEv[];
};

export const ACR = "rocketpizza.azurecr.io";
export const GB = 1e9, MB = 1e6;

/** Images that exist "on Docker Hub" and can be pulled. */
export const HUB: Record<string, { size: number; layers: Layer[]; user?: string }> = {
  "hello-world:latest": { size: 13_300, layers: [{ step: "COPY hello /", size: 13_300 }] },
  "nginx:1.27": { size: 192 * MB, layers: [{ step: "debian:bookworm-slim", size: 75 * MB }, { step: "RUN apt-get install nginx", size: 117 * MB }] },
  "nginx:latest": { size: 192 * MB, layers: [{ step: "debian:bookworm-slim", size: 75 * MB }, { step: "RUN apt-get install nginx", size: 117 * MB }] },
  "node:22": { size: 1.12 * GB, layers: [{ step: "debian:bookworm", size: 117 * MB }, { step: "RUN apt-get install build tools", size: 870 * MB }, { step: "node 22.11 binaries", size: 133 * MB }] },
  "node:22-alpine": { size: 157 * MB, layers: [{ step: "alpine:3.20", size: 8 * MB }, { step: "node 22.11 binaries", size: 149 * MB }], user: "root" },
  "postgres:17": { size: 435 * MB, layers: [{ step: "debian:bookworm-slim", size: 75 * MB }, { step: "RUN install postgresql-17", size: 360 * MB }] },
};

const DOCKERFILE = `# Leo's first try. It works... but look at the image size.
FROM node:22
WORKDIR /app
COPY . .
RUN npm ci
EXPOSE 3000
CMD ["node", "server.js"]
`;

const DOCKERFILE_MULTI = `# Stage 1: build with all the tools
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# Stage 2: only what we need to RUN
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
`;

const COMPOSE = `# One file, the whole kitchen: the menu API and its database.
name: rocket-pizza
services:
  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: pizza
    volumes:
      - pgdata:/var/lib/postgresql/data
  menu:
    build:
      context: .
      dockerfile: Dockerfile.multi
    image: menu-api:1.1
    environment:
      DB_HOST: db
    ports:
      - "3000:3000"
    depends_on:
      - db
volumes:
  pgdata:
`;

export function initDocker(): DockerState {
  return {
    files: {
      "Dockerfile": DOCKERFILE,
      "Dockerfile.multi": DOCKERFILE_MULTI,
      "compose.yaml": COMPOSE,
      "server.js": `// Rocket Pizza menu API\nconst http = require("http");\nconst menu = ["margherita", "pepperoni", "rocket special"];\nhttp.createServer((req, res) => res.end(JSON.stringify({ menu }))).listen(3000);\n`,
      "package.json": `{\n  "name": "menu-api",\n  "version": "1.0.0",\n  "scripts": { "build": "tsc", "start": "node server.js" },\n  "dependencies": { "pg": "^8.13.0" },\n  "devDependencies": { "typescript": "^5.7.0", "jest": "^29.7.0" }\n}\n`,
      "package-lock.json": "{ … 1,204 lines … }\n",
      "README.md": "# menu-api\nRocket Pizza's menu service. Port 3000.\n",
    },
    images: [],
    containers: [],
    volumes: {},
    networks: ["bridge", "host", "none"],
    cache: [],
    acrLogin: false,
    pushed: [],
    compose: false,
    clock: 0,
    mark: 0,
    ev: [],
  };
}

/** Directories in the build folder that are NOT files you can cat, but they get sent as build context. */
export const HEAVY: Record<string, number> = { "node_modules/": 412 * MB, ".git/": 88 * MB };

export const hex = (seed: string, n = 12) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let out = "";
  for (let i = 0; out.length < n; i++) { h = Math.imul(h ^ (h >>> 13) ^ i, 2654435761); out += (h >>> 0).toString(16).padStart(8, "0"); }
  return out.slice(0, n);
};

export const fmtSize = (n: number) => (n >= GB ? (n / GB).toFixed(2) + "GB" : n >= MB ? Math.round(n / MB) + "MB" : (n / 1e3).toFixed(1) + "kB");

export const ref = (repo: string, tag = "latest") => `${repo}:${tag}`;
export function splitRef(r: string): [string, string] {
  const i = r.lastIndexOf(":");
  return i > r.lastIndexOf("/") && i > 0 ? [r.slice(0, i), r.slice(i + 1)] : [r, "latest"];
}
export const findImage = (s: DockerState, r: string) => {
  const [repo, tag] = splitRef(r);
  return s.images.find((i) => (i.repo === repo && i.tag === tag) || i.id.startsWith(r));
};
export const findCtr = (s: DockerState, n: string) => s.containers.find((c) => c.name === n || (n.length >= 3 && c.id.startsWith(n)));
export const running = (s: DockerState) => s.containers.filter((c) => c.status === "running");

/** Which ignore patterns are in .dockerignore (just the folder-ish ones the lab cares about). */
export const ignored = (s: DockerState) =>
  (s.files[".dockerignore"] ?? "").split("\n").map((l) => l.trim().replace(/^\//, "").replace(/\/$/, "") + "/").filter((l) => l !== "/");

export function contextSize(s: DockerState): number {
  const ign = ignored(s);
  let n = Object.values(s.files).reduce((a, f) => a + f.length, 0) + 1.1 * MB; // src/ + assets
  for (const [d, size] of Object.entries(HEAVY)) if (!ign.includes(d)) n += size;
  return n;
}

/** Can container `c` reach a Postgres container by the name in DB_HOST? (user-defined network = DNS by name) */
export function dbFor(s: DockerState, c: Container): Container | null {
  const host = c.env.DB_HOST;
  if (!host || host === "localhost" || host === "127.0.0.1") return null;
  return running(s).find((d) => d.image.startsWith("postgres") && (d.name === host || d.alias === host) && d.nets.some((n) => n !== "bridge" && c.nets.includes(n))) ?? null;
}

export function ordersIn(s: DockerState, db: Container): number {
  const m = db.mounts.find((x) => x.endsWith(":/var/lib/postgresql/data"));
  if (m && !m.startsWith("/")) return s.volumes[m.split(":")[0]]?.orders ?? 0;
  return db.orders ?? 0;
}

/** Refresh the menu API's logs so they reflect whether it can reach the DB right now. */
export function appLogs(s: DockerState, c: Container): string[] {
  if (c.image.startsWith("nginx")) return [
    "/docker-entrypoint.sh: Configuration complete; ready for start up",
    "2026/12/07 18:02:11 [notice] 1#1: nginx/1.27.3 started",
    ...c.logs,
  ];
  if (c.image.startsWith("postgres")) return [
    "PostgreSQL init process complete; ready for start up.",
    "2026-12-07 18:05:40.112 UTC [1] LOG:  database system is ready to accept connections",
  ];
  if (c.image.startsWith("menu-api") || c.image.includes("/menu-api")) {
    const out = [`menu-api listening on :3000 (running as ${c.user})`];
    if (!c.env.DB_HOST) out.push("warn: DB_HOST not set, /orders is disabled");
    else if (dbFor(s, c)) out.push(`connected to postgres at ${c.env.DB_HOST}:5432 ✓`);
    else {
      const ip = c.env.DB_HOST === "localhost" ? "127.0.0.1" : c.env.DB_HOST;
      out.push(`Error: connect ECONNREFUSED ${ip}:5432`, "    at TCPConnectWrap.afterConnect [as oncomplete] (node:net:1611:16)", "retrying database connection in 5s…", `Error: ${c.env.DB_HOST === "localhost" ? "connect ECONNREFUSED 127.0.0.1:5432" : `getaddrinfo ENOTFOUND ${c.env.DB_HOST}`}`);
    }
    return out;
  }
  return c.logs;
}
