import { arrow, box, path, pill, svg, text, zone, type Diagram } from "./kit";

// Diagrams for the Azure Cloud module (lessons in src/data/lessons/azure*.ts).

const LAYERS = ["Your app", "Data", "Runtime", "Operating system", "Servers", "Network · building"];

export const D_AZURE: Record<string, Diagram> = {
  "azure-pizza-models": {
    title: "Pizza as a service",
    caption: "The further right you go, the more Azure looks after for you. Amber is your job, blue is Azure's.",
    svg: svg(800, 340, "On-premises, IaaS, PaaS and SaaS compared by which layers you manage and which Azure manages",
      ...([["On-premises", "made at home", 6], ["IaaS", "rent a kitchen", 4], ["PaaS", "delivered", 2], ["SaaS", "eat out", 0]] as const).map(([name, pizza, mine], c) => {
        const x = 30 + c * 190;
        return text(x + 85, 30, name, { anchor: "middle", cls: "big" }) +
          text(x + 85, 52, pizza, { anchor: "middle", cls: "sub" }) +
          LAYERS.map((l, i) => box(x, 68 + i * 38, 170, 32, { tone: i < mine ? "amber" : "cyan", label: l, r: 8 })).join("");
      }),
      pill(325, 318, "you manage", "amber"),
      pill(475, 318, "Azure manages", "cyan"),
    ),
  },

  "azure-regions": {
    title: "Regions and availability zones",
    caption: "A region has several separate buildings called zones. Spread your app across zones and one failing building doesn't take you down.",
    svg: svg(800, 260, "A region with three availability zones, each running a copy of the app, and a paired region",
      zone(20, 20, 560, 225, "REGION · West Europe", "cyan"),
      ...[1, 2, 3].map((n, i) => {
        const x = 45 + i * 180;
        return box(x, 55, 160, 150, { tone: n === 1 ? "danger" : "ok", label: `Zone ${n}`, sub: "own power, cooling\nand network" }) +
          pill(x + 80, 180, n === 1 ? "power cut ⚡" : "app copy ✓", n === 1 ? "danger" : "ok");
      }),
      text(300, 232, "if Zone 1 fails, Zones 2 and 3 keep serving pizza", { anchor: "middle", cls: "sub" }),
      arrow(582, 110, 618, 110, { both: true, tone: "violet" }),
      box(620, 60, 160, 100, { tone: "violet", label: "Paired region", sub: "North Europe\nfor disaster\nrecovery", dashed: true }),
    ),
  },

  "azure-hierarchy": {
    title: "How Azure organises everything",
    caption: "Rules, access and billing flow down the tree. Access to a resource group covers everything inside it, and nothing outside.",
    svg: svg(800, 325, "Tenant, management group, subscriptions, resource groups and resources as a tree",
      box(290, 12, 220, 46, { tone: "violet", label: "Tenant", sub: "Microsoft Entra ID" }),
      arrow(400, 58, 400, 80),
      box(290, 82, 220, 46, { label: "Management group", sub: "All Rocket Pizza" }),
      arrow(400, 128, 220, 156), arrow(400, 128, 580, 156),
      box(110, 158, 220, 46, { tone: "pink", label: "Subscription · prod", sub: "own bill and limits" }),
      box(470, 158, 220, 46, { tone: "cyan", label: "Subscription · dev", sub: "own bill and limits" }),
      arrow(220, 204, 125, 230), arrow(580, 204, 505, 230), arrow(580, 204, 695, 230),
      box(30, 232, 190, 42, { tone: "pink", label: "rocketpizza-prod-rg", mono: true }),
      box(410, 232, 190, 42, { tone: "cyan", label: "rocketpizza-dev-rg", mono: true }),
      box(615, 232, 160, 42, { tone: "cyan", label: "learning-rg", mono: true }),
      pill(125, 302, "AKS · ACR · Key Vault", "ink"), arrow(125, 274, 125, 289, { head: false }),
      pill(505, 302, "AKS · ACR · Key Vault", "ink"), arrow(505, 274, 505, 289, { head: false }),
      pill(695, 302, "a test VM", "ink"), arrow(695, 274, 695, 289, { head: false }),
      text(24, 40, "access and rules", { cls: "tiny", bold: true }),
      text(24, 56, "flow down ↓", { cls: "tiny" }),
    ),
  },

  "azure-services-map": {
    title: "The Azure services a DevOps team really uses",
    caption: "Over 200 services exist. Master these fifteen or so and you can build, ship, secure and watch a real app.",
    svg: svg(800, 300, "Azure services for DevOps grouped into compute, containers, networking, storage, security, monitoring and DevOps",
      box(20, 20, 180, 124, { tone: "violet", label: "Compute", sub: "Virtual Machines\nAKS\nApp Service\nFunctions" }),
      box(215, 20, 180, 124, { tone: "amber", label: "Containers", sub: "Container Registry\nAKS\nContainer Apps" }),
      box(410, 20, 180, 124, { tone: "cyan", label: "Networking", sub: "Virtual Network\nLoad Balancer\nApplication Gateway\nDNS zones" }),
      box(605, 20, 175, 124, { label: "Storage", sub: "Blob Storage\nManaged Disks\nAzure Files" }),
      box(117, 160, 180, 124, { tone: "ok", label: "Security", sub: "Key Vault\nEntra ID · RBAC\nDefender for Cloud" }),
      box(312, 160, 180, 124, { tone: "pink", label: "Monitoring", sub: "Azure Monitor\nLog Analytics\nApplication Insights\nCost Management" }),
      box(507, 160, 180, 124, { tone: "violet", label: "DevOps", sub: "Azure DevOps\nRepos · Pipelines\nArtifacts" }),
    ),
  },

  "azure-deploy-flow": {
    title: "From Leo's laptop to a hungry customer",
    caption: "Code is built into an image, stored in ACR and run on AKS, which reads its passwords from Key Vault.",
    svg: svg(800, 215, "Leo pushes code, a pipeline builds an image into ACR, AKS runs it with secrets from Key Vault, customers order",
      box(20, 92, 120, 62, { label: "Leo", sub: "git push" }),
      box(175, 92, 130, 62, { tone: "cyan", label: "Pipeline", sub: "builds image" }),
      box(340, 92, 120, 62, { tone: "amber", label: "ACR", sub: "stores image" }),
      box(495, 92, 130, 62, { tone: "violet", label: "AKS", sub: "runs containers" }),
      box(660, 92, 120, 62, { tone: "ok", label: "Customers", sub: "order pizza 🍕" }),
      arrow(140, 123, 173, 123, { flow: true }), arrow(305, 123, 338, 123, { flow: true }),
      arrow(460, 123, 493, 123, { flow: true }), arrow(625, 123, 658, 123, { flow: true }),
      box(495, 12, 130, 50, { tone: "ok", label: "Key Vault", sub: "passwords" }),
      arrow(560, 62, 560, 90, { tone: "ok", flow: true }),
      text(400, 195, "no passwords in code: AKS uses its own identity to pull images and read secrets", { anchor: "middle", cls: "sub" }),
    ),
  },

  "azure-vm-states": {
    title: "Stop vs deallocate",
    caption: "Only deallocate (or delete) stops the compute bill. A VM that's merely 'stopped' still has its hardware reserved for you.",
    svg: svg(800, 190, "VM states: running, stopped (still billed), deallocated (only disk billed), deleted",
      ...([
        ["Running", "compute + disk\nbilled", "ok", "az vm start"],
        ["Stopped", "compute STILL\nbilled + disk", "danger", "az vm stop"],
        ["Deallocated", "only the disk\nis billed", "cyan", "az vm deallocate"],
        ["Deleted", "nothing billed\n(it's gone)", "ink", "az vm delete"],
      ] as const).map(([l, s, t, cmd], i) => {
        const x = 20 + i * 195;
        return box(x, 30, 175, 96, { tone: t, label: l, sub: s }) +
          text(x + 87, 152, cmd, { anchor: "middle", cls: "mono" }) +
          (i < 3 ? arrow(x + 175, 78, x + 193, 78) : "");
      }),
    ),
  },

  "azure-rbac": {
    title: "Every permission is one sentence",
    caption: "Who, plus a role, plus a scope, makes a role assignment. Give the smallest role at the smallest scope.",
    svg: svg(800, 200, "Role assignment equals who plus what role plus which scope",
      box(20, 30, 170, 100, { tone: "violet", label: "WHO", sub: "a person, a group\nor an app identity" }),
      text(210, 92, "+", { anchor: "middle", cls: "big" }),
      box(230, 30, 170, 100, { tone: "amber", label: "WHAT ROLE", sub: "Reader, Contributor,\nAcrPull…" }),
      text(420, 92, "+", { anchor: "middle", cls: "big" }),
      box(440, 30, 170, 100, { tone: "cyan", label: "WHICH SCOPE", sub: "subscription, group\nor one resource" }),
      text(625, 92, "=", { anchor: "middle", cls: "big" }),
      box(640, 30, 140, 100, { tone: "ok", label: "Access", sub: "a role\nassignment" }),
      text(400, 172, "Leo + Contributor + rocketpizza-dev-rg = Leo can change dev, and nothing else", { anchor: "middle", cls: "sub" }),
    ),
  },

  "azure-managed-identity": {
    title: "Managed identity: a badge, not a password",
    caption: "AKS shows its badge to Entra ID, gets a short-lived token, and uses it to pull images and read secrets. Nothing to leak.",
    svg: svg(800, 245, "AKS gets a token from Microsoft Entra ID using its managed identity, then pulls from ACR and reads Key Vault",
      box(20, 88, 170, 76, { tone: "violet", label: "AKS nodes 🪪", sub: "have an identity\n(a staff badge)" }),
      box(340, 14, 180, 62, { label: "Microsoft Entra ID", sub: "checks the badge" }),
      path("M190 100C240 60 280 50 338 42", { tone: "violet", label: "1 · show badge", lx: 261, ly: 59 }),
      path("M340 66C290 92 250 110 192 122", { tone: "ok", flow: true, label: "2 · token", lx: 269, ly: 101 }),
      box(610, 36, 170, 62, { tone: "amber", label: "Container Registry", sub: "role: AcrPull" }),
      box(610, 146, 170, 62, { tone: "ok", label: "Key Vault", sub: "role: Secrets User" }),
      arrow(190, 140, 608, 70, { tone: "amber", flow: true, label: "3 · pull image", lx: 440, ly: 98 }),
      arrow(190, 152, 608, 178, { tone: "ok", flow: true, label: "3 · read secret", lx: 440, ly: 168 }),
      text(400, 234, "no password stored anywhere · tokens expire on their own", { anchor: "middle", cls: "sub" }),
    ),
  },

  "azure-kql-pipe": {
    title: "A KQL query is a pipeline",
    caption: "Start with a whole table, and each line keeps, trims or sorts what the line before it handed over.",
    svg: svg(800, 190, "KQL query steps: table, filter by time, filter by ERROR, choose columns, sort, result",
      ...([
        ["table", "ContainerLogV2\nall logs", 100, "ink"],
        ["where", "last hour", 62, "cyan"],
        ["where", "only ERROR", 24, "amber"],
        ["project", "3 columns", 24, "violet"],
        ["order by", "newest first", 24, "pink"],
        ["result", "your answer", 24, "ok"],
      ] as const).map(([l, s, w, t], i) => {
        const x = 20 + i * 128;
        return box(x, 30, 120, 70, { tone: t, label: l, sub: s, mono: true }) +
          `<rect x="${x + 60 - w / 2 * 1.1}" y="122" width="${w * 1.1}" height="14" rx="7" class="bx ${t}"/>` +
          (i < 5 ? text(x + 124, 72, "|", { anchor: "middle", cls: "mono", bold: true }) : "");
      }),
      text(400, 168, "bars = how many rows are left after each step", { anchor: "middle", cls: "sub" }),
    ),
  },

  "azure-budget": {
    title: "A budget alert catches the surprise early",
    caption: "Rocket Pizza dev has a €150 budget with emails at 80% and 100%. The 80% email arrived on day 12.",
    svg: svg(800, 235, "Budget bar: €123 spent by day 12, alert at 80 percent, budget 150, forecast 640",
      pill(570, 40, "100% · email", "danger"),
      pill(468, 72, "80% · email", "amber"),
      `<rect x="60" y="100" width="680" height="32" rx="10" class="bx ink"/>`,
      `<rect x="60" y="100" width="418" height="32" rx="10" class="bx amber"/>`,
      text(269, 121, "spent by day 12: €123", { anchor: "middle", cls: "t", bold: true }),
      arrow(468, 84, 468, 146, { head: false, tone: "amber" }),
      arrow(570, 52, 570, 146, { head: false, tone: "danger" }),
      text(60, 162, "€0", { anchor: "middle", cls: "sub" }),
      text(570, 162, "€150 budget", { anchor: "middle", cls: "sub" }),
      path("M478 188L770 188", { tone: "danger", flow: true, label: "forecast: €640 by month end", lx: 624, ly: 188 }),
      text(400, 225, "the alert can't stop the spending, but it tells you on day 12 instead of day 30", { anchor: "middle", cls: "sub" }),
    ),
  },

  "azure-full-flow": {
    title: "Azure in the DevOps pipeline",
    caption: "Terraform builds the platform, the pipeline ships images through ACR to AKS, and Monitor and Cost Management keep watch.",
    svg: svg(800, 240, "Terraform provisions Azure; pipelines push to ACR; AKS runs with Key Vault and identities; Monitor and Cost Management observe",
      box(20, 14, 760, 42, { tone: "violet", label: "Terraform builds all of it from code" }),
      arrow(400, 56, 400, 84, { tone: "violet" }),
      box(20, 86, 140, 64, { tone: "cyan", label: "Azure Pipelines", sub: "build" }),
      box(180, 86, 120, 64, { tone: "amber", label: "ACR", sub: "store" }),
      box(320, 86, 140, 64, { tone: "violet", label: "AKS", sub: "run" }),
      box(480, 86, 130, 64, { tone: "ok", label: "Key Vault", sub: "secrets" }),
      box(630, 86, 150, 64, { tone: "pink", label: "RBAC + identity", sub: "no passwords" }),
      arrow(160, 118, 178, 118, { flow: true }), arrow(300, 118, 318, 118, { flow: true }),
      arrow(480, 118, 462, 118, { tone: "ok" }),
      box(20, 178, 370, 48, { label: "Azure Monitor + Log Analytics", sub: "watch it" }),
      box(410, 178, 370, 48, { label: "Cost Management", sub: "pay less for it" }),
      arrow(390, 150, 300, 176, { flow: true, tone: "pink" }),
    ),
  },
};
