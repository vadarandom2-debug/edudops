import type { Article } from "@/data/curriculum";

// Terraform module, part 2: provision real Azure infrastructure, then scale the config with modules, workspaces and a pipeline.

export const TF_BUILD: Article = {
  id: "terraform-azure-build",
  slug: "terraform-azure-build",
  title: "Build Rocket Pizza on Azure: Modules, Workspaces & Pipelines",
  description: "Write the real Terraform for Rocket Pizza's network, registry, Kubernetes cluster and secrets vault, then reuse it for dev, staging and prod from a pipeline.",
  week: 8,
  readTime: 18,
  xp: 150,
  tags: ["terraform", "azure", "aks", "modules", "plain-english"],
  content: `# Build Rocket Pizza on Azure: Modules, Workspaces & Pipelines

Time to build something real. Rocket Pizza's app runs in Docker containers on Kubernetes. Maya needs Azure to provide:

- a **resource group** to keep everything together,
- a **private network** for the servers,
- a **container registry** (ACR) to store the app's Docker images,
- a **Kubernetes cluster** (AKS) to run them,
- a **Key Vault** to keep passwords safe.

Then she wants the same setup three times: dev, staging and prod. And she never wants to run \`apply\` from her laptop again.

## The Plan: What We're Building

[[diagram:tf-rocket-azure]]

Everything lives inside one resource group per environment. AKS sits in a subnet of the network. It pulls images from ACR and reads secrets from Key Vault using its own Azure identity, so no passwords are stored anywhere.

## The Real Code

Maya splits the config into a few files. Terraform reads every \`.tf\` file in the folder as one config, so the split is just for humans.

**providers.tf**: which tools, and where the state lives:

\`\`\`hcl
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
  }
  backend "azurerm" {
    resource_group_name  = "tfstate-rg"
    storage_account_name = "rocketpizzatfstate"
    container_name       = "tfstate"
    key                  = "rocketpizza.tfstate"
    use_azuread_auth     = true
  }
}

provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}
\`\`\`

**main.tf**: the building itself:

\`\`\`hcl
data "azurerm_client_config" "current" {}

locals {
  prefix = "rocketpizza-\${var.environment}"
  tags   = { project = "rocket-pizza", environment = var.environment, owner = "platform-team" }
}

resource "azurerm_resource_group" "app" {
  name     = "\${local.prefix}-rg"
  location = var.location
  tags     = local.tags
}

resource "azurerm_virtual_network" "main" {
  name                = "\${local.prefix}-vnet"
  address_space       = ["10.10.0.0/16"]
  location            = azurerm_resource_group.app.location
  resource_group_name = azurerm_resource_group.app.name
  tags                = local.tags
}

resource "azurerm_subnet" "aks" {
  name                 = "aks-subnet"
  resource_group_name  = azurerm_resource_group.app.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.10.1.0/24"]
}

resource "azurerm_container_registry" "acr" {
  name                = "rocketpizza\${var.environment}acr"
  resource_group_name = azurerm_resource_group.app.name
  location            = azurerm_resource_group.app.location
  sku                 = "Basic"
  tags                = local.tags
}

resource "azurerm_kubernetes_cluster" "aks" {
  name                = "\${local.prefix}-aks"
  location            = azurerm_resource_group.app.location
  resource_group_name = azurerm_resource_group.app.name
  dns_prefix          = local.prefix

  default_node_pool {
    name           = "system"
    node_count     = var.node_count
    vm_size        = "Standard_B2s"
    vnet_subnet_id = azurerm_subnet.aks.id
  }

  identity {
    type = "SystemAssigned"
  }

  network_profile {
    network_plugin = "azure"
    service_cidr   = "10.20.0.0/16"
    dns_service_ip = "10.20.0.10"
  }

  tags = local.tags
}

# Let the cluster pull images from the registry, with no password
resource "azurerm_role_assignment" "aks_pull" {
  principal_id                     = azurerm_kubernetes_cluster.aks.kubelet_identity[0].object_id
  role_definition_name             = "AcrPull"
  scope                            = azurerm_container_registry.acr.id
  skip_service_principal_aad_check = true
}

resource "azurerm_key_vault" "kv" {
  name                      = "\${local.prefix}-kv"
  location                  = azurerm_resource_group.app.location
  resource_group_name       = azurerm_resource_group.app.name
  tenant_id                 = data.azurerm_client_config.current.tenant_id
  sku_name                  = "standard"
  enable_rbac_authorization = true
  tags                      = local.tags
}
\`\`\`

**outputs.tf**: what the app team needs to know:

\`\`\`hcl
output "acr_login_server" { value = azurerm_container_registry.acr.login_server }
output "aks_name"         { value = azurerm_kubernetes_cluster.aks.name }
output "key_vault_uri"    { value = azurerm_key_vault.kv.vault_uri }
\`\`\`

### The important lines, explained

| Line | What it means |
|------|---------------|
| \`backend "azurerm"\` | Keep the state in shared, locked Azure storage (from the last lesson) |
| \`prefix = "rocketpizza-\${var.environment}"\` | Every name starts the same way, so you can tell dev from prod at a glance |
| \`address_space = ["10.10.0.0/16"]\` | The network's private address range: about 65,000 addresses |
| \`address_prefixes = ["10.10.1.0/24"]\` | A smaller slice of 256 addresses for the cluster |
| \`name = "rocketpizza\${var.environment}acr"\` | Registry names must be unique across all of Azure, letters and numbers only |
| \`vm_size = "Standard_B2s"\` | Small, cheap machines (2 CPUs, 4 GB). Perfect for learning and dev |
| \`identity { type = "SystemAssigned" }\` | Azure gives the cluster its own identity, like a staff badge |
| \`service_cidr = "10.20.0.0/16"\` | Kubernetes' internal addresses. Must **not** overlap the network (see the story below) |
| \`role_definition_name = "AcrPull"\` | The cluster's badge may only **pull** images from this one registry. Nothing else |
| \`enable_rbac_authorization = true\` | Who may read secrets is controlled by Azure roles, not by passwords |

Run it:

\`\`\`bash
az login
terraform init
terraform plan -out=tfplan     # save the exact plan
terraform apply tfplan         # apply exactly what you reviewed
\`\`\`

Saving the plan with \`-out\` means \`apply\` does **exactly** what you read, even if something changed in between. Building an AKS cluster takes about 5 to 10 minutes.

## When It Breaks: The Network That Overlapped Itself

Maya's first try used \`10.0.0.0/16\` for the network and no \`network_profile\` block. After eight minutes of waiting:

\`\`\`text
Error: creating Kubernetes Cluster ... ServiceCidrOverlapExistingSubnetsCidr:
The specified service CIDR 10.0.0.0/16 is conflicted with an existing subnet CIDR 10.0.1.0/24
\`\`\`

Kubernetes needs its own private address range for services, and by default AKS picks \`10.0.0.0/16\`, the very same range as her network. Two streets with the same house numbers: packets wouldn't know where to go.

The fix: give the network \`10.10.0.0/16\` and Kubernetes services \`10.20.0.0/16\`, written down in code so it can never happen again in any environment. This is the quiet superpower of IaC: **you fix a mistake once, for every copy.**

## Modules: Write Once, Use Everywhere

A **module** is a folder of Terraform files that you can use like a single building block, with inputs and outputs. Think of a pizza base recipe: you write it once and every pizza uses it, with different toppings.

[[diagram:tf-module]]

Maya turns the registry into a module:

\`\`\`text
modules/
  acr/
    main.tf        # the azurerm_container_registry resource
    variables.tf   # inputs: name, resource_group_name, location, sku
    outputs.tf     # outputs: id, login_server
\`\`\`

\`\`\`hcl
# modules/acr/variables.tf
variable "name" { type = string }
variable "resource_group_name" { type = string }
variable "location" { type = string }
variable "sku" {
  type    = string
  default = "Basic"
}

# modules/acr/outputs.tf
output "id" { value = azurerm_container_registry.this.id }
output "login_server" { value = azurerm_container_registry.this.login_server }
\`\`\`

Using it from the main config:

\`\`\`hcl
module "acr" {
  source              = "./modules/acr"
  name                = "rocketpizza\${var.environment}acr"
  resource_group_name = azurerm_resource_group.app.name
  location            = var.location
  sku                 = var.environment == "prod" ? "Standard" : "Basic"
}

# Use its outputs like any other value
output "acr_login_server" { value = module.acr.login_server }
\`\`\`

| Idea | What it means |
|------|---------------|
| \`source\` | Where the module lives: a local folder, a Git repo, or the public registry |
| Inputs | The module's variables. You fill them in when you call it |
| Outputs | What the module hands back, used as \`module.acr.login_server\` |
| Registry | [registry.terraform.io](https://registry.terraform.io) has thousands of ready-made modules. Microsoft publishes Azure Verified Modules there |

Run \`terraform init\` after adding a module, so Terraform can find it. Always pin a version for registry modules.

## Workspaces: dev, staging and prod

Now the same code needs to run three times, with three separate states. **Workspaces** give one folder several independent state files.

[[diagram:tf-workspaces]]

\`\`\`bash
terraform workspace new dev
terraform workspace new staging
terraform workspace new prod
terraform workspace list          # the * marks where you are
terraform workspace select staging
terraform apply -var-file="staging.tfvars"
\`\`\`

Inside the code, \`terraform.workspace\` holds the current name, so names can follow it automatically: \`"rocketpizza-\${terraform.workspace}-rg"\`.

Each environment gets its own small answers file:

| File | environment | node_count | ACR sku |
|------|-------------|------------|---------|
| \`dev.tfvars\` | dev | 1 | Basic |
| \`staging.tfvars\` | staging | 2 | Basic |
| \`prod.tfvars\` | prod | 3 | Standard |

> Workspaces are great for learning and small teams. Bigger teams often use a separate folder and backend per environment (envs/dev, envs/prod) so prod can have stricter access.

## Terraform in the Pipeline

Maya's last rule: **nobody applies from a laptop**. Changes go through Git, like app code:

[[diagram:tf-pipeline]]

1. **Code:** Leo changes a \`.tf\` file on a branch and opens a pull request.
2. **Check:** the pipeline runs \`terraform fmt -check\`, \`validate\` and \`plan\`.
3. **Review:** Maya reads the plan in the pull request. Any \`-\` or \`-/+\` gets a hard look.
4. **Apply:** after merging, the pipeline applies the saved plan, after an approval for prod.

An Azure DevOps version looks like this (you'll learn Azure Pipelines in the Azure DevOps module):

\`\`\`yaml
stages:
  - stage: Plan
    jobs:
      - job: plan
        pool:
          vmImage: ubuntu-latest
        steps:
          - script: |
              terraform init
              terraform fmt -check
              terraform validate
              terraform plan -var-file=prod.tfvars -out=tfplan
            displayName: Terraform plan
          - publish: tfplan
            artifact: tfplan

  - stage: Apply
    dependsOn: Plan
    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
    jobs:
      - deployment: apply
        environment: rocketpizza-prod   # a person must approve before this runs
        pool:
          vmImage: ubuntu-latest
        strategy:
          runOnce:
            deploy:
              steps:
                - checkout: self
                - download: current
                  artifact: tfplan
                - script: |
                    terraform init
                    terraform apply $(Pipeline.Workspace)/tfplan/tfplan
                  displayName: Terraform apply
\`\`\`

| Line | What it means |
|------|---------------|
| \`terraform fmt -check\` | Fail if the code isn't tidy. Keeps reviews about logic, not spaces |
| \`plan -out=tfplan\` then \`publish\` | Save the reviewed plan and hand it to the next stage |
| \`condition: ... refs/heads/main\` | Only apply from main, never from a branch |
| \`environment: rocketpizza-prod\` | Pause for a human approval before touching production |
| \`terraform apply .../tfplan\` | Apply exactly the plan that was reviewed, no surprises |

The pipeline logs in to Azure with a **service connection**, not a personal password. You'll set one up in the Azure DevOps module.

## Best Practices

- **Remote state with locking.** Never commit \`.tfstate\` files.
- **Pin versions** of Terraform, providers and modules (\`~> 4.0\`).
- **Always plan first** and read the summary line before every apply.
- **Use variables, not hard-coded values**, so one config fits every environment.
- **Modules for anything repeated**, but don't wrap a single resource just for fun.
- **Tag everything**: environment, owner, project. You'll thank yourself when the bill arrives.
- **Keep secrets out of code and tfvars.** Use Key Vault or pipeline secrets.
- **Use data sources** to look up things Terraform doesn't own, instead of copying IDs.
- **Run fmt and validate in CI** on every pull request.
- **Never edit state by hand.** Use the \`terraform state\` commands.

## Try It Yourself

1. Create the state storage (resource group, storage account, \`tfstate\` container) from the last lesson.
2. Add the \`backend "azurerm"\` block and run \`terraform init\`.
3. Add a resource group, a network (\`10.10.0.0/16\`), a subnet (\`10.10.1.0/24\`) and a Basic ACR.
4. Run \`terraform plan\`. It should say **4 to add**. Then apply.
5. Check the state file appeared in the blob container, and run \`terraform state list\`.
6. Challenge: move the ACR into \`modules/acr\` and call it with a \`module\` block. Use \`terraform state mv azurerm_container_registry.acr module.acr.azurerm_container_registry.this\` so it isn't recreated.
7. Clean up with \`terraform destroy\`. AKS costs money every hour, so don't leave it running.

## Key Takeaways

- A real Azure app needs a resource group, network, registry, cluster and vault, all describable in a few files.
- Write network ranges down explicitly. Overlapping ranges are a classic AKS failure.
- **Modules** are reusable blocks with inputs and outputs.
- **Workspaces** or per-environment folders plus **tfvars** give you dev, staging and prod from one codebase.
- In a team, Terraform runs from a **pipeline**: plan on the pull request, apply after review and approval.`,
};
