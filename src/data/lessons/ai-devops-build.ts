import type { Article } from "@/data/curriculum";

// Module 09 · building with Azure OpenAI: LLM-powered pipelines, the app feature, guardrails.

export const AZURE_OPENAI_PIPELINE: Article = {
  id: "azure-openai-pipeline",
  slug: "azure-openai-pipeline",
  title: "Build It: Azure OpenAI in the Rocket Pizza Pipeline",
  description: "Add an AI code reviewer to the pipeline and an AI feature to the app, with the key in Key Vault and guardrails around every answer.",
  week: 12,
  readTime: 16,
  xp: 150,
  tags: ["ai", "azure-openai", "pipelines", "responsible-ai", "plain-english"],
  content: `# Build It: Azure OpenAI in the Rocket Pizza Pipeline

In the last lesson you saw where AI helps. Now we build two real things for Rocket Pizza:

1. **An AI reviewer in the pipeline** that comments on every pull request.
2. **An AI feature in the app** that sums up a pizza's reviews: "94% of customers loved it. Also try: garlic knots."

Both use **Azure OpenAI**: OpenAI's models, running inside Rocket Pizza's own Azure account. Think of it as hiring a translator who works inside your office, instead of posting your documents to a stranger. Your prompts and data stay in your Azure tenant and aren't used to train the public models.

## LLM-Powered Pipelines

An **LLM** (large language model) reads text and writes text. Code, logs and diffs are all text, so an LLM can help inside your CI/CD pipeline:

| Use case | What the AI does |
|----------|------------------|
| AI code review | Reads the change and points out likely bugs and security problems |
| Failure triage | Reads a 2,000-line build log and explains why it failed in two sentences |
| Release notes | Turns this week's commit messages into notes a customer can read |
| Test ideas | Suggests tests for code that has none |
| Commit messages | Drafts a clear message from the diff |
| Rollback advice | Compares error rates before and after a deploy and says "looks worse, consider rolling back" |

**One rule above all:** the AI **comments**. It doesn't approve, merge or deploy. A human reviews anything security-sensitive or going to production.

[[diagram:ai-llm-review-step]]

## Step 1: Create Azure OpenAI and a Model Deployment

You create an Azure OpenAI resource, then **deploy** a model inside it. A deployment is a named copy of a model that your code calls by name.

\`\`\`bash
# 1. The Azure OpenAI resource
az cognitiveservices account create \\
  --name rocketpizza-openai \\
  --resource-group rocketpizza-rg \\
  --kind OpenAI --sku S0 --location swedencentral

# 2. A model deployment called "pizza-chat"
az cognitiveservices account deployment create \\
  --name rocketpizza-openai \\
  --resource-group rocketpizza-rg \\
  --deployment-name pizza-chat \\
  --model-name gpt-4o-mini --model-version "2024-07-18" --model-format OpenAI \\
  --sku-name Standard --sku-capacity 10

# 3. Keep the key in Key Vault (only the pipeline uses a key; the app won't)
az keyvault secret set --vault-name rocketpizza-kv \\
  --name AoaiKey \\
  --value "$(az cognitiveservices account keys list -n rocketpizza-openai -g rocketpizza-rg --query key1 -o tsv)"
\`\`\`

| Part | What it means |
|------|---------------|
| \`--kind OpenAI --sku S0\` | An Azure OpenAI resource on the standard pay-per-use tier |
| \`--location\` | Not every model is in every region. Check the model list for your region first |
| \`--deployment-name pizza-chat\` | The name your code will use. Your code asks for "pizza-chat", not for the model's name |
| \`--model-name ... --model-version\` | Which model and which exact version. Pin it so behaviour doesn't change overnight |
| \`--sku-capacity 10\` | How many tokens per minute you allow (in thousands). A speed limit and a cost limit |
| \`az keyvault secret set\` | Put the key straight into Key Vault. It never appears on your screen or in a file |

You can also do all of this in the Azure portal or the Foundry portal (it used to be called Azure AI Studio). Model names and versions change often, so pick a current one from the list there.

## Step 2: The AI Reviewer Script

Leo writes a small Python script that sends the pull request's changes to the model and prints its review:

\`\`\`python
# scripts/ai_review.py
import os
import sys
from openai import AzureOpenAI

MAX_CHARS = 40_000   # big diffs cost more and can exceed the model's limit

diff = open(sys.argv[1], encoding="utf-8").read()[:MAX_CHARS]

client = AzureOpenAI(
    azure_endpoint=os.environ["AOAI_ENDPOINT"],
    api_key=os.environ["AOAI_KEY"],
    api_version="2024-10-21",
)

resp = client.chat.completions.create(
    model="pizza-chat",
    temperature=0,
    max_tokens=800,
    messages=[
        {"role": "system", "content": (
            "You review code changes for Rocket Pizza. List only real bugs, "
            "security problems and missing tests, each with the file name. "
            "If you are not sure, say so. Do not invent code that is not in the diff."
        )},
        {"role": "user", "content": diff},
    ],
)

print("### AI review (a helper, not an approval)")
print(resp.choices[0].message.content)
\`\`\`

| Line | What it means |
|------|---------------|
| \`MAX_CHARS = 40_000\` | Cut very large diffs. You pay for every token, and models have a size limit |
| \`AzureOpenAI(...)\` | Connect to your own Azure OpenAI resource |
| \`os.environ["AOAI_KEY"]\` | Read the key from the environment. It's never written in the code |
| \`api_version\` | Which version of the Azure OpenAI API to use. Check the docs for the current one |
| \`model="pizza-chat"\` | The **deployment name** from Step 1 |
| \`temperature=0\` | Make answers steady and repeatable, not creative |
| \`max_tokens=800\` | Cap the length of the answer, and therefore the cost |
| The \`system\` message | The reviewer's instructions. It's a prompt, so keep it in Git and review changes like code |
| \`print(...)\` | Write the review to the screen; the pipeline saves it to a file |

## Step 3: Add It to the Azure DevOps Pipeline

The key comes from a **variable group linked to Key Vault**, which you set up in the Azure DevOps module. Azure DevOps hides secret values in logs automatically.

\`\`\`yaml
- stage: AIReview
  condition: eq(variables['Build.Reason'], 'PullRequest')
  jobs:
  - job: review
    pool:
      vmImage: ubuntu-latest
    variables:
    - group: rocketpizza-ai        # linked to Key Vault: AoaiKey, AoaiEndpoint
    steps:
    - checkout: self
      fetchDepth: 0
    - script: |
        pip install openai
        git diff origin/main...HEAD > pr.diff
        python scripts/ai_review.py pr.diff > review.md
      displayName: AI code review
      env:
        AOAI_ENDPOINT: $(AoaiEndpoint)
        AOAI_KEY: $(AoaiKey)
    - publish: review.md
      artifact: ai-review
\`\`\`

| Line | What it means |
|------|---------------|
| \`condition: ... 'PullRequest'\` | Only run this stage for pull requests, not for every push |
| \`group: rocketpizza-ai\` | Pull the secrets in from Key Vault through the variable group |
| \`fetchDepth: 0\` | Download the full history so Git can compare the branch with main |
| \`git diff origin/main...HEAD\` | Everything this pull request changes |
| \`env: AOAI_KEY: $(AoaiKey)\` | Secret variables aren't visible to scripts unless you pass them in like this, on purpose |
| \`publish: review.md\` | Save the review so people can read it |

To post the review as a pull request comment, add one more small script that calls the Azure DevOps REST API for pull request threads, using the build's own \`System.AccessToken\`. (On GitHub, the same job is one line: \`gh pr comment --body-file review.md\`.)

For Azure Repos, you make this run on pull requests with a **build validation branch policy** on main. The \`pr:\` trigger in YAML is for GitHub and Bitbucket repos.

## Step 4: The AI Feature in the App

Now the customer-facing part. When someone opens a pizza on the menu, the menu API sends its latest reviews to Azure OpenAI and gets back a short summary.

This time **there's no key at all**. The pod uses a **managed identity**, so Azure itself vouches for it, like a staff badge instead of a password.

\`\`\`python
# menu-api/ai.py
import json
import os
from azure.identity import DefaultAzureCredential, get_bearer_token_provider
from openai import AzureOpenAI

token_provider = get_bearer_token_provider(
    DefaultAzureCredential(), "https://cognitiveservices.azure.com/.default"
)

client = AzureOpenAI(
    azure_endpoint=os.environ["AOAI_ENDPOINT"],
    azure_ad_token_provider=token_provider,
    api_version="2024-10-21",
)

def summarise(pizza: str, reviews: list[str]) -> dict:
    resp = client.chat.completions.create(
        model="pizza-chat",
        temperature=0.2,
        max_tokens=300,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": (
                "Reply in JSON with keys positive_pct (0 to 100), summary (one short "
                "sentence) and also_try (up to 3 items from the menu). Use only the reviews given."
            )},
            {"role": "user", "content": json.dumps({"pizza": pizza, "reviews": reviews[:50]})},
        ],
    )
    return json.loads(resp.choices[0].message.content)
\`\`\`

| Line | What it means |
|------|---------------|
| \`DefaultAzureCredential()\` | Find the pod's identity automatically. On your laptop it uses your \`az login\` instead |
| \`get_bearer_token_provider(...)\` | Swap that identity for a short-lived token for Azure OpenAI |
| \`azure_ad_token_provider=\` | Use tokens, not an API key. Nothing secret to leak |
| \`response_format=json_object\` | Ask for JSON, so the code can read the answer reliably |
| \`reviews[:50]\` | Only send the latest 50 reviews. Keeps cost and size predictable |
| \`json.loads(...)\` | Turn the answer into data. If it isn't valid JSON, this fails loudly instead of showing nonsense |

Give the pod's identity permission to use the model (one time, done in Terraform or with the CLI):

\`\`\`bash
az role assignment create \\
  --assignee <menu-api-identity-client-id> \\
  --role "Cognitive Services OpenAI User" \\
  --scope <rocketpizza-openai-resource-id>
\`\`\`

On AKS, you connect the pod to that identity with **workload identity**: a Kubernetes service account that Azure trusts.

[[diagram:ai-aoai-call-path]]

### The request, step by step

1. A customer opens the Margherita page.
2. The menu API loads its latest reviews from PostgreSQL.
3. The pod gets a short-lived token from Microsoft Entra ID, using its managed identity.
4. It sends the reviews to the "pizza-chat" deployment.
5. Azure OpenAI replies with JSON, and the page shows: "94% loved it. Also try: garlic knots."

### Keep it cheap and fast

- **Cache the answer.** Reviews don't change every second. Save the summary for an hour and serve it from cache. Most page views then cost nothing.
- **Set a budget alert** on the Azure OpenAI resource.
- **Watch it like any service:** response time, error rate, tokens used per hour.
- **Have a fallback.** If the AI is slow or down, show the plain star rating instead of an error.

## When It Goes Wrong: The Made-Up Topping

A week after launch, a customer emails: "Your page says the Margherita has truffle. It doesn't!" The AI summary said "Customers love the truffle oil". No review mentioned truffle. The model **made it up**. This is called a **hallucination**.

Maya fixes it in three ways:

1. **Tighter prompt:** "Use only words and facts from the reviews given."
2. **Check the output:** a small check that every menu item in \`also_try\` actually exists on the menu. If not, drop it.
3. **A test:** a fixed set of sample reviews runs through the prompt in the pipeline. If the summary mentions anything not in the reviews, the build fails.

The prompt, the checks and the test all live in Git, so the next change to the prompt is reviewed like code.

## Responsible AI and Guardrails

AI is powerful, so it needs rules. Here are Rocket Pizza's:

| Guardrail | What to do |
|-----------|------------|
| Human in the loop | AI suggests, people approve. Never auto-merge or auto-deploy to production on AI's word |
| Protect secrets and data | Never paste keys, passwords or customer data into public AI tools. Use your company's approved AI service |
| Check AI output | Models can make things up. Validate the format, check facts, run tests |
| Fairness | Test AI features with many kinds of input and users, not just the happy path |
| Cost control | Every call costs tokens. Cache, set limits, set budget alerts |
| Know where data goes | Azure OpenAI keeps it in your tenant. Many public chat tools may not |
| Keep an audit trail | Log what was asked, what the AI said and who approved the action |

[[diagram:ai-guardrails]]

> The golden rule: you are accountable for what AI does on your behalf.

Many companies follow a formal responsible-AI framework covering fairness, reliability, privacy, inclusiveness, transparency and accountability. Even on a small team, these ideas prevent expensive mistakes. In the EU, the **AI Act** also adds legal duties for some AI uses, so check with your company before putting AI in front of customers.

## The AI DevOps Toolbox

| Category | Common tools |
|----------|--------------|
| AI coding | GitHub Copilot, Cursor, Claude Code, Amazon Q Developer |
| AIOps and monitoring | Azure Monitor, Dynatrace, Datadog, New Relic, PagerDuty |
| LLM platforms | Azure OpenAI, OpenAI API, Anthropic Claude, Hugging Face |
| ChatOps | Slack or Microsoft Teams bots, PagerDuty, custom bots |
| MLOps (bonus) | Azure Machine Learning, MLflow, Kubeflow |
| AI security | GitHub Advanced Security, Snyk, secret scanning, prompt-injection filters |

For this course's stack, the core four are: **GitHub Copilot** for coding, **Azure OpenAI** for app features, **Azure Monitor** for AIOps and a **Teams or Slack bot** for ChatOps. Running AI in production is its own discipline too: read [LLMOps: DevOps for AI Systems](/learn/llmops) next.

## Best Practices

- **Start small and measure.** Try AI on one workflow, measure the effect, then expand.
- **Keep humans in control** of anything risky or in production.
- **Use your company's AI service** for company code and data, not a public chatbot.
- **Feed AIOps good data.** Good metrics and logs in, good answers out.
- **Cache and budget** every LLM call.
- **Never trust AI blindly.** Review code, configs and "root cause" claims.
- **Never put secrets or customer data in prompts.**
- **Keep an approval gate for production,** even for AI-triggered changes.
- **Version your prompts** in Git and test them like code.
- **Monitor AI features** for speed, cost and answer quality.

## Try It Yourself

1. Create an Azure OpenAI resource and a small model deployment, as in Step 1.
2. Store the key in Key Vault and run \`ai_review.py\` locally on a diff from one of your own repos: \`git diff HEAD~1 > my.diff\`.
3. Add the \`AIReview\` stage to your pipeline and open a test pull request. Check the key never appears in the logs: Azure DevOps should show it masked, as stars.
4. Add a \`/summary\` endpoint to a small FastAPI app using \`summarise()\`, and test it with \`curl\`.
5. **Challenge:** cache the summary for an hour, so the same pizza never calls the model twice in that time.

## Key Takeaways

- An **LLM in the pipeline** can review changes, explain failures and draft release notes. It comments; people decide.
- In Azure OpenAI your code calls a **deployment name**. Pin the model version.
- The pipeline reads its key from **Key Vault**. The app uses a **managed identity**: no key at all.
- Models can **make things up**. Ask for JSON, check the output, and test your prompts.
- **Guardrails:** human approval, no secrets in prompts, check output, control cost, keep an audit trail.

Next: put everything together in the [Rocket Pizza capstone](/learn/capstone-rocket-pizza).`,
};
