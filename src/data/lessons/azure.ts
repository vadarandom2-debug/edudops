import type { Article } from "@/data/curriculum";

// Azure module, part 1: cloud basics and the core DevOps services, continuing the Rocket Pizza story.

export const AZURE_PLAIN: Article = {
  id: "azure-plain-english",
  slug: "azure-plain-english",
  title: "Azure: Your First Map of the Cloud",
  description: "What the cloud really is, how Azure organises everything from subscriptions to resource groups, and your first steps with the portal and the az command.",
  week: 8,
  readTime: 14,
  xp: 100,
  tags: ["azure", "cloud", "plain-english"],
  content: `# Azure: Your First Map of the Cloud

When Rocket Pizza started, the app ran on one old server in a cupboard behind the kitchen. When it overheated on a hot Saturday, the website went down at the busiest hour of the week.

Today Rocket Pizza runs on **Microsoft Azure**, one of the three biggest cloud platforms (with AWS and Google Cloud). Azure has over 200 services in more than 60 regions around the world. You don't need to know them all. This module teaches the handful a DevOps engineer uses every day.

## Why Rent a Cloud?

The cloud is **renting computers in someone else's data centre**, paying by the hour, and getting them in minutes instead of weeks.

| | Server in the cupboard | Cloud |
|-|------------------------|-------|
| Cost | Buy hardware up front | Pay for what you use, by the hour or second |
| Getting a new server | Order, wait, install: weeks | One command: minutes |
| Busy Saturday night | Hope it copes | Add servers, remove them on Monday |
| Broken hard disk | Your problem, at 2 a.m. | Microsoft's problem |
| Reaching customers abroad | One building, one city | Data centres all over the world |

The catch: the meter is always running. A server you forget about keeps charging you. We'll fix that in the last Azure lesson.

## IaaS, PaaS, SaaS: The Pizza Way

Cloud services come in three main flavours. The easiest way to remember them is with pizza.

[[diagram:azure-pizza-models]]

| Model | Pizza version | You look after | Azure looks after | Azure example |
|-------|---------------|----------------|-------------------|---------------|
| On-premises | Make it all at home | Everything | Nothing | Your own servers |
| **IaaS** (Infrastructure) | Rent a kitchen, cook yourself | Operating system, runtime, app | Hardware, network, building | Virtual Machines |
| **PaaS** (Platform) | Pizza delivered, you set the table | Just your app and data | OS, patches, scaling | AKS, App Service |
| **SaaS** (Software) | Eat at the restaurant | Nothing, just use it | Everything | Microsoft 365, Teams |

For DevOps you'll mostly use **IaaS** (virtual machines) and **PaaS** (AKS, App Service, Container Registry). The trend is towards PaaS: less patching, more shipping.

## Regions and Availability Zones

A **region** is a part of the world where Azure has data centres, like West Europe (Netherlands), Germany West Central (Frankfurt) or Central India (Pune).

Most regions have **availability zones**: two or more separate buildings, each with its own power, cooling and network, a few kilometres apart. If one building floods or loses power, the others keep running.

[[diagram:azure-regions]]

How Maya chooses a region for Rocket Pizza:

1. **Close to customers.** Shorter distance means faster pages.
2. **Rules about data.** European customer data should stay in Europe (GDPR).
3. **The service exists there.** Not every service is in every region.
4. **Price.** The same machine can cost a little more or less in different regions.

## How Azure Organises Everything

Azure has a tidy family tree. Understanding it makes billing, access and clean-up easy.

[[diagram:azure-hierarchy]]

| Level | What it means | Rocket Pizza example |
|-------|---------------|----------------------|
| **Tenant** (Microsoft Entra ID) | Your company's front door: all users and logins | rocketpizza.com |
| **Management group** | A folder of subscriptions, to apply rules to many at once | "All Rocket Pizza" |
| **Subscription** | A billing account with its own bill and limits | rocketpizza-prod, rocketpizza-dev |
| **Resource group** | A box that holds everything for one app and environment | rocketpizza-dev-rg |
| **Resource** | One actual thing: a VM, a database, a registry | rocketpizza-dev-aks |

Rules and permissions **flow down** the tree. Give Leo access to a resource group and he can use everything inside it, but nothing in other groups.

## The Portal and Cloud Shell

The **Azure portal** ([portal.azure.com](https://portal.azure.com)) is the website for Azure. It's great for exploring, learning and looking at dashboards. Things to find on your first visit:

- **The search bar** at the top: the fastest way to any service.
- **Resource groups**: see everything you've created.
- **Cost Management + Billing**: see what you're spending.
- **Cloud Shell**, the \`>_\` icon at the top: a terminal in your browser with \`az\`, \`kubectl\`, \`terraform\` and \`git\` already installed and logged in.

| Use the portal when... | Use the command line when... |
|------------------------|------------------------------|
| You're exploring or learning | You'll do it more than once |
| You want a graph or dashboard | You want it in a script or pipeline |
| It's a one-off check | You need the same result every time |

## Azure CLI Essentials

The **Azure CLI** is the \`az\` command. Install it on your computer:

\`\`\`bash
# macOS
brew install azure-cli
# Windows
winget install -e --id Microsoft.AzureCLI
# Ubuntu / Debian
curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash

az version
\`\`\`

The commands you'll use on day one:

\`\`\`bash
az login                                   # opens the browser to sign in
az login --use-device-code                 # for a server with no browser
az account list --output table             # all your subscriptions
az account show                            # which one am I using right now?
az account set --subscription "rocketpizza-dev"
az account list-locations --output table   # every region
az resource list --output table            # everything in this subscription
az vm create --help                        # help for any command
\`\`\`

Every \`az\` command speaks the same patterns:

| Pattern | Example | What it means |
|---------|---------|---------------|
| \`az <service> <action>\` | \`az group list\` | Service first, then what to do |
| \`--output table\` (or \`-o table\`) | \`az group list -o table\` | Easy to read for humans |
| \`-o json\` / \`-o tsv\` | \`az group list -o tsv\` | Full details / plain values for scripts |
| \`--query\` | \`az group list --query "[].name" -o tsv\` | Pick only the fields you want |
| \`-g\` and \`-n\` | \`az vm start -g my-rg -n my-vm\` | Short for \`--resource-group\` and \`--name\` |

## Resource Groups

A resource group is a **box for one app in one environment**. When you're done, delete the box and everything inside disappears.

\`\`\`bash
az group create --name rocketpizza-dev-rg --location westeurope
az group list --output table
az group show --name rocketpizza-dev-rg
az group exists --name rocketpizza-dev-rg

# Tags: labels for cost tracking and finding owners
az group update --name rocketpizza-dev-rg --tags environment=dev project=rocket-pizza owner=maya

az resource list --resource-group rocketpizza-dev-rg --output table

# Delete the box and EVERYTHING in it
az group delete --name rocketpizza-dev-rg --yes --no-wait
\`\`\`

Good habits for resource groups:

- **One group per app per environment**: \`rocketpizza-dev-rg\`, \`rocketpizza-prod-rg\`.
- **Things that live and die together go together.** The app's cluster and registry share a group.
- **Give access at the group level**, not the whole subscription.
- **Tag every group** with environment, owner and project.

## When It Breaks: The Wrong Subscription

Leo wanted to test a new database setting, so he created a database from his terminal. An hour later, Maya got an alert: a strange new database had appeared in **production**.

Leo's \`az\` was still pointed at the prod subscription from a debugging session the week before. Nothing was hurt, but it could have been.

The team's new habits:

\`\`\`bash
az account show --query name -o tsv        # always check before you create
az account set --subscription "rocketpizza-dev"
\`\`\`

And a bigger fix: Leo's account now has only **Reader** access to production. Changes to prod go through the pipeline. You'll set that up in the RBAC section of the last Azure lesson.

## Try It Yourself

1. Create a free Azure account (it comes with free credit for new users).
2. Open **Cloud Shell** in the portal and run \`az account show\`.
3. Create a resource group: \`az group create -n learn-rg -l westeurope\`.
4. Add tags to it, then find it in the portal and look at the **Tags** page.
5. Run \`az group list --query "[].name" -o tsv\`. Only names come back.
6. Delete it: \`az group delete -n learn-rg --yes\`.

## Key Takeaways

- The cloud is **renting computers by the hour**: fast, flexible, and the meter is always running.
- **IaaS** you manage the OS, **PaaS** you manage the app, **SaaS** you just use it.
- **Regions** are places, **availability zones** are separate buildings inside a region.
- Azure's tree: **tenant, management group, subscription, resource group, resource.**
- Use the **portal** to explore and the **az CLI** for anything you'll repeat.

Next: [Azure Services for DevOps](/learn/azure-devops-services).`,
};

export const AZURE_SERVICES: Article = {
  id: "azure-devops-services",
  slug: "azure-devops-services",
  title: "Azure Services for DevOps: VMs, AKS, ACR & Key Vault",
  description: "The four Azure services Rocket Pizza runs on: virtual machines, managed Kubernetes, a private image registry and a safe for secrets, with real commands.",
  week: 8,
  readTime: 16,
  xp: 125,
  tags: ["azure", "aks", "acr", "key-vault", "plain-english"],
  content: `# Azure Services for DevOps: VMs, AKS, ACR & Key Vault

Azure has over 200 services, but a DevOps team uses a focused set of about fifteen. Here's the map, grouped by what each one is for:

[[diagram:azure-services-map]]

In this lesson we'll get hands-on with the four that Rocket Pizza's app actually runs on: **Virtual Machines**, **AKS**, **ACR** and **Key Vault**. Together they form the path from Leo's code to a hungry customer.

[[diagram:azure-deploy-flow]]

## Virtual Machines: A Computer You Rent

A **virtual machine** (VM) is a whole computer in Azure's data centre: you choose its size and operating system, and you look after everything on it. That's IaaS. Rocket Pizza uses one for an old reporting tool that can't run in a container.

\`\`\`bash
az vm create \\
  --resource-group rocketpizza-dev-rg \\
  --name reports-vm \\
  --image Ubuntu2404 \\
  --size Standard_B2s \\
  --admin-username azureuser \\
  --generate-ssh-keys

az vm open-port -g rocketpizza-dev-rg -n reports-vm --port 80
az vm list-ip-addresses -g rocketpizza-dev-rg -n reports-vm -o table
ssh azureuser@<public-ip>
\`\`\`

| Line | What it means |
|------|---------------|
| \`--image Ubuntu2404\` | Start from Ubuntu Linux 24.04 |
| \`--size Standard_B2s\` | 2 CPUs and 4 GB of memory |
| \`--admin-username azureuser\` | The Linux user you'll log in as |
| \`--generate-ssh-keys\` | Create a key pair for login, so there's no password to guess |
| \`az vm open-port --port 80\` | Allow web traffic in through the firewall |

Choosing a size:

| Size | CPUs / memory | Good for |
|------|---------------|----------|
| Standard_B1s | 1 / 1 GB | Tiny tests |
| Standard_B2s | 2 / 4 GB | Learning and dev |
| Standard_D2s_v3 | 2 / 8 GB | Normal production apps |
| Standard_D4s_v3 | 4 / 16 GB | Heavier production apps |

### Stop is not the same as deallocate

This catches nearly everyone once:

[[diagram:azure-vm-states]]

\`\`\`bash
az vm stop -g rocketpizza-dev-rg -n reports-vm        # turned off, but STILL billed for compute
az vm deallocate -g rocketpizza-dev-rg -n reports-vm  # turned off AND released: compute billing stops
az vm start -g rocketpizza-dev-rg -n reports-vm
az vm resize -g rocketpizza-dev-rg -n reports-vm --size Standard_D2s_v3
az vm delete -g rocketpizza-dev-rg -n reports-vm --yes
\`\`\`

"Stopped" keeps the machine reserved for you, like keeping a table booked at a restaurant: you pay for it. "Deallocated" gives the table back. In both cases you still pay a little for the disk.

## AKS: Kubernetes Without the Hard Parts

**Azure Kubernetes Service** is Kubernetes that Microsoft runs for you. The "brain" of the cluster (the control plane) is managed by Azure, and on the Free tier it costs nothing. You pay for the worker machines (nodes) that run your containers. That's PaaS.

\`\`\`bash
az aks create \\
  --resource-group rocketpizza-dev-rg \\
  --name rocketpizza-dev-aks \\
  --node-count 2 \\
  --node-vm-size Standard_B2s \\
  --generate-ssh-keys

az aks get-credentials -g rocketpizza-dev-rg -n rocketpizza-dev-aks
kubectl get nodes
\`\`\`

\`\`\`text
NAME                                STATUS   ROLES    AGE   VERSION
aks-nodepool1-31718369-vmss000000   Ready    <none>   4m    v1.33.2
aks-nodepool1-31718369-vmss000001   Ready    <none>   4m    v1.33.2
\`\`\`

\`get-credentials\` writes the cluster's address and your login into \`~/.kube/config\`, so \`kubectl\` knows where to talk. After that, everything from the Kubernetes module works the same.

\`\`\`bash
az aks scale -g rocketpizza-dev-rg -n rocketpizza-dev-aks --node-count 3   # more nodes
az aks stop  -g rocketpizza-dev-rg -n rocketpizza-dev-aks                  # stop paying for nodes overnight
az aks start -g rocketpizza-dev-rg -n rocketpizza-dev-aks
az aks list -o table
\`\`\`

## ACR: Rocket Pizza's Private Image Shelf

**Azure Container Registry** stores your Docker images, privately, close to your cluster. Docker Hub is a public library. ACR is your own locked shelf.

\`\`\`bash
az acr create -g rocketpizza-dev-rg -n rocketpizzadevacr --sku Basic
az acr login --name rocketpizzadevacr

# Push an image you built locally
docker tag menu:1.4.0 rocketpizzadevacr.azurecr.io/menu:1.4.0
docker push rocketpizzadevacr.azurecr.io/menu:1.4.0

# Or let Azure build it for you, no Docker needed on your laptop
az acr build --registry rocketpizzadevacr --image menu:1.4.1 .

az acr repository list --name rocketpizzadevacr -o table
az acr repository show-tags --name rocketpizzadevacr --repository menu -o table

# Let the cluster pull from this registry
az aks update -g rocketpizza-dev-rg -n rocketpizza-dev-aks --attach-acr rocketpizzadevacr
\`\`\`

| Line | What it means |
|------|---------------|
| \`-n rocketpizzadevacr\` | Registry names are unique across all of Azure, letters and numbers only |
| \`--sku Basic\` | The cheapest tier. Standard and Premium add speed, storage and replication |
| \`rocketpizzadevacr.azurecr.io/menu:1.4.0\` | Registry address, image name, version tag |
| \`az acr build\` | Upload the code and build the image in Azure |
| \`--attach-acr\` | Give the cluster's identity permission to pull images. No password stored |

## Key Vault: The Safe for Passwords

Writing a password in code or a config file is like taping your house key to the front door. **Key Vault** is a safe: the app asks for the secret when it needs it, and Azure checks who's asking.

\`\`\`bash
az keyvault create -g rocketpizza-dev-rg -n rocketpizza-dev-kv \\
  --location westeurope --enable-rbac-authorization true

# Allow yourself to manage secrets in this vault
az role assignment create \\
  --assignee $(az ad signed-in-user show --query id -o tsv) \\
  --role "Key Vault Secrets Officer" \\
  --scope $(az keyvault show -n rocketpizza-dev-kv --query id -o tsv)

az keyvault secret set  --vault-name rocketpizza-dev-kv --name db-password --value 'Change-Me-123!'
az keyvault secret show --vault-name rocketpizza-dev-kv --name db-password --query value -o tsv
az keyvault secret list --vault-name rocketpizza-dev-kv -o table
\`\`\`

| Idea | What it means |
|------|---------------|
| Secret | A password, connection string or API key |
| Version | Every time you change a secret, the old value is kept as an older version |
| \`--enable-rbac-authorization\` | Who can read which secret is decided by Azure roles |
| Key Vault Secrets User | The role an app needs to **read** secrets. Nothing more |

To get secrets into pods, AKS has a Key Vault add-on (\`az aks enable-addons --addons azure-keyvault-secrets-provider\`) that mounts secrets as files, using the cluster's identity. No password ever lands in Git.

## When It Breaks: ImagePullBackOff

Leo deploys the new menu service to AKS, and the pod never starts:

\`\`\`text
$ kubectl get pods
NAME                    READY   STATUS             RESTARTS   AGE
menu-7c9d8f6b5d-x2kqp   0/1     ImagePullBackOff   0          2m

$ kubectl describe pod menu-7c9d8f6b5d-x2kqp
  Failed to pull image "rocketpizzadevacr.azurecr.io/menu:1.4.1":
  failed to authorize: 401 Unauthorized
\`\`\`

The image exists, but the cluster isn't allowed to fetch it. This was a brand-new cluster, and nobody had connected it to the registry.

Maya checks and fixes it:

\`\`\`bash
az aks check-acr -g rocketpizza-dev-rg -n rocketpizza-dev-aks --acr rocketpizzadevacr.azurecr.io
az aks update   -g rocketpizza-dev-rg -n rocketpizza-dev-aks --attach-acr rocketpizzadevacr
kubectl rollout restart deployment/menu
\`\`\`

Then she adds the \`AcrPull\` role assignment to the Terraform code, so every future cluster is born connected.

## Try It Yourself

1. Create a resource group and a \`Standard_B1s\` Ubuntu VM. SSH into it.
2. Run \`az vm stop\`, then look at the VM in the portal: it says "Stopped" but still bills. Now run \`az vm deallocate\`.
3. Create a Basic ACR and use \`az acr build\` on any folder with a small Dockerfile.
4. Create a Key Vault, give yourself the Secrets Officer role, then set and read a secret.
5. Delete the resource group when you're done.

## Key Takeaways

- **VMs** are rented computers (IaaS). **Deallocate**, don't just stop, to stop paying for compute.
- **AKS** is managed Kubernetes. Azure runs the brain, you pay for the nodes. \`az aks stop\` saves money.
- **ACR** is your private image shelf. \`--attach-acr\` lets AKS pull without passwords.
- **Key Vault** is the safe for secrets. Apps read them with an identity, not a password.

Next: [Secure, Watch & Save](/learn/azure-secure-monitor-cost).`,
};
