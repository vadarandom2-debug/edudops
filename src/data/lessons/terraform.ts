import type { Article } from "@/data/curriculum";

// Terraform module, part 1: plain-English basics, continuing the Rocket Pizza story.

export const TF_PLAIN: Article = {
  id: "terraform-plain-english",
  slug: "terraform-plain-english",
  title: "Terraform: Infrastructure as Code",
  description: "Stop clicking around the cloud. Write your servers down as code, check the plan, and let Terraform build it the same way every time.",
  week: 8,
  readTime: 14,
  xp: 125,
  tags: ["terraform", "iac", "plain-english"],
  content: `# Terraform: Infrastructure as Code

Rocket Pizza is growing. Last month Maya built the cloud setup by hand: she clicked through the Azure portal for two hours, creating a network, a database and a few servers. It worked.

Then the boss asked for a **second copy** for testing. Maya couldn't remember every setting she had clicked. The copy came out slightly different, and a bug that only happened in production couldn't be reproduced in testing.

That's the problem **Infrastructure as Code** (IaC) solves, and **Terraform** is the most popular tool for it.

## Clicking vs Writing It Down

Think of a pizza recipe. If the chef just "does it from memory", every pizza is a little different. If the recipe is written down, any cook in any kitchen makes the same pizza.

Infrastructure as Code means **writing your servers, networks and databases down in text files**. A tool reads the files and builds exactly what they describe.

[[diagram:tf-click-vs-code]]

| Clicking in the portal | Infrastructure as Code |
|------------------------|------------------------|
| Slow, two hours of clicks | One command, a few minutes |
| Easy to forget a setting | Every setting is written down |
| Hard to copy for test or another region | Run the same files again |
| Nobody knows who changed what | Every change is a Git commit, reviewed in a pull request |
| Deleting it all is scary | One command tears it all down |

## What Terraform Is

Terraform is a free tool from HashiCorp. You write **what you want** in files ending in \`.tf\`, and Terraform works out **how** to get there.

This is called **declarative**: you describe the end result, like ordering "one large margherita" in a restaurant. You don't explain how to knead the dough. Terraform is the kitchen.

Terraform talks to clouds through **providers**: small plug-ins that know one platform's API. There are providers for Azure (\`azurerm\`), AWS, Google Cloud, GitHub, Cloudflare and thousands more. One language, many clouds.

[[diagram:tf-how-it-works]]

| Feature | What it means for you |
|---------|-----------------------|
| Declarative | You write the goal, Terraform figures out the steps |
| Plan before apply | You see every change before anything happens |
| Idempotent | Running it twice doesn't create things twice |
| State | Terraform keeps a notebook of what it built, so it knows what to change next time |
| Multi-cloud | The same workflow for Azure, AWS, GCP and more |

> OpenTofu is an open-source fork of Terraform. The commands and files are almost the same, so everything here works there too.

## Install It and Say Hello

Install Terraform on your computer:

\`\`\`bash
# macOS
brew tap hashicorp/tap
brew install hashicorp/tap/terraform

# Windows
winget install Hashicorp.Terraform

# Ubuntu / Debian
wget -O - https://apt.releases.hashicorp.com/gpg | sudo gpg --dearmor -o /usr/share/keyrings/hashicorp-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/hashicorp-archive-keyring.gpg] https://apt.releases.hashicorp.com $(lsb_release -cs) main" | sudo tee /etc/apt/sources.list.d/hashicorp.list
sudo apt update && sudo apt install terraform

# Check it works
terraform -version
\`\`\`

Your first config doesn't even need a cloud account. It just creates a file on your laptop. Make a folder called \`tf-demo\` and put this in \`main.tf\`:

\`\`\`hcl
resource "local_file" "hello" {
  filename = "./hello.txt"
  content  = "Hello from Rocket Pizza!"
}
\`\`\`

Read it out loud: "I want a **resource** of type \`local_file\`, which I'll call \`hello\`. Its file name is hello.txt and it contains this text."

## The Building Blocks of HCL

Terraform files are written in **HCL** (HashiCorp Configuration Language). It's made of **blocks**: a keyword, some labels, and settings inside curly braces. Here is a small but real Azure example:

\`\`\`hcl
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
  }
}

provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}

variable "subscription_id" {
  type = string
}

variable "location" {
  type    = string
  default = "westeurope"
}

locals {
  tags = { project = "rocket-pizza", owner = "maya" }
}

resource "azurerm_resource_group" "app" {
  name     = "rocketpizza-dev-rg"
  location = var.location
  tags     = local.tags
}

data "azurerm_client_config" "me" {}

output "resource_group_name" {
  value = azurerm_resource_group.app.name
}
\`\`\`

| Block | What it means |
|-------|---------------|
| \`terraform\` | Settings for Terraform itself: which version and which providers to download |
| \`provider\` | Log in to a cloud. \`features {}\` is required by the Azure provider, even when empty |
| \`variable\` | A blank to fill in, like a form field. Use it as \`var.location\` |
| \`locals\` | A value you calculate once and reuse, like \`local.tags\` |
| \`resource\` | Something to **create and manage**: a resource group, a VM, a database |
| \`data\` | Something to **look up** that already exists. Terraform reads it but never changes it |
| \`output\` | A value to print at the end, like the name or IP address of what was built |

A resource address is always **type.name**, for example \`azurerm_resource_group.app\`. That's how other blocks point to it.

The version \`~> 4.0\` means "any 4.x version, but not 5.0". This stops a big provider update from surprising you overnight.

## The Four Commands: init, plan, apply, destroy

Everything in Terraform comes down to four commands.

[[diagram:tf-workflow]]

\`\`\`bash
terraform init      # download providers, set up the folder (run once, and after adding providers)
terraform plan      # show what WOULD change. Changes nothing
terraform apply     # show the plan again, ask "yes?", then build it
terraform destroy   # delete everything this config created
\`\`\`

Two more you'll use every day:

\`\`\`bash
terraform fmt       # tidy the spacing in your .tf files
terraform validate  # check for typos and missing settings before planning
\`\`\`

Here's what \`terraform plan\` prints for the hello file:

\`\`\`text
Terraform will perform the following actions:

  # local_file.hello will be created
  + resource "local_file" "hello" {
      + content  = "Hello from Rocket Pizza!"
      + filename = "./hello.txt"
      + id       = (known after apply)
    }

Plan: 1 to add, 0 to change, 0 to destroy.
\`\`\`

The symbol in front of each line tells you what will happen. **Learn these by heart:**

| Symbol | Meaning | How worried to be |
|--------|---------|-------------------|
| \`+\` | Create something new | Fine |
| \`~\` | Update it in place | Usually fine, read what changes |
| \`-\` | Destroy it | Stop and check |
| \`-/+\` | Destroy it, then create a new one (replace) | Stop and check twice. Data can be lost |
| \`(known after apply)\` | The cloud decides this value, like an ID or IP | Normal |

The last line, **Plan: 1 to add, 0 to change, 0 to destroy**, is the most important line on the screen. Always read it.

## Resources That Depend on Each Other

Real setups have order. A network must exist before a subnet goes inside it. You don't need to tell Terraform the order: when one resource **refers** to another, Terraform sees the link and builds them in the right order.

\`\`\`hcl
resource "azurerm_virtual_network" "main" {
  name                = "rocketpizza-vnet"
  address_space       = ["10.10.0.0/16"]
  location            = azurerm_resource_group.app.location
  resource_group_name = azurerm_resource_group.app.name
}

resource "azurerm_subnet" "aks" {
  name                 = "aks-subnet"
  resource_group_name  = azurerm_resource_group.app.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.10.1.0/24"]
}
\`\`\`

The subnet mentions \`azurerm_virtual_network.main.name\`, so Terraform knows: network first, then subnet. Things that don't depend on each other are built **at the same time**, which is why Terraform is fast.

[[diagram:tf-deps]]

Very rarely there's a hidden link Terraform can't see from the code. Then you add \`depends_on = [azurerm_resource_group.app]\` to spell it out. If you use it a lot, something is probably wrong.

## When It Breaks: The Rename That Almost Deleted a Database

Leo wanted tidier names, so he changed the database name in the code from \`rocketpizza-db\` to \`rocket-pizza-db\` and ran \`terraform plan\`:

\`\`\`text
  # azurerm_postgresql_flexible_server.db must be replaced
-/+ resource "azurerm_postgresql_flexible_server" "db" {
      ~ name = "rocketpizza-db" -> "rocket-pizza-db" # forces replacement
    }

Plan: 1 to add, 0 to change, 1 to destroy.
\`\`\`

Maya spotted **1 to destroy** and **forces replacement** in the review. Azure can't rename a database, so Terraform would delete the old one, with every customer order inside it, and create an empty new one.

They put the old name back. Lesson learned: **never apply without reading the plan**, and add \`prevent_destroy\` to precious resources:

\`\`\`hcl
lifecycle {
  prevent_destroy = true
}
\`\`\`

## Try It Yourself

1. Install Terraform and run \`terraform -version\`.
2. Create \`tf-demo/main.tf\` with the \`local_file\` example above.
3. Run \`terraform init\`. Watch it download the \`local\` provider.
4. Run \`terraform plan\`. Find the \`+\` and the "1 to add" line.
5. Run \`terraform apply\`, type \`yes\`, then open \`hello.txt\`.
6. Change the text in \`main.tf\` and run \`plan\` again. What symbol do you see now?
7. Run \`terraform state list\`, then clean up with \`terraform destroy\`.

## Key Takeaways

- Infrastructure as Code means **writing your cloud down as files**: repeatable, reviewable and easy to delete.
- Terraform is **declarative**: you describe the goal, providers talk to the cloud.
- The rhythm is **init, plan, apply**, and **destroy** when you're done.
- Read every plan: \`+\` create, \`~\` update, \`-\` destroy, \`-/+\` replace.
- References between resources set the build order for you.

Next: [Variables, Outputs & State](/learn/terraform-variables-state).`,
};
