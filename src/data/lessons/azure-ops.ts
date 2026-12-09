import type { Article } from "@/data/curriculum";

// Azure module, part 2: access control, monitoring with KQL, and keeping the bill under control.

export const AZURE_OPS: Article = {
  id: "azure-secure-monitor-cost",
  slug: "azure-secure-monitor-cost",
  title: "Secure, Watch & Save: RBAC, Monitor & Cost",
  description: "Who may do what in Azure, apps that log in without passwords, asking your logs questions with KQL, and how to never get a surprise cloud bill.",
  week: 8,
  readTime: 16,
  xp: 125,
  tags: ["azure", "rbac", "monitoring", "kql", "finops", "plain-english"],
  content: `# Secure, Watch & Save: RBAC, Monitor & Cost

Rocket Pizza's app is running on Azure. Now Maya has three new worries:

1. **Who can touch what?** Not everyone should be able to delete production.
2. **Is it healthy?** She wants to know about problems before customers phone.
3. **What does it cost?** The cloud meter never stops.

This lesson answers all three.

## RBAC: Who Can Do What, Where

Azure controls access with **RBAC** (role-based access control). Every permission is one simple sentence:

> **WHO** gets **WHAT ROLE** at **WHICH SCOPE**.

[[diagram:azure-rbac]]

- **Who**: a person, a group, or an app's identity.
- **What role**: a list of allowed actions, like "read only" or "can pull images".
- **Which scope**: where it applies: a whole subscription, one resource group, or one single resource. It flows down to everything inside.

The built-in roles you'll meet first:

| Role | What it allows |
|------|----------------|
| **Owner** | Everything, including giving access to others |
| **Contributor** | Create and change everything, but can't give access |
| **Reader** | Look, don't touch |
| **AcrPull** | Download images from a container registry |
| **Key Vault Secrets User** | Read secrets from a Key Vault |

\`\`\`bash
# Leo can manage everything in the dev resource group, and nothing else
az role assignment create \\
  --assignee leo@rocketpizza.example \\
  --role Contributor \\
  --resource-group rocketpizza-dev-rg

# Leo can only look at production
az role assignment create \\
  --assignee leo@rocketpizza.example \\
  --role Reader \\
  --resource-group rocketpizza-prod-rg

az role assignment list --resource-group rocketpizza-dev-rg -o table
\`\`\`

The golden rule is **least privilege**: give the **smallest role** at the **smallest scope** that gets the job done. Owner on a whole subscription "to be safe" is the opposite of safe. Give access to **groups** (like "pizza-devs") rather than to individuals, so joining and leaving the team is one change.

## Managed Identity: No Passwords at All

The app needs to pull images and read secrets. The old way was a password in a config file. Passwords leak, expire and get copied around.

A **managed identity** is a staff badge that Azure gives to a resource. The resource shows its badge, Azure checks it, and hands over a short-lived token. There is no password for anyone to steal.

[[diagram:azure-managed-identity]]

\`\`\`bash
# Give a VM its own identity
az vm identity assign -g rocketpizza-dev-rg -n reports-vm

# Let that identity read secrets from the vault, and nothing else
az role assignment create \\
  --assignee $(az vm show -g rocketpizza-dev-rg -n reports-vm --query identity.principalId -o tsv) \\
  --role "Key Vault Secrets User" \\
  --scope $(az keyvault show -n rocketpizza-dev-kv --query id -o tsv)
\`\`\`

AKS works the same way: its nodes have an identity with \`AcrPull\` on the registry, which is exactly what \`--attach-acr\` set up in the last lesson.

## Azure Monitor: Metrics and Logs

**Azure Monitor** collects two kinds of information from everything you run:

| | Metrics | Logs |
|-|---------|------|
| What | Numbers over time | Text events with details |
| Like | A car's speedometer | A ship's diary |
| Example | CPU at 73% | "ERROR payment failed for order 1042" |
| Best for | Graphs and quick alerts | Finding out **why** something happened |

\`\`\`bash
# Look at a metric
az monitor metrics list --resource <vm-id> --metric "Percentage CPU" -o table

# Alert when average CPU stays above 80% for 5 minutes
az monitor metrics alert create \\
  --name high-cpu \\
  --resource-group rocketpizza-dev-rg \\
  --scopes <vm-id> \\
  --condition "avg Percentage CPU > 80" \\
  --window-size 5m --evaluation-frequency 1m

# A Log Analytics workspace: one place where all logs land
az monitor log-analytics workspace create -g rocketpizza-dev-rg --workspace-name rocketpizza-logs

# Send AKS container logs and metrics there (Container insights)
az aks enable-addons -g rocketpizza-dev-rg -n rocketpizza-dev-aks --addons monitoring \\
  --workspace-resource-id $(az monitor log-analytics workspace show -g rocketpizza-dev-rg -n rocketpizza-logs --query id -o tsv)
\`\`\`

## KQL: Asking Your Logs Questions

Logs are searched with **KQL** (Kusto Query Language). It reads from top to bottom like a recipe: start with a table of data, then each line takes the result of the line above and does one thing to it, joined by the pipe symbol, just like Linux pipes.

[[diagram:azure-kql-pipe]]

\`\`\`kusto
// All errors from the app in the last hour, newest first
ContainerLogV2
| where TimeGenerated > ago(1h)
| where LogMessage contains "ERROR"
| project TimeGenerated, PodName, LogMessage
| order by TimeGenerated desc
\`\`\`

| Step | What it does |
|------|--------------|
| \`ContainerLogV2\` | Start with the table of container logs from AKS |
| \`where TimeGenerated > ago(1h)\` | Keep only the last hour |
| \`where LogMessage contains "ERROR"\` | Keep only lines with ERROR in them |
| \`project ...\` | Show only these three columns |
| \`order by TimeGenerated desc\` | Newest first |

Two more questions Maya asks often:

\`\`\`kusto
// How many pods failed, per namespace?
KubePodInventory
| where PodStatus == "Failed"
| summarize count() by Namespace

// Errors per 5 minutes: did the deploy make it worse?
ContainerLogV2
| where TimeGenerated > ago(6h) and LogMessage contains "ERROR"
| summarize errors = count() by bin(TimeGenerated, 5m)
| render timechart
\`\`\`

\`summarize\` is the "group and count" step, \`bin\` puts times into 5-minute buckets, and \`render timechart\` draws it as a graph. You can pin that graph to a dashboard or turn the query into a **log alert**.

## Cost Management: No Surprise Bills

Cost control is what separates beginners from professionals. A forgotten cluster can cost more per month than the team's coffee budget.

[[diagram:azure-budget]]

In the portal: **Cost Management + Billing, then Budgets, then Add**. Set a monthly amount (Rocket Pizza dev: €150) and email alerts at **80%** and **100%**. Use **Cost analysis**, grouped by tag, to see who and what is spending.

\`\`\`bash
az consumption usage list -o table                                         # what has been used
az vm deallocate -g rocketpizza-dev-rg -n reports-vm                        # stop compute billing
az vm auto-shutdown -g rocketpizza-dev-rg -n reports-vm --time 1900         # switch off every evening (UTC)
az aks stop -g rocketpizza-dev-rg -n rocketpizza-dev-aks                    # stop paying for nodes
az group delete -n rocketpizza-dev-rg --yes                                 # the nuclear option
\`\`\`

The golden rules:

- **Budgets and alerts first.** Know before the bill arrives, not after.
- **Deallocate, don't just stop** VMs.
- **Stop AKS** in dev and test when nobody is working.
- **Right-size.** B-series for learning, not big D-series.
- **Tag everything** so every euro has an owner.
- **Delete leftovers**: old disks, public IPs and snapshots charge quietly.
- **Delete the resource group** when a learning project is done.

## When It Breaks: The €640 Surprise

On the 12th of the month, Maya gets an email: **"Budget rocketpizza-dev has reached 80%."** Normally dev costs €150 for a whole month.

She opens **Cost analysis**, groups by the \`owner\` tag, and finds two culprits:

1. **A "stopped" VM.** Leo had shut down his load-test VM from inside Linux with \`sudo shutdown\`. From Azure's side it was still allocated, and still billing, for three weeks.
2. **A big cluster left running.** A test AKS cluster with four \`Standard_D4s_v3\` nodes had run all through a long weekend.

The month was heading for €640. Maya deallocates the VM, deletes the test cluster's resource group, and adds three habits: auto-shutdown on every dev VM, \`az aks stop\` in the evening, and a required \`owner\` tag on every resource group. Next month: €140.

The budget alert didn't prevent the cost, but it caught it after 12 days instead of 30.

## Best Practices

- **One resource group per app and environment.** Easy access, easy clean-up.
- **Tag consistently**: environment, owner, project, cost-centre.
- **Managed identities** instead of passwords between Azure services.
- **Secrets in Key Vault**, never in code, config files or plain environment variables.
- **Least-privilege RBAC** at the smallest scope, given to groups.
- **Budgets and alerts** on every subscription.
- **Deallocate idle compute**, stop AKS when it isn't needed.
- **Avoid public IPs** unless they're really needed. Use private endpoints.
- **Script it or Terraform it** instead of clicking, for anything you'll do twice.
- **Delete what you don't use.**

## Azure in the DevOps Pipeline

Here's how everything from the Terraform and Azure lessons fits together:

[[diagram:azure-full-flow]]

| Stage | What happens | Azure service |
|-------|--------------|---------------|
| Provision | The infrastructure is built from code | Terraform with the azurerm provider |
| Build | Code becomes a Docker image | Azure Pipelines |
| Store | The image is pushed to a private shelf | Azure Container Registry |
| Deploy | Containers run in production | Azure Kubernetes Service |
| Secrets | Passwords are kept in a safe | Key Vault |
| Secure | Services log in with badges, not passwords | RBAC and managed identity |
| Monitor | Metrics, logs and alerts | Azure Monitor and Log Analytics |
| Optimise | Track and reduce spend | Cost Management |

## Try It Yourself

1. Give a friend (or a second account) **Reader** on a test resource group and confirm they can look but not change.
2. Create a VM, give it a managed identity, and give that identity **Key Vault Secrets User** on a vault.
3. Create a Log Analytics workspace, connect an AKS cluster, and run the "errors in the last hour" KQL query.
4. Create a **budget** of €50 a month with alerts at 80% and 100%.
5. Delete everything with \`az group delete\`.

## Key Takeaways

- RBAC is one sentence: **who** gets **what role** at **which scope**. Keep it to the least privilege.
- **Managed identities** let Azure services talk to each other with no passwords.
- **Metrics** are numbers for graphs and alerts, **logs** tell you why. Ask logs questions with **KQL**.
- **Budgets, tags, deallocation and clean-up** keep the bill boring.
- Terraform builds it, ACR stores it, AKS runs it, Key Vault guards it, Monitor watches it, Cost Management pays for it.`,
};
