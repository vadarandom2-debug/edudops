import { L, type Lab, type LastCmd } from "./types";
import { tfEngine } from "./tf-cmd";
import { LOCK_ID, PIPELINE_LOG, type TfState } from "./tf";

const ran = (l: LastCmd, re: RegExp) => re.test(l.raw.trim());
const said = (l: LastCmd, re: RegExp) => l.out.some((x) => re.test(x.s));
const built = (s: TfState, ws: string) => Object.keys(s.real[ws] ?? {});
const P = "maya@laptop:~/pizza-infra";

export const terraformLab: Lab<TfState> = {
  id: "terraform",
  title: "Terraform",
  kicker: "Lab 10",
  story: { title: "Build the Kitchen in Code", tagline: "Rocket Pizza is moving to Azure. No clicking in the portal: the whole kitchen gets written down as code, reviewed, and built by Terraform." },
  blurb: "Write, plan and apply real-looking Azure infrastructure: init, fmt, validate, plan symbols, variables and tfvars, state, a remote backend with a stuck lock, portal drift, modules, workspaces and destroy.",
  color: "#a78bfa",
  icon: "terraform",
  article: "terraform-plain-english",
  acts: ["The recipe", "First bake", "Variables", "Shared state", "Drift", "Grow & clean up"],
  narrator: { name: "Maya", role: "Platform lead", channel: "#infra-rocket-pizza", initial: "M" },
  welcome: [
    L.dim(`${P} · a fresh Terraform project for Rocket Pizza's Azure network`),
    L.info("🍕 Goal today: a resource group, a virtual network and a subnet, all from code."),
    L.dim("type `help` for commands · `ls` to look around · Tab completes · when Terraform asks, type yes"),
  ],
  legend: [["#a78bfa", "code (.tf blueprint)"], ["#4ade80", "real resource in Azure"], ["#fcd34d", "state file"], ["#f59e0b", "planned change"], ["#fb7185", "drift / lock / delete"]],
  finale: "You built Rocket Pizza's network from code, read plans before trusting them, moved state somewhere safe, survived a stuck lock and a portal 'quick fix', reused a module, gave prod its own state, and tore down what you didn't need. That's the whole Terraform loop: write → plan → review → apply → keep state safe.",
  engine: tfEngine,
  missions: [
    // ACT 1 · The recipe
    {
      id: "look", act: 0, title: "Read the recipe", xp: 10,
      say: "Morning! I started the Terraform project for our Azure kitchen. Before running anything, read it. What does main.tf want to build?",
      brief: "List the project files and read main.tf.",
      hints: ["ls", "cat main.tf"],
      learn: "A Terraform project is just text files ending in `.tf`. Each `resource \"TYPE\" \"NAME\" { … }` block describes ONE thing you want to exist. Terraform reads every .tf file in the folder as one big recipe.",
      check: (_, l) => l.ok && ran(l, /^cat\s+(\.\/)?main\.tf/),
    },
    {
      id: "init", act: 0, title: "Get the tools", xp: 15,
      say: "Terraform doesn't know how to talk to Azure out of the box. `init` downloads the Azure provider plugin. Try `terraform plan` first if you're curious what happens without it.",
      brief: "Initialise the project so Terraform downloads the Azure provider.",
      hints: ["terraform init"],
      learn: "`terraform init` downloads providers (plugins that speak to Azure, AWS…), installs modules and sets up the backend. It writes `.terraform.lock.hcl` so everyone uses the SAME provider version. Run it first, and again whenever providers, modules or the backend change.",
      check: (s) => s.inited,
    },
    {
      id: "fmt", act: 0, title: "Tidy up", xp: 10,
      say: "main.tf is messy: wonky indents, = signs all over the place. Terraform has a built-in formatter. Let it fix the style for you.",
      brief: "Format the .tf files.",
      hints: ["terraform fmt", "cat main.tf"],
      learn: "`terraform fmt` rewrites files in the standard style (2-space indents, aligned `=`). It never changes meaning. Pipelines run `terraform fmt -check` so messy code fails review automatically.",
      check: (_, l) => ran(l, /^terraform\s+fmt\b(?!.*-check)/) && said(l, /main\.tf/),
    },
    {
      id: "validate", act: 0, title: "Find the typo", xp: 25, boss: true,
      say: "Boss ⚔ Something in main.tf refers to a thing that doesn't exist. `validate` catches mistakes like this in a second, before anything touches Azure. Find it, fix it with sed, validate again.",
      brief: "Run validate, fix the typo it reports in main.tf, and get \"Success! The configuration is valid.\"",
      hints: ["terraform validate", "sed -i 's/mian/main/' main.tf", "terraform validate"],
      learn: "`terraform validate` checks syntax and references without calling Azure. `azurerm_resource_group.mian` pointed at a resource nobody declared. References are how Terraform learns the ORDER to build things in.",
      check: (_, l) => ran(l, /^terraform\s+validate/) && said(l, /configuration is valid/),
    },
    // ACT 2 · First bake
    {
      id: "plan", act: 1, title: "Preview the bake", xp: 15,
      say: "Never apply blind. `plan` shows exactly what Terraform WOULD do. Look for the + symbols and the summary line at the bottom.",
      brief: "Run a plan and read the summary.",
      hints: ["terraform plan"],
      learn: "`+` = create, `~` = change in place, `-` = destroy, `-/+` = destroy then recreate. `(known after apply)` means Azure decides that value (like the id) during creation. The last line is the one to read twice: `Plan: 3 to add, 0 to change, 0 to destroy.`",
      check: (s, l) => ran(l, /^terraform\s+plan/) && s.lastPlan?.add === 3 && s.lastPlan.destroy === 0,
    },
    {
      id: "apply", act: 1, title: "Bake it", xp: 30, boss: true,
      say: "Boss ⚔ The plan looks right. Apply it. Terraform shows the plan again and waits for you to type yes. Watch the order: the network waits for the resource group, the subnet waits for the network.",
      brief: "Apply the plan and approve it with yes.",
      hints: ["terraform apply", "yes"],
      learn: "Terraform builds a dependency graph from references (`azurerm_virtual_network.main.name` inside the subnet), so things are created in the right order and independent things in parallel. You never write the order yourself.",
      check: (s) => built(s, "dev").length >= 3,
    },
    {
      id: "output", act: 1, title: "What did we get?", xp: 10,
      say: "Other teams need the resource group name and the network id. Outputs print exactly those values.",
      brief: "Show the outputs.",
      hints: ["terraform output"],
      learn: "`output` blocks expose useful values after apply: ids, names, URLs. Other tools (pipelines, scripts, other Terraform projects) read them with `terraform output -raw NAME`.",
      check: (_, l) => ran(l, /^terraform\s+output/) && said(l, /resource_group_name/),
    },
    {
      id: "state", act: 1, title: "Terraform's memory", xp: 15,
      say: "How does Terraform remember what it built? The state. List what it's tracking, then look closely at the network.",
      brief: "List the resources in state, then show the virtual network's details.",
      hints: ["terraform state list", "terraform state show azurerm_virtual_network.main"],
      learn: "State maps each block in your code to a real Azure id. Next plan, Terraform compares code ↔ state ↔ Azure. No state = Terraform thinks nothing exists and tries to create everything again.",
      check: (_, l) => ran(l, /^terraform\s+state\s+show\s+azurerm_virtual_network\.main/) && l.ok,
    },
    // ACT 3 · Variables
    {
      id: "vars", act: 2, title: "Read the menu", xp: 10,
      say: "Names and regions aren't hard-coded: they come from variables. Look at what variables exist and what terraform.tfvars sets.",
      brief: "Read variables.tf and terraform.tfvars.",
      hints: ["cat variables.tf", "cat terraform.tfvars"],
      learn: "`variable` blocks declare inputs (with a type, description and default). `terraform.tfvars` is loaded automatically and sets values for this project. Same code + different tfvars = different environment.",
      check: (_, l) => l.ok && ran(l, /^cat\s+(\.\/)?terraform\.tfvars/),
    },
    {
      id: "move", act: 2, title: "Move the kitchen?", xp: 20,
      say: "Leo asks: 'our customers are in Germany, can we use germanywestcentral?' Change the location in terraform.tfvars and PLAN it. Don't apply. Read what it says.",
      brief: "Change location to germanywestcentral in terraform.tfvars and run a plan.",
      hints: ["sed -i 's/westeurope/germanywestcentral/' terraform.tfvars", "terraform plan"],
      learn: "Some attributes can't change in place: a resource group's `location` is one. `# forces replacement` + `-/+` = Azure deletes it and builds a new one, and everything inside goes with it. Anything that points at it (the network) gets rebuilt too. A one-word change, real deletions. This is why we read plans.",
      check: (s, l) => ran(l, /^terraform\s+plan/) && (s.lastPlan?.destroy ?? 0) > 0 && /germanywestcentral/.test(s.files["terraform.tfvars"]),
    },
    {
      id: "undo", act: 2, title: "Not today", xp: 15,
      say: "Nope, deleting the network at lunchtime isn't happening. Put the region back and prove the plan is clean again.",
      brief: "Change location back to westeurope and get \"No changes\" from plan.",
      hints: ["sed -i 's/germanywestcentral/westeurope/' terraform.tfvars", "terraform plan"],
      learn: "Plans are free and safe: they change nothing. Edit, plan, read, repeat. \"No changes. Your infrastructure matches the configuration.\" is the happiest line in Terraform.",
      check: (s, l) => ran(l, /^terraform\s+plan/) && s.lastPlan?.add === 0 && s.lastPlan.destroy === 0 && s.lastPlan.change === 0,
    },
    {
      id: "precedence", act: 2, title: "Who wins?", xp: 20,
      say: "Leo is on call tonight. Without editing any file, plan the owner tag as leo using a command-line variable. See how a small change looks.",
      brief: "Plan with -var owner=leo and spot the in-place update.",
      hints: ["terraform plan -var owner=leo"],
      learn: "Variable precedence, lowest to highest: default → terraform.tfvars → *.auto.tfvars → -var-file → -var on the command line. Tags change in place (`~`): no downtime. Pipelines often pass -var for per-run values.",
      check: (s, l) => ran(l, /-var\s*=?\s*owner=/) && (s.lastPlan?.change ?? 0) > 0 && s.lastPlan?.destroy === 0,
    },
    // ACT 4 · Shared state
    {
      id: "tfstate", act: 3, title: "A laptop full of secrets", xp: 10,
      say: "Right now the state is a file on YOUR laptop. Have a look inside it.",
      brief: "Read terraform.tfstate.",
      hints: ["cat terraform.tfstate"],
      learn: "Local state is plain JSON with every attribute (sometimes passwords too). If it's only on your laptop, nobody else can safely run Terraform, and if the laptop dies, Terraform forgets prod exists. Never commit it to Git.",
      check: (_, l) => ran(l, /^cat\s+(\.\/)?terraform\.tfstate/) && l.ok,
    },
    {
      id: "backend", act: 3, title: "Move state to Azure Blob", xp: 30, boss: true,
      say: "Boss ⚔ A storage account `strocketpizzatfstate` is ready. Turn on the example backend config, then migrate the existing state into it. Terraform will ask before copying.",
      brief: "Enable backend.tf and migrate the local state to the azurerm backend.",
      hints: ["cat backend.tf.example", "mv backend.tf.example backend.tf", "terraform init -migrate-state", "yes"],
      learn: "A remote backend keeps ONE shared copy of state, versioned, and LOCKED while someone runs plan/apply so two people can't write at once. `-migrate-state` copies what you have so Terraform doesn't forget your resources.",
      check: (s) => s.backend === "azurerm",
    },
    {
      id: "locked", act: 3, title: "Locked out", xp: 15,
      setup: (s) => { s.lock = { id: LOCK_ID, who: "vsts@azure-pipelines-3", when: "2026-12-07 21:09:14 UTC" }; s.files["pipeline-482.log"] = PIPELINE_LOG; return { state: s, out: [L.warn("📟 #infra: pipeline run 482 (terraform apply) was cancelled after a timeout…")] }; },
      say: "Uh-oh: last night's pipeline run timed out halfway through an apply. Try a plan and read the error carefully.",
      brief: "Run a plan and read the lock error.",
      hints: ["terraform plan"],
      learn: "A lock says 'someone is writing state right now'. A crashed run can leave a lock behind. The error tells you WHO holds it, WHEN and the lock ID.",
      check: (_, l) => said(l, /Error acquiring the state lock/),
    },
    {
      id: "unlock", act: 3, title: "Unlock, carefully", xp: 30, boss: true,
      say: "Boss ⚔ Only force-unlock when you're SURE nothing is running. Check the pipeline log first. If the run is truly dead, remove the lock using the ID from the error.",
      brief: "Confirm no run is active, then force-unlock with the lock ID.",
      hints: ["cat pipeline-482.log", `terraform force-unlock ${LOCK_ID}`, "yes"],
      learn: "`terraform force-unlock ID` deletes a stale lock. If a run IS still going and you unlock, two writers can corrupt state. Rule: check first, unlock second, and tell the team in chat.",
      check: (s) => !s.lock,
    },
    // ACT 5 · Drift
    {
      id: "drift", act: 4, title: "Someone used the portal", xp: 20,
      setup: (s) => {
        const rg = s.real.dev?.["azurerm_resource_group.main"];
        if (rg && typeof rg.attrs.tags === "object") rg.attrs.tags = { ...rg.attrs.tags, owner: "leo", hotfix: "true" };
        return { state: s, out: [L.warn("💬 Leo: \"quick fix, I changed a couple of tags in the Azure portal 🙏\"")] };
      },
      say: "Leo 'quickly' edited tags in the Azure portal. Terraform doesn't know yet. Run a plan and see how it notices.",
      brief: "Run a plan and find the changes made outside Terraform.",
      hints: ["terraform plan"],
      learn: "Every plan refreshes: it reads the real resources and compares them to state. Manual portal changes show up as \"Objects have changed outside of Terraform\" (drift), and the plan offers to put things back to what the code says.",
      check: (_, l) => said(l, /changed outside of Terraform/),
    },
    {
      id: "heal", act: 4, title: "Put it back", xp: 20,
      say: "If the change should stay, it goes into the code via a pull request. This one shouldn't. Apply to make Azure match the code again.",
      brief: "Apply to remove the drift.",
      hints: ["terraform apply", "yes"],
      learn: "Code is the source of truth. Fix drift by applying (undo the manual change) or by updating the .tf files (keep it). Many teams run a scheduled `terraform plan` that alerts when drift appears.",
      check: (s) => { const r = s.real.dev?.["azurerm_resource_group.main"], st = s.states.dev?.["azurerm_resource_group.main"]; return !!r && !!st && JSON.stringify(r.attrs) === JSON.stringify(st.attrs) && !(r.attrs.tags as Record<string, string>)?.hotfix; },
    },
    // ACT 6 · Grow & clean up
    {
      id: "module", act: 5, title: "Use a module", xp: 25,
      say: "We need a container registry, and the team already has a module for it in modules/registry. Turn on registry.tf, init (modules need installing), then apply.",
      brief: "Enable registry.tf, run init, and apply the new module.",
      hints: ["cat registry.tf.disabled", "mv registry.tf.disabled registry.tf", "terraform init", "terraform apply", "yes"],
      learn: "A module is a folder of .tf files you call like a function: inputs (`name`, `location`) in, resources and outputs out. Write the registry setup once, reuse it in every project. Its resources get addresses like `module.registry.…`.",
      check: (s) => built(s, "dev").some((a) => a.startsWith("module.registry.")),
    },
    {
      id: "prod", act: 5, title: "Prod gets its own state", xp: 30, boss: true,
      say: "Boss ⚔ Time for production. Same code, separate state: create a prod workspace and build it there. Watch the names change, because they include the workspace.",
      brief: "Create a prod workspace and apply the configuration in it.",
      hints: ["terraform workspace new prod", "terraform plan", "terraform apply", "yes"],
      learn: "Workspaces give one configuration several separate states (dev, prod…). `terraform.workspace` in names keeps them apart. Bigger teams often prefer separate folders or tfvars per environment, but the idea is the same: never share state between environments.",
      check: (s) => built(s, "prod").length >= 4,
    },
    {
      id: "destroy", act: 5, title: "Lights off in dev", xp: 30, boss: true,
      say: "Boss ⚔ Dev costs money every hour, and it's code, so we can rebuild it in minutes on Monday. Switch to dev and destroy it. CAREFUL: check the workspace before typing yes.",
      brief: "Select the dev workspace and destroy everything in it.",
      hints: ["terraform workspace select dev", "terraform destroy", "yes"],
      learn: "`terraform destroy` deletes everything in the CURRENT workspace's state. Always check `terraform workspace show` first. Destroy + apply on demand is how teams save money on environments nobody uses at night.",
      check: (s) => s.workspaces.includes("prod") && built(s, "dev").length === 0 && built(s, "prod").length >= 4,
    },
  ],
};
