import type { Article } from "@/data/curriculum";

// Docker module, deeper dives: plain English, Rocket Pizza story (Maya = DevOps, Leo = developer).

export const DOCKER_UNDER_HOOD: Article = {
  id: "docker-under-the-hood",
  slug: "docker-under-the-hood",
  title: "Docker Under the Hood: Images, Containers & Daily Commands",
  description: "What really happens when you type docker run, the words you must know, and the commands Maya uses every day.",
  week: 6,
  readTime: 13,
  xp: 100,
  tags: ["docker", "containers", "plain-english"],
  content: `# Docker Under the Hood: Images, Containers & Daily Commands

Leo now packs the menu service into a Docker image. But when something goes wrong he is stuck, because he doesn't know what Docker is doing behind the scenes. Today Maya opens the hood.

## Three Parts: Client, Daemon, Registry

Think of a pizza restaurant. **You** shout the order. The **kitchen** does the cooking. The **supplier** delivers the ingredients. Docker works the same way:

[[diagram:docker-architecture]]

| Part | What it means | How you use it |
|------|---------------|----------------|
| Docker client | The \`docker\` command you type | \`docker run\`, \`docker build\`, \`docker pull\` |
| Docker daemon (\`dockerd\`) | A background program that does the real work | You never talk to it directly; the client does |
| Registry | A shop full of images | Docker Hub (public) or Azure Container Registry (private) |

When you type \`docker run nginx\`, the client asks the daemon. The daemon looks for the nginx image on your machine, downloads it from Docker Hub if it's missing, and starts a container from it.

## Six Words You Must Know

| Word | What it means | Rocket Pizza example |
|------|---------------|----------------------|
| Image | A sealed, read-only package: app plus everything it needs | \`menu:1.4.2\` |
| Container | A running copy of an image | Three copies of \`menu:1.4.2\` serving customers |
| Dockerfile | The recipe used to build an image | The file next to the menu code |
| Layer | One step of the recipe, saved and reused | "install libraries" is one layer |
| Volume | Storage that lives outside the container | The database's data |
| Network | A private road between containers | menu talks to db over it |

> An image never changes after it is built. To change something, you build a new image.

## Install Docker and Run Your First Container

On an Ubuntu server:

\`\`\`bash
sudo apt update && sudo apt install -y docker.io
sudo systemctl enable --now docker     # start now and on every boot
sudo usermod -aG docker $USER          # use docker without sudo (log out and in again)
docker --version

docker run hello-world                 # the classic first test
docker run -it ubuntu bash             # a shell inside an Ubuntu container
docker run -d -p 8080:80 --name web nginx
curl localhost:8080                    # nginx answers
\`\`\`

On a Mac or Windows laptop, install **Docker Desktop** instead.

| Flag | What it means |
|------|---------------|
| \`-d\` | Detached: run in the background and give me my terminal back |
| \`-p 8080:80\` | Connect port 8080 on my machine to port 80 inside the container |
| \`--name web\` | Give it a name, so I don't have to copy a random ID |
| \`-it\` | Interactive with a terminal, so I can type inside it |
| \`--rm\` | Delete the container automatically when it exits |
| \`-e KEY=value\` | Set an environment variable inside the container |

## A Container's Life

[[diagram:docker-lifecycle]]

\`\`\`bash
docker ps                    # running containers
docker ps -a                 # all containers, including stopped ones
docker stop web              # polite stop: the app gets a few seconds to finish
docker start web             # start it again
docker restart web
docker kill web              # immediate stop, no goodbye
docker pause web             # freeze it; docker unpause web to continue
docker rm web                # remove a stopped container
docker rm -f web             # stop and remove in one go
\`\`\`

## Looking Inside: Logs, Exec, Stats, Inspect

These four commands solve most problems:

\`\`\`bash
docker logs -f web              # follow the app's output live
docker logs --since 10m web     # only the last 10 minutes
docker exec -it web sh          # open a shell inside the running container
docker exec web env             # run one command inside and see the result
docker stats                    # live CPU and memory for every container
docker inspect web              # every detail: IP address, mounts, settings
docker top web                  # processes running inside
docker port web                 # which ports are published
\`\`\`

## Managing Images

\`\`\`bash
docker images                                   # what's on this machine
docker pull nginx:1.27-alpine                   # download a specific version
docker tag menu:1.4.2 rocketpizza/menu:1.4.2    # add a second name (for a registry)
docker push rocketpizza/menu:1.4.2              # upload to the registry
docker rmi nginx:1.27-alpine                    # delete an image
docker image prune                              # delete unnamed leftovers
docker system df                                # how much disk Docker uses
docker system prune -a                          # clean everything unused (careful!)
\`\`\`

An image name has three parts: \`registry/name:tag\`. For example \`rocketpizza.azurecr.io/menu:1.4.2\`. No registry means Docker Hub. No tag means \`latest\`.

## Layers: Why the Second Build Is Fast

Every line in a Dockerfile adds a **layer**. Docker remembers each layer. When you rebuild, it reuses every layer until it reaches the first line whose input changed.

[[diagram:docker-layers]]

That's why good Dockerfiles copy the dependency list and install libraries **before** copying the code. Code changes ten times a day; the library list changes once a week. With the right order, Leo's rebuilds drop from 90 seconds to 5.

## When It Breaks: "No Space Left on Device"

Tuesday morning, every pipeline on the build server fails:

\`\`\`
failed to register layer: write /var/lib/docker/...: no space left on device
\`\`\`

Maya checks:

\`\`\`bash
df -h /var/lib/docker
docker system df
\`\`\`

Months of old images, one for every build, have filled the 100 GB disk. She cleans up and schedules a weekly clean-up:

\`\`\`bash
docker system prune -a --filter "until=168h" -f   # remove unused items older than 7 days
\`\`\`

**Lesson:** images pile up quietly. Watch disk space on any machine that builds images.

## Try It Yourself

1. Run \`docker run -d -p 8080:80 --name my-web nginx:alpine\` and open \`localhost:8080\`.
2. Watch it with \`docker stats my-web\` (Ctrl+C to stop watching).
3. Go inside: \`docker exec -it my-web sh\`, then \`ls /usr/share/nginx/html\`, then \`exit\`.
4. Run Python without installing it: \`docker run -it --rm python:3.12-slim python3\`.
5. Clean up: \`docker rm -f my-web\` and \`docker system df\`.

## Key Takeaways

- The **client** takes your commands, the **daemon** does the work, the **registry** stores images.
- An **image** is the sealed package; a **container** is a running copy of it.
- \`logs\`, \`exec\`, \`stats\` and \`inspect\` answer most "what's going on?" questions.
- Layers are cached, so put the things that change least at the top of the Dockerfile.`,
};

export const DOCKER_BETTER_IMAGES: Article = {
  id: "docker-better-images",
  slug: "docker-better-images",
  title: "Better Images: The Dockerfile, Instruction by Instruction",
  description: "Every Dockerfile instruction explained, CMD vs ENTRYPOINT, multi-stage builds, .dockerignore and the golden rules.",
  week: 6,
  readTime: 14,
  xp: 100,
  tags: ["docker", "dockerfile", "security", "plain-english"],
  content: `# Better Images: The Dockerfile, Instruction by Instruction

Leo's first menu image weighs **1.1 GB**. It takes four minutes to download on every deploy, and a security scanner finds 300 known holes in it. Maya says: "The app is fine. The recipe isn't." Let's write a better recipe.

## Every Instruction, Explained

A Dockerfile is a recipe card. Each line is one instruction:

| Instruction | What it means | Example |
|-------------|---------------|---------|
| \`FROM\` | Start from this base image (always first) | \`FROM node:22-slim\` |
| \`WORKDIR\` | Go into this folder (create it if needed) | \`WORKDIR /app\` |
| \`COPY\` | Copy files from my project into the image | \`COPY src ./src\` |
| \`ADD\` | Like COPY, but can also unpack archives and download URLs | Prefer COPY: it does exactly one thing |
| \`RUN\` | Run a command while building | \`RUN npm ci\` |
| \`ENV\` | Set an environment variable inside the image | \`ENV NODE_ENV=production\` |
| \`ARG\` | A variable only available during the build | \`ARG VERSION=1.4.2\` |
| \`EXPOSE\` | Note which port the app uses (doesn't open it) | \`EXPOSE 3000\` |
| \`USER\` | Run as this user from here on | \`USER node\` |
| \`VOLUME\` | Mark a folder as data that should live outside | \`VOLUME /data\` |
| \`LABEL\` | Attach notes, like owner or version | \`LABEL team="menu"\` |
| \`HEALTHCHECK\` | How Docker can test that the app is healthy | \`HEALTHCHECK CMD curl -f localhost:3000/health\` |
| \`CMD\` | The default command when the container starts | \`CMD ["node", "server.js"]\` |
| \`ENTRYPOINT\` | The fixed program; CMD becomes its arguments | \`ENTRYPOINT ["node"]\` |

## CMD vs ENTRYPOINT: The Coffee Machine

Think of a coffee machine. The **ENTRYPOINT** is the machine itself: it always makes coffee. The **CMD** is the default button, "espresso", which you can change when you order.

\`\`\`dockerfile
ENTRYPOINT ["node"]
CMD ["server.js"]
\`\`\`

\`docker run menu\` runs \`node server.js\`. \`docker run menu worker.js\` runs \`node worker.js\`: the CMD was replaced, the ENTRYPOINT stayed.

## A Production-Ready Dockerfile

\`\`\`dockerfile
FROM node:22-slim
WORKDIR /app

# 1. Dependencies first: this layer is reused until package.json changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# 2. Then the code, which changes often
COPY src ./src

ENV NODE_ENV=production
EXPOSE 3000

# 3. Never run as root: the node image ships a ready-made "node" user
USER node

HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
\`\`\`

\`\`\`bash
docker build -t menu:1.4.2 .                    # -t name:tag, "." = this folder
docker build --no-cache -t menu:1.4.2 .         # ignore the cache, rebuild everything
docker build -f Dockerfile.prod -t menu:1.4.2 . # use a different Dockerfile
docker run -d -p 3000:3000 -e LOG_LEVEL=debug menu:1.4.2
\`\`\`

## Multi-Stage Builds: Leave the Tools Behind

To build the menu service you need compilers, TypeScript and test tools. To **run** it you need none of them. A multi-stage build uses one stage as the workshop and ships only the finished product.

[[diagram:docker-multistage]]

\`\`\`dockerfile
# Stage 1: the workshop (thrown away at the end)
FROM node:22 AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# Stage 2: what actually ships
FROM node:22-slim
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
\`\`\`

| Line | What it means |
|------|---------------|
| \`FROM node:22 AS builder\` | Start a stage and give it a name, so we can copy from it later |
| \`npm prune --omit=dev\` | Throw away test and build tools after building |
| \`FROM node:22-slim\` | A brand-new, clean stage. Nothing from the builder comes along unless we copy it |
| \`COPY --from=builder\` | Take only the finished files from the workshop |

Leo's image goes from **1.1 GB to 160 MB**. Deploys download it in seconds, and the scanner finds a handful of issues instead of 300.

Tip: \`docker build --target builder -t menu:debug .\` builds only the first stage, handy for debugging.

## .dockerignore: Don't Pack the Whole House

When you run \`docker build .\`, Docker sends the whole folder to the daemon. That includes \`node_modules\` (300 MB), the \`.git\` history and, worst of all, your \`.env\` file with passwords.

[[diagram:docker-build-context]]

Create a file called \`.dockerignore\` next to the Dockerfile:

\`\`\`
node_modules
dist
.git
.github
.vscode
.env
.env.*
*.pem
*.key
*.log
coverage
\`\`\`

## When It Breaks: The Password in the Image

A friendly stranger emails Rocket Pizza: "Your payment API key is inside your public Docker image." Leo had \`COPY . .\` and no \`.dockerignore\`, so his \`.env\` file went into the image and the image went to a public registry.

Maya's fix, in order:

1. **Rotate the key immediately.** Deleting the image is not enough; someone may already have it.
2. Add a \`.dockerignore\` that blocks \`.env\` and key files.
3. Pass secrets at run time instead: \`-e\` flags locally, Kubernetes Secrets or Azure Key Vault in production.
4. Add an image scan (for example \`trivy image menu:1.4.2\`) to the pipeline so it can't happen again.

## The Golden Rules

- **Pin versions:** \`FROM node:22-slim\`, never \`FROM node:latest\`. "Latest" changes under your feet.
- **Small base images:** slim or alpine images are a fraction of the size, with fewer things to attack.
- **Multi-stage builds:** ship the product, not the workshop.
- **Never run as root:** add \`USER\`. Containers run as root unless you say otherwise.
- **Dependencies before code:** for fast, cached rebuilds.
- **COPY, not ADD:** unless you really need its extra tricks.
- **No secrets in images:** pass them in at run time.
- **One process per container:** web server in one, database in another.
- **Add a HEALTHCHECK:** so Docker knows when the app is stuck.
- **Never fix a running container by hand:** change the Dockerfile, rebuild, redeploy.

## Try It Yourself

1. Take any small Node or Python app and write a single-stage Dockerfile. Build it and note the size with \`docker images\`.
2. Rewrite it as a multi-stage build on a slim base. Compare sizes.
3. Add a \`.dockerignore\`, put a fake \`.env\` in the folder, rebuild, and check it isn't there: \`docker run --rm yourimage ls -a\`.
4. Add \`USER\` and check with \`docker run --rm yourimage whoami\`.

## Key Takeaways

- Each Dockerfile instruction has one job; the table above is your cheat sheet.
- **ENTRYPOINT** is the fixed program, **CMD** is the default that can be swapped.
- **Multi-stage** builds and slim bases make images smaller, faster and safer.
- **.dockerignore** keeps junk and secrets out. If a secret leaks, rotate it first.`,
};
