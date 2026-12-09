import type { Article } from "@/data/curriculum";

// Terraform module: variables, outputs and the state file.

export const TF_STATE: Article = {
  id: "terraform-variables-state",
  slug: "terraform-variables-state",
  title: "Terraform Variables, Outputs & State",
  description: "Make one config work for every environment, and understand the state file: Terraform's memory, and the thing teams most often break.",
  week: 8,
  readTime: 15,
  xp: 125,
  tags: ["terraform", "state", "azure", "plain-english"],
  content: `# Terraform Variables, Outputs & State

In the last lesson Maya's config had names like \`rocketpizza-dev-rg\` written straight into the code. Now she needs dev, staging **and** production. Copying the files three times would bring back the exact mess IaC was meant to fix.

The answer is **variables** for the parts that change, **outputs** for the results you need back, and a safe home for Terraform's memory: the **state**.

## Variables: The Blanks on a Form

A variable is like a blank on a delivery form: the form stays the same, only the address changes. Put them in \`variables.tf\`:

\`\`\`hcl
variable "environment" {
  description = "Which copy of Rocket Pizza: dev, staging or prod"
  type        = string
  default     = "dev"

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be dev, staging or prod."
  }
}

variable "node_count" {
  type    = number
  default = 2
}

variable "db_password" {
  type      = string
  sensitive = true
}
\`\`\`

| Setting | What it means |
|---------|---------------|
| \`description\` | A note for humans. Shows up in errors and docs |
| \`type\` | What kind of value: \`string\`, \`number\`, \`bool\`, \`list(string)\`, \`map(string)\` or \`object({...})\` |
| \`default\` | Used when nobody gives a value. No default means Terraform asks you |
| \`validation\` | A rule the value must pass, checked before anything is built |
| \`sensitive\` | Hide the value in plan output and logs (it's still saved in state!) |

Use a variable anywhere with \`var.name\`, and inside text with \`\${var.name}\`:

\`\`\`hcl
resource "azurerm_resource_group" "app" {
  name     = "rocketpizza-\${var.environment}-rg"
  location = var.location
}
\`\`\`

## Six Ways to Fill In a Variable

There are six ways to give a variable its value. When more than one is used, **the one lower in this list wins**.

[[diagram:tf-var-precedence]]

\`\`\`bash
# 1. default = "dev" inside the variable block
# 2. An environment variable
export TF_VAR_environment=staging
# 3. A terraform.tfvars file in the folder (loaded automatically)
# 4. Any file ending in .auto.tfvars (loaded automatically)
# 5. A file you name on the command line
terraform apply -var-file="prod.tfvars"
# 6. A single value on the command line
terraform apply -var="node_count=5"
\`\`\`

A \`prod.tfvars\` file is just a list of answers:

\`\`\`hcl
environment = "prod"
location    = "westeurope"
node_count  = 3
\`\`\`

**Never put passwords in a .tfvars file that goes into Git.** Pass secrets with \`TF_VAR_db_password\` from your pipeline's secret store, or read them from Key Vault.

## Outputs and Locals

**Outputs** are what Terraform hands back when it's done, like a receipt. Other people, scripts or pipelines use them.

\`\`\`hcl
output "resource_group_name" {
  value = azurerm_resource_group.app.name
}

output "acr_login_server" {
  description = "Where the pipeline pushes Docker images"
  value       = azurerm_container_registry.acr.login_server
}
\`\`\`

\`\`\`bash
terraform output                      # show all outputs
terraform output -raw acr_login_server  # just the value, handy in scripts
\`\`\`

**Locals** are values you work out once and reuse, so you don't repeat yourself:

\`\`\`hcl
locals {
  prefix = "rocketpizza-\${var.environment}"
  tags = {
    project     = "rocket-pizza"
    environment = var.environment
    owner       = "platform-team"
  }
}
\`\`\`

| | Variable | Local | Output |
|-|----------|-------|--------|
| Who sets it | The person running Terraform | The code itself | Terraform, after apply |
| Like | A blank on a form | A note in the margin | A receipt |
| Use it as | \`var.x\` | \`local.x\` | \`terraform output x\` |

## State: Terraform's Notebook

After \`apply\`, Terraform writes a file called \`terraform.tfstate\`. It's a notebook that says: "the resource \`azurerm_resource_group.app\` in my code is the real Azure group with this ID."

Every \`plan\` compares three things:

[[diagram:tf-state-triangle]]

1. **Your code:** what you want.
2. **The state:** what Terraform thinks it built last time.
3. **The real cloud:** what actually exists right now.

If they all match, the plan says "No changes". If someone changed the real cloud by hand, that's called **drift**, and the plan offers to put it back the way the code says.

Without state, Terraform wouldn't know which servers are "its" servers. It would try to create everything again.

## Why State on a Laptop Hurts a Team

By default the state file sits in your folder. That's fine for learning and dangerous for a team:

- **Two people, two notebooks.** Maya and Leo each have a copy. Leo applies from an old copy and undoes Maya's work.
- **Two people at once.** Both run \`apply\` at the same moment and the notebook gets corrupted.
- **Lost laptop, lost memory.** The cloud is still there, but Terraform no longer knows it owns it.
- **Secrets inside.** State stores values in plain text, including passwords. It must never go into Git.

Add this to your \`.gitignore\`:

\`\`\`text
.terraform/
terraform.tfstate
terraform.tfstate.backup
\`\`\`

## Remote State on Azure Blob, With a Lock

The fix is a **remote backend**: keep the notebook in one shared, locked place. On Azure that's a Blob Storage container. While someone is running \`apply\`, Azure puts a **lease** (a lock) on the file, so nobody else can write at the same time.

[[diagram:tf-remote-backend]]

First create the storage once (by hand or a tiny separate config):

\`\`\`bash
az group create --name tfstate-rg --location westeurope
az storage account create --name rocketpizzatfstate --resource-group tfstate-rg --sku Standard_LRS --encryption-services blob
az storage container create --name tfstate --account-name rocketpizzatfstate --auth-mode login
\`\`\`

Then tell Terraform to use it:

\`\`\`hcl
terraform {
  backend "azurerm" {
    resource_group_name  = "tfstate-rg"
    storage_account_name = "rocketpizzatfstate"
    container_name       = "tfstate"
    key                  = "rocketpizza/dev.tfstate"
    use_azuread_auth     = true
  }
}
\`\`\`

Run \`terraform init\` again. Terraform asks if it should copy your local state up to Azure. Say yes, and from now on the whole team shares one notebook.

| Setting | What it means |
|---------|---------------|
| \`storage_account_name\` | The storage account. Names are global, lowercase, no dashes |
| \`container_name\` | The folder inside it |
| \`key\` | The file name for this project and environment |
| \`use_azuread_auth\` | Log in with your Azure identity instead of a storage password |

## State Commands

Never edit the state file by hand. Use these instead:

| Command | What it does |
|---------|--------------|
| \`terraform state list\` | List everything Terraform manages |
| \`terraform state show azurerm_resource_group.app\` | Show all details of one resource |
| \`terraform state mv old new\` | Tell Terraform you renamed a resource in code, so it doesn't delete and recreate it |
| \`terraform state rm x\` | Stop managing it (the real resource stays) |
| \`terraform import x id\` | Adopt something that was created by hand |
| \`terraform plan -refresh-only\` | Just check for drift, without changing anything |

## When It Breaks: Two Problems in One Afternoon

**Problem 1: the lock.** Leo's laptop ran out of battery in the middle of an \`apply\`. Now Maya sees:

\`\`\`text
Error: Error acquiring the state lock
Lock Info:
  ID:        6f1c2a9e-...
  Operation: OperationTypeApply
  Who:       leo@leo-laptop
\`\`\`

The lock did its job: it stopped two applies at once. Maya first checks with Leo that nothing is still running. Only then does she run \`terraform force-unlock 6f1c2a9e-...\` with the ID from the message.

**Problem 2: drift.** During an incident, someone used the portal to add a rule opening SSH port 22 to the app's firewall (a network security group that Terraform manages), "just for a minute", and forgot about it. The next plan shows:

\`\`\`text
  # azurerm_network_security_group.app will be updated in-place
  ~ resource "azurerm_network_security_group" "app" {
      ~ security_rule = [
          - {
              - name                   = "allow-ssh-temp"
              - destination_port_range = "22"
              - access                 = "Allow"
            },
        ]
    }

Plan: 0 to add, 1 to change, 0 to destroy.
\`\`\`

Terraform wants to remove the rule because it isn't in the code. That's exactly what the team wants: an open SSH port is a security hole. Maya applies, and the drift is gone. If a hand change **should** stay, the fix is to add it to the code instead.

> Rule of thumb: if Terraform manages it, change it only through Terraform.

## Try It Yourself

1. Create \`variables.tf\` with \`location\` (default \`westeurope\`) and \`environment\` (default \`dev\`).
2. In \`main.tf\`, create a resource group named \`tf-\${var.environment}-rg\` with tags.
3. In \`outputs.tf\`, output the group's name and location.
4. Run \`az login\`, then \`terraform init\` and \`terraform apply\`, then \`terraform output\`.
5. Run \`terraform apply -var="environment=staging"\` and read the plan carefully. Why is it a replace?
6. Add a validation block so only dev, staging or prod are allowed. Try \`-var="environment=test"\`.
7. Clean up with \`terraform destroy\`.

## Key Takeaways

- **Variables** are the blanks, **locals** are reusable working-out, **outputs** are the receipt.
- When a value is set in several places, the command line wins over files, which win over defaults.
- **State** is Terraform's memory. Plan compares code, state and the real cloud.
- Teams keep state in a **remote backend with locking**, never in Git and never edited by hand.
- **Drift** is a hand change outside Terraform. Put it in code or let Terraform undo it.

Next: [Build Rocket Pizza on Azure](/learn/terraform-azure-build).`,
};
