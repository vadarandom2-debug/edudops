import { L, type Lab, type LastCmd } from "./types";
import { dockerEngine } from "./docker-cmd";
import { ACR, findCtr, findImage, hex, ignored, MB, type DockerState } from "./docker";

const ran = (l: LastCmd, re: RegExp) => re.test(l.raw.trim());
const said = (l: LastCmd, re: RegExp) => l.out.some((x) => re.test(x.s));
const up = (s: DockerState, name: string) => { const c = findCtr(s, name); return c && c.status === "running" ? c : null; };
const db = (s: DockerState) => s.containers.find((c) => c.name === "db" && c.status === "running");

export const dockerLab: Lab<DockerState> = {
  id: "docker",
  title: "Docker",
  kicker: "Lab 08",
  story: { title: "Docker Shipyard: Rocket Pizza goes in a box", tagline: "Leo's menu API \"works on my machine\". By tonight it has to run anywhere: packed, slimmed, wired to its database and shipped to the registry." },
  blurb: "Run your first containers, build an image from a Dockerfile, shrink it from 1.7 GB to 170 MB with .dockerignore and a multi-stage build, keep data safe in volumes, connect containers on a network, then compose and push to Azure Container Registry.",
  color: "#2496ed",
  icon: "docker",
  article: "docker-under-the-hood",
  acts: ["First container", "Build the menu", "Smaller & faster", "Data that survives", "Containers talk", "Compose & ship"],
  narrator: { name: "Maya", role: "Platform lead", channel: "#menu-api-containers", initial: "M" },
  welcome: [
    L.dim("leo@laptop · ~/menu-api · Docker Engine 27.4 is running"),
    L.warn("📦 goal for tonight: menu-api in a container, pushed to rocketpizza.azurecr.io"),
    L.dim("type `help` for commands · `ls` to see the project · Tab completes"),
  ],
  legend: [["#f59e0b", "image layer you built"], ["#a78bfa", "base image layer"], ["#4ade80", "running container"], ["#22d3ee", "volume / network traffic"], ["#fb7185", "too big · crashed"]],
  finale: "menu-api went from a 1.7 GB 'works on my machine' blob to a 170 MB multi-stage image running as a non-root user, with its orders in a volume that survives any container, talking to Postgres by name, started with one compose command and pushed to Azure Container Registry. That's a shippable box.",
  engine: dockerEngine,
  missions: [
    // ACT 1 · First container
    {
      id: "hello", act: 0, title: "Hello, container", xp: 10,
      say: "Hi Leo 👋 Before we box up the menu API, let's make sure Docker works. Run the smallest container in the world.",
      brief: "Run the `hello-world` image.",
      hints: ["docker run hello-world"],
      learn: "`docker run` = find the image (download it if it's missing) → make a container from it → start it. hello-world prints a message and exits. Image = recipe, container = the dish made from it.",
      check: (_, l) => ran(l, /^docker\s+run\b.*hello-world/) && said(l, /Hello from Docker/),
    },
    {
      id: "nginx", act: 0, title: "A web server in one line", xp: 15,
      say: "Now something that keeps running: the nginx web server, in the background, named `web`, with your laptop's port 8080 wired to the container's port 80.",
      brief: "Run nginx:1.27 detached, named `web`, publishing 8080 → 80.",
      hints: ["docker run -d --name web -p 8080:80 nginx:1.27"],
      learn: "-d = detached (background). --name = a friendly name instead of a random one. -p 8080:80 = YOUR port 8080 → the CONTAINER's port 80. Without -p the app runs but nothing outside can reach it.",
      check: (s) => !!up(s, "web")?.ports.some(([h, p]) => h === 8080 && p === 80),
    },
    {
      id: "ps", act: 0, title: "What's running?", xp: 10,
      say: "Is it really up? List running containers.",
      brief: "List the running containers.",
      hints: ["docker ps"],
      learn: "`docker ps` shows running containers: ID, image, status, ports and name. `docker ps -a` also shows stopped ones, which still take disk space until you remove them.",
      check: (s, l) => l.ok && ran(l, /^docker\s+(ps|container\s+ls)\b/) && !!up(s, "web"),
    },
    {
      id: "curl", act: 0, title: "Knock on the door", xp: 10,
      say: "Ask the web server for its home page through the port you published.",
      brief: "Request http://localhost:8080.",
      hints: ["curl localhost:8080"],
      learn: "The request hit YOUR port 8080, Docker forwarded it to port 80 inside the container, nginx answered. Same app, same result on any machine with Docker.",
      check: (_, l) => said(l, /Welcome to nginx/),
    },
    {
      id: "logs", act: 0, title: "What did it see?", xp: 10,
      say: "Containers write their logs to the screen (stdout). Docker keeps them for you. Read web's logs: your curl should be in there.",
      brief: "Show the logs of the `web` container.",
      hints: ["docker logs web"],
      learn: "`docker logs NAME` = everything the app printed. Add -f to follow live. First thing to check when a container misbehaves.",
      check: (_, l) => l.ok && ran(l, /^docker\s+logs\b.*web/) && said(l, /GET \//),
    },
    {
      id: "rm", act: 0, title: "Clean the dock", xp: 10,
      say: "Done with the demo. Remove the web container. It's still running, so you'll need to force it (or stop it first).",
      brief: "Remove the `web` container.",
      hints: ["docker rm -f web"],
      learn: "stop = turn it off (it still exists). rm = delete it. rm -f = stop + delete. The IMAGE stays, so the next `docker run nginx:1.27` starts instantly.",
      check: (s) => !findCtr(s, "web"),
    },
    // ACT 2 · Build the menu
    {
      id: "cat", act: 1, title: "Read the recipe", xp: 10,
      say: "Leo wrote a Dockerfile for the menu API. Read it: every line is one step of the recipe.",
      brief: "Show the Dockerfile.",
      hints: ["cat Dockerfile"],
      learn: "FROM = start from this base image. WORKDIR = cd inside the image. COPY = put files in. RUN = run a command while building. EXPOSE = documents the port. CMD = what runs when a container starts.",
      check: (_, l) => l.ok && ran(l, /^cat\s+Dockerfile$/),
    },
    {
      id: "build", act: 1, title: "Bake the image", xp: 20,
      say: "Build it and tag it menu-api version 1.0. Watch the 'transferring context' line. Something there should worry you.",
      brief: "Build the image as `menu-api:1.0` from this folder.",
      hints: ["docker build -t menu-api:1.0 ."],
      learn: "-t name:version tags the image. The final `.` is the build context: the folder Docker sends to the builder. Everything in it gets sent, even folders you don't need…",
      check: (s) => !!findImage(s, "menu-api:1.0"),
    },
    {
      id: "runmenu", act: 1, title: "It runs anywhere", xp: 20,
      say: "Run your image like you ran nginx: background, named `menu`, port 3000 → 3000. Then ask it for the menu.",
      brief: "Run `menu-api:1.0` as `menu` on port 3000, then curl it.",
      hints: ["docker run -d --name menu -p 3000:3000 menu-api:1.0", "curl localhost:3000"],
      learn: "Your own image runs exactly like any public one. Ops doesn't need Node installed anymore: just Docker.",
      check: (s, l) => said(l, /"menu"/) && !!up(s, "menu"),
    },
    // ACT 3 · Smaller & faster
    {
      id: "images", act: 2, title: "How big is it?", xp: 10,
      say: "Ops just asked why the deploy takes 4 minutes. List your images and look at the SIZE column.",
      brief: "List local images.",
      hints: ["docker images"],
      learn: "menu-api:1.0 is ~1.7 GB for a 4-line server. Every deploy downloads that. Big images = slow deploys, more disk, more things for attackers to use.",
      check: (s, l) => l.ok && ran(l, /^docker\s+(images|image\s+ls)/) && !!findImage(s, "menu-api:1.0"),
    },
    {
      id: "history", act: 2, title: "Where did the weight go?", xp: 15,
      say: "An image is a stack of layers, one per step. Find the fat ones.",
      brief: "Show the layer history of `menu-api:1.0`.",
      hints: ["docker history menu-api:1.0"],
      learn: "Three culprits: the full node:22 base (build tools you don't need at runtime), `COPY . .` dragging in node_modules/ and .git/, and dev dependencies from `npm ci`.",
      check: (_, l) => l.ok && ran(l, /^docker\s+(image\s+)?history\b.*menu-api:1\.0/),
    },
    {
      id: "ignore", act: 2, title: "Don't pack the junk", xp: 20,
      say: "First fix: a .dockerignore file. It works like .gitignore for the build context. Keep node_modules and .git out.",
      brief: "Add `node_modules` and `.git` to `.dockerignore`.",
      hints: ["echo node_modules >> .dockerignore", "echo .git >> .dockerignore", "cat .dockerignore"],
      learn: "The build context drops from ~500 MB to ~1 MB. Builds start instantly, nothing secret from .git leaks into the image, and the image installs its own clean node_modules.",
      check: (s) => ignored(s).includes("node_modules/") && ignored(s).includes(".git/"),
    },
    {
      id: "multi", act: 2, title: "Two kitchens, one box", xp: 35, boss: true,
      say: "Now the big one. Leo drafted Dockerfile.multi: stage 1 builds with all the tools, stage 2 copies ONLY the result into a tiny alpine image. Read it, build it as 1.1, compare sizes.",
      brief: "Build `menu-api:1.1` from `Dockerfile.multi` and get it under 300 MB.",
      hints: ["cat Dockerfile.multi", "docker build -t menu-api:1.1 -f Dockerfile.multi .", "docker images"],
      learn: "Multi-stage build: compilers and dev dependencies live in the `build` stage and are thrown away. The final image has node + your app + production deps only: ~170 MB instead of 1.7 GB. 10× faster to pull.",
      check: (s) => { const i = findImage(s, "menu-api:1.1"); return !!i && i.size < 300 * MB; },
    },
    {
      id: "cache", act: 2, title: "The cache is your friend", xp: 20,
      setup: (s) => ({ state: { ...s, mark: s.clock, files: { ...s.files, "server.js": s.files["server.js"].replace('"rocket special"]', '"rocket special", "veggie supreme"]') } }, out: [L.warn("✎ Leo just added \"veggie supreme\" to server.js")] }),
      say: "Leo changed one line of code. Rebuild 1.1 and look for the word CACHED. Notice which slow step did NOT run again.",
      brief: "Rebuild `menu-api:1.1` and spot the cached `npm ci`.",
      hints: ["docker build -t menu-api:1.1 -f Dockerfile.multi ."],
      learn: "Docker reuses a layer if its step AND its inputs didn't change. Dockerfile.multi copies package*.json first, then runs npm ci, then copies the code. Code changes no longer re-install dependencies: 23 s saved on every build.",
      check: (_, l) => ran(l, /^docker\s+build\b/) && said(l, /CACHED .*npm ci/),
    },
    {
      id: "nonroot", act: 2, title: "Not as root", xp: 20,
      say: "Swap the running 1.0 container for 1.1, then check which user the app runs as. Dockerfile.multi has a `USER node` line.",
      brief: "Replace `menu` with a 1.1 container and check its user.",
      hints: ["docker rm -f menu", "docker run -d --name menu -p 3000:3000 menu-api:1.1", "docker exec menu whoami"],
      learn: "By default a container runs as root. If someone breaks into the app, they're root inside the container. `USER node` makes a break-in much less useful. Cheap, important habit.",
      check: (s, l) => ran(l, /^docker\s+exec\b.*whoami/) && said(l, /^node$/) && !!up(s, "menu")?.image.includes("1.1"),
    },
    // ACT 4 · Data that survives
    {
      id: "db", act: 3, title: "A database with a safe", xp: 25,
      say: "Orders need Postgres. Containers are disposable, so the data must live OUTSIDE the container: in a volume. Create one, then run Postgres with it mounted. (Postgres refuses to start without a password, check the logs if it exits!)",
      brief: "Run `postgres:17` as `db` with password `pizza` and the `pgdata` volume at /var/lib/postgresql/data.",
      hints: ["docker volume create pgdata", "docker run -d --name db -e POSTGRES_PASSWORD=pizza -v pgdata:/var/lib/postgresql/data postgres:17"],
      learn: "-e sets an environment variable (the password). -v pgdata:/var/lib/postgresql/data mounts the named volume where Postgres keeps its files. The volume lives on the host, outside any container.",
      check: (s) => !!db(s)?.mounts.some((m) => m.startsWith("pgdata:/var/lib/postgresql/data")),
    },
    {
      id: "count", act: 3, title: "Lunch rush", xp: 15,
      setup: (s) => {
        const st = structuredClone(s);
        if (st.volumes.pgdata) st.volumes.pgdata.orders = 42;
        const d = st.containers.find((c) => c.name === "db");
        if (d) d.orders = 42;
        return { state: st, out: [L.ok("🍕 lunch rush: 42 orders were written to the database")] };
      },
      say: "Lunch rush just happened. Ask Postgres how many orders it has. `docker exec` runs a command inside a running container.",
      brief: "Count the rows in the `orders` table inside `db`.",
      hints: ['docker exec db psql -U postgres -c "SELECT count(*) FROM orders;"'],
      learn: "`docker exec CONTAINER COMMAND` runs one command inside a running container. Great for checking things, but never 'fix' a container by hand: the next one from the image won't have your fix.",
      check: (_, l) => ran(l, /^docker\s+exec\b.*psql/) && said(l, /^\s+42$/),
    },
    {
      id: "survive", act: 3, title: "Delete the box, keep the food", xp: 35, boss: true,
      setup: (s) => ({ state: { ...s, mark: s.clock } }),
      say: "Prove the volume works. Delete the db container completely, start a brand-new one with the SAME volume, and count again.",
      brief: "Remove `db`, recreate it with `pgdata`, and get 42 orders back.",
      hints: ["docker rm -f db", "docker run -d --name db -e POSTGRES_PASSWORD=pizza -v pgdata:/var/lib/postgresql/data postgres:17", 'docker exec db psql -U postgres -c "SELECT count(*) FROM orders;"'],
      learn: "The container died, the data didn't. Containers are cattle: delete and recreate them any time. Volumes are the pets: back them up. Without -v, those 42 orders would be gone.",
      check: (s, l) => { const d = db(s); return !!d && d.started > s.mark && said(l, /^\s+42$/); },
    },
    // ACT 5 · Containers talk
    {
      id: "localhost", act: 4, title: "Why can't it see the DB?", xp: 20,
      setup: (s) => {
        const st = structuredClone(s);
        const img = findImage(st, "menu-api:1.1") ? "menu-api:1.1" : "menu-api:1.0";
        st.containers = st.containers.filter((c) => c.name !== "menu");
        st.containers.push({ id: hex("menu-local" + st.clock, 64), name: "menu", image: img, status: "running", ports: [[3000, 3000]], env: { DB_HOST: "localhost" }, mounts: [], nets: ["bridge"], started: st.clock, logs: [], user: img.endsWith("1.1") ? "node" : "root" });
        return { state: st, out: [L.warn("✎ Leo restarted menu with -e DB_HOST=localhost. /orders is returning 500…")] };
      },
      say: "Leo pointed the API at the database with DB_HOST=localhost, and /orders is broken. Read the menu container's logs.",
      brief: "Find out why `menu` can't reach the database.",
      hints: ["curl localhost:3000/orders", "docker logs menu"],
      learn: "Inside a container, localhost means THAT container, not your laptop and not the db container. Each container has its own network stack. They need to share a network and use each other's names.",
      check: (_, l) => ran(l, /^docker\s+logs\b.*menu/) && said(l, /ECONNREFUSED/),
    },
    {
      id: "net", act: 4, title: "Build a road", xp: 20,
      say: "Create a user-defined network and plug the database into it. On that network, Docker runs a tiny DNS: containers find each other by name.",
      brief: "Create `pizza-net` and connect `db` to it.",
      hints: ["docker network create pizza-net", "docker network connect pizza-net db", "docker network inspect pizza-net"],
      learn: "The default `bridge` network has no name lookup. A network you create does: `db` becomes a hostname for every container on pizza-net.",
      check: (s) => !!db(s)?.nets.includes("pizza-net"),
    },
    {
      id: "talk", act: 4, title: "Orders are back", xp: 30, boss: true,
      say: "Recreate menu on pizza-net with DB_HOST=db, then hit /orders. You should see the 42 lunch orders.",
      brief: "Run `menu` on `pizza-net` with `DB_HOST=db` and get the orders.",
      hints: ["docker rm -f menu", "docker run -d --name menu -p 3000:3000 --network pizza-net -e DB_HOST=db menu-api:1.1", "curl localhost:3000/orders"],
      learn: "App → `db:5432` → Docker's DNS → the db container. Configuration comes from environment variables, so the SAME image works on your laptop, in CI and in production with different DB_HOST values.",
      check: (_, l) => said(l, /"orders":42/),
    },
    // ACT 6 · Compose & ship
    {
      id: "compose", act: 5, title: "One command for the kitchen", xp: 25,
      say: "Typing all those flags is error-prone. compose.yaml describes both services, the volume and the network in one file. Clean up your hand-made containers, then start everything with compose.",
      brief: "Remove `menu` and `db`, then `docker compose up -d`.",
      hints: ["cat compose.yaml", "docker rm -f menu db", "docker compose up -d", "docker compose ps"],
      learn: "compose = your `docker run` flags written down and version-controlled. It creates a network (services find each other by service name: `db`), named volumes, and starts things in order. Teammates run one command and get the same setup.",
      check: (s) => s.compose && s.containers.filter((c) => c.name.startsWith("rocket-pizza-") && c.status === "running").length === 2,
    },
    {
      id: "push", act: 5, title: "Ship it to Azure", xp: 40, boss: true,
      say: "Last step: production pulls images from our Azure Container Registry. Give the image its registry name, log in, push.",
      brief: `Tag \`menu-api:1.1\` as \`${ACR}/menu-api:1.1\`, log in, and push it.`,
      hints: [`docker tag menu-api:1.1 ${ACR}/menu-api:1.1`, "az acr login --name rocketpizza", `docker push ${ACR}/menu-api:1.1`],
      learn: "The image name says where it lives: registry/repository:tag. `az acr login` uses your Azure login (no password to type). Kubernetes, AKS and your CI pipeline can now pull exactly this image. Never ship `latest`: version tags make rollbacks possible.",
      check: (s) => s.pushed.includes(`${ACR}/menu-api:1.1`),
    },
  ],
};
