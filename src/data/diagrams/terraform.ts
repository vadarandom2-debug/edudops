import { arrow, box, icon, path, pill, step, svg, text, zone, type Diagram } from "./kit";

// Diagrams for the Terraform & IaC module (lessons in src/data/lessons/terraform*.ts).

const envRow = (y: number) => [
  { label: "Dev", y },
  { label: "Test", y: y + 58 },
  { label: "Prod", y: y + 116 },
];

export const D_TERRAFORM: Record<string, Diagram> = {
  "tf-click-vs-code": {
    title: "Clicking vs writing it down",
    caption: "Clicking by hand gives you three slightly different copies. Code gives you the same result every time you run it.",
    svg: svg(800, 260, "Hand-clicked environments drift apart; code-built environments are identical",
      zone(20, 20, 370, 225, "CLICKING · every copy is a bit different", "danger"),
      icon(80, 120, "🖱️", 34),
      text(80, 170, "2 hours\nof clicks", { anchor: "middle", cls: "sub" }),
      ...envRow(58).map((e, i) => arrow(112, 128, 178, e.y + 23, { tone: "danger" }) +
        box(180, e.y, 190, 46, { tone: i === 1 ? "danger" : "amber", label: e.label, sub: ["B2s · port 80", "B1s · port 8080 ?", "B2s · no tags ?"][i] })),
      zone(410, 20, 370, 225, "CODE · every copy is the same", "ok"),
      box(428, 104, 112, 56, { tone: "violet", label: "main.tf", sub: "written once", mono: true }),
      ...envRow(58).map((e) => arrow(542, 132, 588, e.y + 23, { tone: "ok", flow: true }) +
        box(590, e.y, 172, 46, { tone: "ok", label: e.label, sub: "B2s · port 80 · tagged" })),
    ),
  },

  "tf-how-it-works": {
    title: "How Terraform works",
    caption: "You describe what you want. Terraform compares it with its state file and uses providers to call each platform's API.",
    svg: svg(800, 270, "Your .tf files go to Terraform, which keeps a state file and calls providers that talk to Azure, AWS and GitHub",
      box(20, 98, 130, 60, { label: "Your .tf files", sub: "what you want" }),
      arrow(150, 128, 188, 128, { flow: true }),
      box(190, 80, 170, 96, { tone: "violet", label: "Terraform", sub: "compares, plans,\nworks out the order" }),
      arrow(275, 176, 275, 204, { both: true, tone: "amber" }),
      box(200, 206, 150, 50, { tone: "amber", label: "state file", sub: "what it built", dashed: true }),
      text(600, 24, "API calls", { anchor: "middle", cls: "tiny", bold: true }),
      ...[["azurerm", "Azure", "resource groups, AKS…"], ["aws", "AWS", "EC2, S3…"], ["github", "GitHub", "repos, teams…"]].map(([p, c, s], i) => {
        const y = 40 + i * 70;
        return arrow(360, 128, 428, y + 22, { tone: "cyan", flow: true }) +
          box(430, y, 120, 44, { tone: "cyan", label: p, mono: true }) +
          arrow(550, y + 22, 598, y + 22, { tone: "cyan", flow: true }) +
          box(600, y - 4, 180, 52, { label: c, sub: s });
      }),
      text(490, 248, "providers = plug-ins, one per platform", { anchor: "middle", cls: "sub" }),
    ),
  },

  "tf-workflow": {
    title: "The four commands",
    caption: "Write, init once, then plan and apply every time you change something. Destroy when you're finished.",
    svg: svg(800, 210, "Terraform workflow: write, init, plan, apply, destroy",
      ...([
        ["write", ".tf files", "ink"],
        ["init", "download\nproviders", "cyan"],
        ["plan", "preview,\nchanges nothing", "amber"],
        ["apply", "build it\n(asks: yes?)", "ok"],
        ["destroy", "delete it all", "danger"],
      ] as const).map(([l, s, t], i) => {
        const x = 20 + i * 158;
        return box(x, 34, 128, 86, { tone: t, label: l, sub: s, mono: true }) + (i < 4 ? arrow(x + 128, 77, x + 156, 77, { flow: i < 3 }) : "");
      }),
      path("M558 122C558 190 84 190 84 122", { tone: "amber", label: "change the code, plan again", lx: 321, ly: 173 }),
    ),
  },

  "tf-deps": {
    title: "Terraform works out the order",
    caption: "Arrows mean 'must exist first'. Things that don't depend on each other are built at the same time.",
    svg: svg(800, 260, "Dependency graph: resource group, then network, registry and vault in parallel, then subnet, AKS and the role assignment",
      box(20, 100, 120, 52, { tone: "violet", label: "Resource group" }),
      box(210, 28, 130, 50, { tone: "cyan", label: "VNet" }),
      box(210, 100, 130, 50, { tone: "amber", label: "ACR" }),
      box(210, 172, 130, 50, { tone: "ok", label: "Key Vault" }),
      box(400, 28, 120, 50, { tone: "cyan", label: "Subnet" }),
      box(580, 28, 180, 50, { tone: "violet", label: "AKS cluster" }),
      box(580, 130, 180, 56, { tone: "pink", label: "AcrPull role", sub: "needs AKS + ACR" }),
      arrow(140, 126, 208, 53), arrow(140, 126, 208, 125), arrow(140, 126, 208, 197),
      arrow(340, 53, 398, 53), arrow(520, 53, 578, 53),
      arrow(670, 78, 670, 128), arrow(340, 125, 578, 158),
      pill(275, 244, "these three: built together", "ink"),
    ),
  },

  "tf-var-precedence": {
    title: "Who wins when a variable is set twice?",
    caption: "Terraform reads them in this order. If the same variable is set in several places, the one further right wins.",
    svg: svg(800, 260, "Variable value sources from lowest to highest priority: default, TF_VAR environment variable, terraform.tfvars, auto.tfvars, -var-file, -var",
      ...([
        ["default", "in the block", "ink"],
        ["TF_VAR_x", "environment\nvariable", "ink"],
        ["terraform\n.tfvars", "auto-loaded", "cyan"],
        ["*.auto\n.tfvars", "auto-loaded", "cyan"],
        ["-var-file", "named file", "violet"],
        ["-var", "on the\ncommand line", "amber"],
      ] as const).map(([l, s, t], i) => {
        const h = 60 + i * 22;
        return box(20 + i * 128, 205 - h, 118, h, { tone: t, label: l, sub: s, mono: true });
      }),
      arrow(24, 230, 776, 230, { tone: "amber", label: "lower priority → higher priority (wins)", lx: 400, ly: 230 }),
    ),
  },

  "tf-state-triangle": {
    title: "What plan compares",
    caption: "Every plan checks your code, the state and the real cloud. A change made by hand in the portal shows up as drift.",
    svg: svg(800, 290, "Terraform plan compares your code, the state file and the real Azure resources",
      box(50, 30, 220, 70, { tone: "violet", label: "Your code", sub: ".tf files · what you want" }),
      box(530, 30, 220, 70, { tone: "amber", label: "State", sub: "terraform.tfstate · what it built" }),
      box(290, 190, 220, 70, { tone: "cyan", label: "Real Azure", sub: "what exists right now" }),
      arrow(272, 65, 528, 65, { both: true, label: "plan compares", lx: 400, ly: 65 }),
      arrow(200, 102, 330, 188, { both: true }),
      arrow(600, 102, 470, 188, { both: true }),
      pill(400, 135, "all three match = No changes", "ok"),
      pill(660, 225, "portal click = drift", "danger"),
      arrow(578, 225, 512, 225, { tone: "danger" }),
    ),
  },

  "tf-remote-backend": {
    title: "One shared, locked notebook",
    caption: "The state lives in Azure Blob Storage. While one apply runs it holds a lock, so a second apply has to wait.",
    svg: svg(800, 255, "Maya, Leo and the pipeline share one state file in Azure Blob Storage; a lock stops two applies at once",
      box(20, 30, 170, 52, { tone: "ok", label: "Maya", sub: "terraform apply" }),
      box(20, 105, 170, 52, { tone: "danger", label: "Leo", sub: "terraform apply" }),
      box(20, 180, 170, 52, { label: "Pipeline", sub: "terraform plan" }),
      zone(420, 25, 360, 215, "AZURE STORAGE · container tfstate", "cyan"),
      box(450, 70, 190, 62, { tone: "amber", label: "dev.tfstate", sub: "one shared notebook", mono: true }),
      box(450, 160, 190, 52, { tone: "amber", label: "prod.tfstate", mono: true, dashed: true }),
      icon(705, 98, "🔒", 30),
      text(705, 140, "lease = lock", { anchor: "middle", cls: "sub" }),
      text(705, 158, "held by Maya", { anchor: "middle", cls: "tiny", tone: "ok", bold: true }),
      arrow(190, 56, 448, 92, { tone: "ok", flow: true, label: "holds the lock", lx: 320, ly: 66 }),
      arrow(190, 131, 448, 112, { tone: "danger", label: "waits its turn", lx: 320, ly: 128 }),
      arrow(190, 206, 448, 124, { label: "reads", lx: 320, ly: 176 }),
    ),
  },

  "tf-rocket-azure": {
    title: "Rocket Pizza on Azure",
    caption: "One resource group per environment. AKS runs in its own subnet and uses its identity to pull images and read secrets.",
    svg: svg(800, 330, "Resource group containing a VNet with an AKS subnet, plus a container registry and a Key Vault",
      zone(20, 20, 760, 295, "RESOURCE GROUP · rocketpizza-dev-rg", "violet"),
      zone(40, 55, 410, 245, "VNet · 10.10.0.0/16", "cyan"),
      zone(60, 92, 370, 192, "aks-subnet · 10.10.1.0/24", "cyan"),
      box(80, 128, 330, 136, { tone: "violet", label: "AKS cluster", sub: "2 × Standard_B2s nodes\nidentity: SystemAssigned\nservices: 10.20.0.0/16" }),
      box(530, 70, 225, 64, { tone: "amber", label: "Container Registry", sub: "rocketpizzadevacr · images" }),
      box(530, 170, 225, 64, { tone: "ok", label: "Key Vault", sub: "db-password, API keys" }),
      arrow(528, 102, 412, 168, { tone: "amber", flow: true, label: "AcrPull", lx: 478, ly: 124 }),
      arrow(528, 202, 412, 222, { tone: "ok", flow: true, label: "secrets", lx: 478, ly: 200 }),
      text(642, 280, "all built by one terraform apply", { anchor: "middle", cls: "sub" }),
    ),
  },

  "tf-module": {
    title: "A module is a reusable block",
    caption: "Fill in the inputs, get the outputs back. The same module builds the registry for dev, staging and prod.",
    svg: svg(800, 245, "A Terraform module takes input variables and returns outputs",
      text(110, 30, "INPUTS (variables)", { anchor: "middle", cls: "tiny", bold: true }),
      ...["name", "resource_group_name", "location", "sku"].map((s, i) => pill(110, 62 + i * 40, s, "cyan") + arrow(114 + Math.max(36, s.length * 7.2 + 20) / 2, 62 + i * 40, 298, 122, { tone: "cyan" })),
      box(300, 62, 200, 120, { tone: "violet", label: "module \"acr\"", sub: "modules/acr/\nmain.tf · variables.tf\noutputs.tf", mono: true }),
      text(690, 30, "OUTPUTS", { anchor: "middle", cls: "tiny", bold: true }),
      pill(690, 92, "id", "ok"), pill(690, 152, "login_server", "ok"),
      arrow(500, 122, 670, 92, { tone: "ok" }), arrow(500, 122, 635, 152, { tone: "ok" }),
      text(400, 230, "use it as module.acr.login_server", { anchor: "middle", cls: "sub" }),
    ),
  },

  "tf-workspaces": {
    title: "One codebase, three environments",
    caption: "Each workspace has its own state file and its own answers file, so dev, staging and prod never touch each other.",
    svg: svg(800, 255, "The same Terraform code applied to dev, staging and prod workspaces, each with its own state",
      box(290, 18, 220, 50, { tone: "violet", label: "the same .tf code", mono: true }),
      ...([["dev", "1 node · Basic ACR", "ok"], ["staging", "2 nodes · Basic ACR", "amber"], ["prod", "3 nodes · Standard ACR", "pink"]] as const).map(([env, s, t], i) => {
        const cx = 140 + i * 260;
        return arrow(400, 68, cx, 106, { tone: t, flow: true }) +
          box(cx - 115, 108, 230, 66, { tone: t, label: `workspace: ${env}`, sub: `${env}.tfvars\n${s}`, mono: true }) +
          arrow(cx, 174, cx, 190, { tone: t }) +
          box(cx - 115, 192, 230, 50, { label: `rocketpizza-${env}-rg`, sub: "own state file", mono: true });
      }),
    ),
  },

  "tf-pipeline": {
    title: "Terraform through a pipeline",
    caption: "Nobody applies from a laptop. The plan is checked and read on the pull request, and applied only after merge and approval.",
    svg: svg(800, 215, "Pull request, automated checks, human review, merge, approval, apply",
      ...([
        ["Pull request", "Leo edits a .tf", "ink"],
        ["Check", "fmt · validate\nplan", "cyan"],
        ["Review", "Maya reads\nthe plan", "amber"],
        ["Merge", "into main", "violet"],
        ["Approve", "a human\nsays yes", "pink"],
        ["Apply", "the saved\nplan only", "ok"],
      ] as const).map(([l, s, t], i) => {
        const x = 20 + i * 131;
        return step(x + 57, 26, i + 1, t === "ink" ? "amber" : t) + box(x, 48, 115, 92, { tone: t, label: l, sub: s }) + (i < 5 ? arrow(x + 115, 94, x + 129, 94, { flow: true }) : "");
      }),
      path("M20 162L396 162", { head: false, tone: "amber" }), pill(208, 182, "on the pull request", "amber"),
      path("M413 162L790 162", { head: false, tone: "ok" }), pill(602, 182, "after merge", "ok"),
    ),
  },
};
