import type { Article } from "@/data/curriculum";

// Docker module: data, networks, Compose, Azure Container Registry and the pipeline.

export const DOCKER_DATA_NET: Article = {
  id: "docker-volumes-networks-compose",
  slug: "docker-volumes-networks-compose",
  title: "Volumes, Networks, Compose & Azure Container Registry",
  description: "Keep data safe, let containers talk by name, start a whole app with one command, and ship images through ACR and the pipeline.",
  week: 6,
  readTime: 15,
  xp: 125,
  tags: ["docker", "compose", "azure", "acr", "plain-english"],
  content: `# Volumes, Networks, Compose & Azure Container Registry

Real apps are never one container. Rocket Pizza has a website, a menu service, a database and a cache. They need to **keep data**, **talk to each other**, **start together**, and **travel to production**. This lesson covers all four.

## Containers Forget Everything

Leo runs Postgres in a container, adds 50 test orders, then removes the container to try a new version:

\`\`\`bash
docker run -d --name db -e POSTGRES_PASSWORD=dev postgres:17
# ... adds 50 orders ...
docker rm -f db
docker run -d --name db -e POSTGRES_PASSWORD=dev postgres:17
\`\`\`

All 50 orders are gone. A container's own files live and die with it, like writing on a whiteboard in a hotel room. To keep anything, store it **outside** the container.

## Three Ways to Keep Data

[[diagram:docker-storage]]

| Type | How to write it | Best for |
|------|-----------------|----------|
| Named volume | \`-v pgdata:/var/lib/postgresql/data\` | Databases and anything precious. Docker manages where it lives |
| Bind mount | \`-v $(pwd):/app\` | Development: edit code on your laptop and the container sees it instantly |
| Read-only mount | \`-v ./config:/app/config:ro\` | Config files the app must not change |
| tmpfs | \`--tmpfs /tmp/cache\` | Temporary or sensitive data kept in memory only |

\`\`\`bash
docker volume create pgdata
docker run -d --name db -e POSTGRES_PASSWORD=dev \\
  -v pgdata:/var/lib/postgresql/data postgres:17
docker rm -f db                         # remove the container...
docker run -d --name db -e POSTGRES_PASSWORD=dev \\
  -v pgdata:/var/lib/postgresql/data postgres:17   # ...the orders are still there

docker volume ls                        # list volumes
docker volume inspect pgdata            # where it lives on the host
docker volume rm pgdata                 # delete it (the data goes too!)
docker volume prune                     # delete all unused volumes
\`\`\`

## Docker Networks: Containers Talk by Name

Inside a Docker network, containers find each other **by name**, like phone extensions in an office. The menu service doesn't need the database's IP address; it just connects to \`db\`.

[[diagram:docker-network]]

\`\`\`bash
docker network ls                       # bridge (default), host, none
docker network create pizza-net

docker run -d --name db   --network pizza-net -e POSTGRES_PASSWORD=dev postgres:17
docker run -d --name menu --network pizza-net -e DB_HOST=db menu:1.4.2

docker exec menu ping -c1 db            # "db" resolves to the database container
docker network inspect pizza-net        # who is connected
docker network connect pizza-net web    # add an existing container
docker network disconnect pizza-net web
\`\`\`

| Network type | What it means |
|--------------|---------------|
| bridge | The default private network on one machine. Make your own named one so names work |
| host | The container uses the machine's network directly, with no separation |
| none | No network at all, fully cut off |

Only ports you publish with \`-p\` can be reached from outside. The database has no \`-p\`, so customers can't reach it. That's exactly what we want.

## Docker Compose: The Whole App in One File

Typing four long \`docker run\` commands every morning is slow and error-prone. **Docker Compose** writes them all down in one file and starts everything with one command.

[[diagram:docker-compose-stack]]

\`\`\`yaml
# compose.yml
services:
  web:
    image: nginx:1.27-alpine
    ports:
      - "80:80"
    volumes:
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro
    depends_on:
      - menu

  menu:
    build: ./menu
    environment:
      DB_HOST: db
      REDIS_URL: redis://cache:6379
    depends_on:
      - db
      - cache
    restart: unless-stopped

  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: dev-only-password
    volumes:
      - pgdata:/var/lib/postgresql/data

  cache:
    image: redis:7-alpine

volumes:
  pgdata:
\`\`\`

| Line | What it means |
|------|---------------|
| \`services:\` | The list of containers that make up the app |
| \`image:\` | Use a ready-made image |
| \`build: ./menu\` | Build an image from the Dockerfile in that folder |
| \`ports: "80:80"\` | Only the web server is published to the outside |
| \`depends_on:\` | Start these first |
| \`restart: unless-stopped\` | If it crashes, start it again |
| \`volumes: pgdata:\` | Create a named volume so orders survive restarts |

All services join one network automatically, so \`menu\` reaches the database at \`db\` and the cache at \`cache\`.

\`\`\`bash
docker compose up -d               # start everything in the background
docker compose up -d --build       # rebuild images first
docker compose ps                  # status of every service
docker compose logs -f menu        # follow one service's logs
docker compose exec db psql -U postgres     # open the database console
docker compose up -d --scale menu=3         # run three copies of menu
docker compose stop                # stop, keep everything
docker compose down                # stop and remove containers and network
docker compose down -v             # ...and the volumes too (data is lost!)
\`\`\`

Older tutorials write \`docker-compose\` with a dash. Today it's built in: \`docker compose\`.

## Azure Container Registry: Your Private Image Shop

Docker Hub is public. Rocket Pizza's images should be private and close to its servers in Azure. That's **Azure Container Registry (ACR)**.

\`\`\`bash
az login
az group create --name rocketpizza-rg --location westeurope
az acr create --resource-group rocketpizza-rg --name rocketpizzaacr --sku Basic

az acr login --name rocketpizzaacr                          # log Docker in to ACR
docker tag menu:1.4.2 rocketpizzaacr.azurecr.io/menu:1.4.2  # name it for ACR
docker push rocketpizzaacr.azurecr.io/menu:1.4.2            # upload

az acr repository list --name rocketpizzaacr --output table
az acr repository show-tags --name rocketpizzaacr --repository menu

# No Docker on your machine? Let Azure build it for you:
az acr build --registry rocketpizzaacr --image menu:1.4.3 .
\`\`\`

| ACR tier | Storage included | Good for |
|----------|------------------|----------|
| Basic | 10 GB | Learning and small projects |
| Standard | 100 GB | Most production teams |
| Premium | 500 GB | Big companies, copies in several regions, private networking |

Registry names must be unique across all of Azure and use only letters and numbers.

## Docker in the Pipeline

Nobody at Rocket Pizza builds production images on a laptop. The pipeline does it, the same way every time:

[[diagram:docker-acr-pipeline]]

| Stage | What happens | Docker's job |
|-------|--------------|--------------|
| Code | Leo pushes to main | Nothing yet |
| Build | The pipeline starts | \`docker build -t menu:4812 .\` |
| Test | Tests run inside the new image | \`docker run menu:4812 npm test\` |
| Package | The image goes to the registry | \`docker push .../menu:4812\` |
| Deploy | Kubernetes runs the new image | AKS pulls \`menu:4812\` |
| Monitor | Watch the running containers | CPU, memory and errors per container |

In Azure DevOps, one task builds and pushes:

\`\`\`yaml
# azure-pipelines.yml
trigger:
  branches:
    include: [main]

pool:
  vmImage: ubuntu-latest

steps:
  - task: Docker@2
    displayName: Build and push to ACR
    inputs:
      command: buildAndPush
      repository: menu
      dockerfile: Dockerfile
      containerRegistry: acr-connection    # a saved, secure link to ACR
      tags: |
        $(Build.BuildId)
\`\`\`

Tagging with the build number means you always know exactly which build is running, and you can go back to any earlier one.

## Docker Cheat Sheet

| Command | What it does |
|---------|--------------|
| \`docker run -d -p 8080:80 img\` | Run in the background with a port |
| \`docker run -it --rm img sh\` | Throwaway container with a shell |
| \`docker ps -a\` | All containers |
| \`docker logs -f name\` | Follow logs |
| \`docker exec -it name sh\` | Shell inside a running container |
| \`docker build -t name:tag .\` | Build an image |
| \`docker push / pull img:tag\` | Upload / download an image |
| \`docker volume ls\` | List volumes |
| \`docker network create net\` | Create a network |
| \`docker compose up -d\` | Start the whole app |
| \`docker compose down -v\` | Stop it and delete its data |
| \`az acr login --name reg\` | Log in to ACR |
| \`az acr build -r reg -t img:tag .\` | Build in Azure |
| \`docker system prune -a\` | Free disk space |

## Try It Yourself

1. Save the compose file above (swap the menu service for any small app, or remove it) and run \`docker compose up -d\`.
2. Check \`docker compose ps\`: everything should say running.
3. Open the database with \`docker compose exec db psql -U postgres\`, create a table, then \`\\q\`.
4. Run \`docker compose down\` and \`docker compose up -d\`. Your table is still there.
5. Now run \`docker compose down -v\`. Start again: the table is gone. You've seen what volumes do.

## Key Takeaways

- Containers forget; **volumes** remember. Use named volumes for real data.
- On one **network**, containers reach each other by name; only published ports are public.
- **Compose** starts a whole multi-container app from one file.
- **ACR** is Azure's private registry. The **pipeline** builds once, tags with the build number and pushes there.`,
};
