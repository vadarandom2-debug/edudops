import { L, type Lab, type LastCmd } from "./types";
import { remoteTree, teammateCommit } from "./minigit";
import { argoEngine } from "./argo-cmd";
import { INSTALL_URL, MIGRATE_JOB, PASSWORD, appYaml, deployYaml, reconcile, status, tag, type ArgoState } from "./argo";

const ran = (l: LastCmd, re: RegExp) => re.test(l.raw.trim());
const said = (l: LastCmd, re: RegExp) => l.out.some((x) => re.test(x.s));
const dep = (s: ArgoState, ns = "pizza") => s.live[ns]?.["Deployment/menu-api"];
const app = (s: ArgoState, n = "menu-api") => s.apps[n];
const ENVS = [["dev", 1, "1.5.1"], ["staging", 2, "1.5.1"], ["prod", 3, "1.4.0"]] as const;

export const argoLab: Lab<ArgoState> = {
  id: "argocd",
  title: "ArgoCD GitOps",
  kicker: "Lab 13",
  story: { title: "Git Is the Boss: GitOps for Rocket Pizza", tagline: "Nobody types kubectl apply in production any more. From today, Git says what runs, and ArgoCD makes the cluster obey." },
  blurb: "Install ArgoCD on AKS, deploy from Git with an Application, turn on auto-sync, watch self-heal undo a manual change, prune what Git deleted, recover a Degraded rollout with git revert, run a DB migration first with a PreSync hook, and promote across dev/staging/prod with app-of-apps and a pull request.",
  color: "#ef7b4d",
  icon: "argocd",
  article: "argocd-plain-english",
  acts: ["Install", "First app", "Git is the boss", "When it breaks", "Order matters", "Many environments"],
  narrator: { name: "Priya", role: "Platform engineer", channel: "#platform-gitops", initial: "P" },
  welcome: [
    L.dim("you@laptop · ~/rocket-pizza-gitops · kubectl is connected to aks-rocketpizza"),
    L.warn("📌 new rule from today: changes to the cluster go through Git, not kubectl"),
    L.dim("type `help` for commands · Tab completes"),
  ],
  legend: [["#4ade80", "Synced & Healthy"], ["#f59e0b", "OutOfSync (Git ≠ cluster)"], ["#fb7185", "Degraded / drift"], ["#a78bfa", "Git commit"], ["#22d3ee", "ArgoCD / bot commit"]],
  finale: "Git is now the single source of truth: ArgoCD pulls it, syncs it, heals drift, prunes leftovers, runs migrations first, and promotes between environments through reviewed pull requests. A bad release was a one-line git revert. That's GitOps.",
  engine: argoEngine,
  missions: [
    // ACT 1 · Install
    {
      id: "ns", act: 0, title: "A home for ArgoCD", xp: 10,
      say: "Hi, I'm Priya from the platform team. ArgoCD runs INSIDE the cluster it manages. Give it its own namespace first.",
      brief: "Create the argocd namespace.",
      hints: ["kubectl create namespace argocd"],
      learn: "A namespace is a folder inside the cluster. Putting ArgoCD in `argocd` keeps its parts separate from the apps it deploys.",
      check: (s) => s.nsArgo,
    },
    {
      id: "install", act: 0, title: "Install ArgoCD", xp: 15,
      say: "ArgoCD installs like any app: one big YAML file from the project. Apply it into the argocd namespace.",
      brief: "Apply the official ArgoCD install manifest into the argocd namespace.",
      hints: [`kubectl apply -n argocd -f ${INSTALL_URL}`],
      learn: "The install file creates CRDs (new object types like `Application`), service accounts and the ArgoCD components. In production teams pin a version and often install it with Helm.",
      check: (s) => s.installed,
    },
    {
      id: "pods", act: 0, title: "Meet the parts", xp: 10,
      say: "Look at what's running now. Each pod has a job.",
      brief: "List the pods in the argocd namespace.",
      hints: ["kubectl get pods -n argocd"],
      learn: "repo-server = reads Git and renders YAML. application-controller = compares Git with the cluster and syncs. server = the UI and API you log in to. redis = cache. dex = single sign-on.",
      check: (_, l) => l.ok && ran(l, /^kubectl\s+get\s+pods?\b.*argocd/) && said(l, /repo-server/),
    },
    {
      id: "login", act: 0, title: "Log in", xp: 20,
      say: "Get the first admin password, open a tunnel to the server, and log in with the CLI.",
      brief: "Read the initial password, port-forward argocd-server and run argocd login.",
      hints: ["argocd admin initial-password -n argocd", "kubectl port-forward svc/argocd-server -n argocd 8080:443", `argocd login localhost:8080 --username admin --password ${PASSWORD} --insecure`],
      learn: "The first password lives in the `argocd-initial-admin-secret` Secret. Change it after logging in, then set up SSO. `port-forward` makes a private tunnel from your laptop, so the UI doesn't need to be on the internet.",
      check: (s) => s.loggedIn,
    },
    // ACT 2 · First app
    {
      id: "appyaml", act: 1, title: "Read the Application", xp: 10,
      say: "An Application is a small YAML that says: take THIS folder of Git, put it THERE in the cluster. Read ours.",
      brief: "Print argocd/menu-api.yaml.",
      hints: ["cat argocd/menu-api.yaml", "ls apps/menu-api"],
      learn: "`source` = repo, branch (`targetRevision`) and folder (`path`). `destination` = cluster and namespace. `syncPolicy` = whether ArgoCD applies changes by itself. No syncPolicy means manual.",
      check: (_, l) => l.ok && ran(l, /^cat\s+(\.\/)?argocd\/menu-api\.ya?ml/),
    },
    {
      id: "create", act: 1, title: "Register the app", xp: 15,
      say: "Hand that Application to ArgoCD, then list the apps.",
      brief: "Apply argocd/menu-api.yaml into the argocd namespace.",
      hints: ["kubectl apply -n argocd -f argocd/menu-api.yaml", "argocd app list"],
      learn: "The app shows OutOfSync / Missing: ArgoCD read Git and sees four objects that aren't in the cluster yet. It only reports; with a manual policy, YOU decide when to sync.",
      check: (s) => !!app(s),
    },
    {
      id: "sync", act: 1, title: "First sync", xp: 20,
      say: "Press the button: sync menu-api.",
      brief: "Sync the menu-api app.",
      hints: ["argocd app sync menu-api"],
      learn: "A sync applies Git to the cluster in a smart order: the ConfigMap has `sync-wave: -1`, so it goes before the Deployment that reads it. Now the app is Synced (matches Git) and Healthy (pods are running).",
      check: (s) => !!app(s) && status(s, app(s)).sync === "Synced" && status(s, app(s)).health === "Healthy",
    },
    {
      id: "get", act: 1, title: "Look inside", xp: 10,
      say: "Two separate questions: does it match Git? And is it working? See both.",
      brief: "Show the details of menu-api.",
      hints: ["argocd app get menu-api", "kubectl get pods -n pizza"],
      learn: "Sync status = Git vs cluster (Synced / OutOfSync). Health = is it actually working (Healthy / Progressing / Degraded / Missing). An app can be Synced and Degraded at the same time: Git itself can be wrong.",
      check: (_, l) => ran(l, /^argocd\s+app\s+get\s+menu-api/) && said(l, /Health Status:\s+Healthy/),
    },
    // ACT 3 · Git is the boss
    {
      id: "change", act: 2, title: "Change Git, not the cluster", xp: 20,
      say: "Friday dinner rush: we want 3 copies instead of 2. Don't touch the cluster: change the YAML in Git, push, and ask ArgoCD what's different.",
      brief: "Set replicas to 3 in Git, push, then diff the app.",
      hints: ["sed -i 's/replicas: 2/replicas: 3/' apps/menu-api/deployment.yaml", 'git commit -am "scale menu-api to 3 for the dinner rush"', "git push", "argocd app diff menu-api"],
      learn: "The change is reviewed and recorded in Git like any code. ArgoCD notices (it polls about every 3 minutes, or instantly with a webhook) and shows the diff. With a manual policy it waits for a sync.",
      check: (s, l) => /replicas: 3/.test(remoteTree(s.repo)["apps/menu-api/deployment.yaml"] ?? "") && ran(l, /^argocd\s+app\s+diff/),
    },
    {
      id: "auto", act: 2, title: "Let ArgoCD drive", xp: 20,
      say: "Clicking sync every time is boring. Turn on automated sync, with self-heal and prune.",
      brief: "Enable automated sync with --self-heal and --auto-prune on menu-api.",
      hints: ["argocd app set menu-api --sync-policy automated --self-heal --auto-prune", "argocd app get menu-api"],
      learn: "automated = apply new Git commits by itself. selfHeal = undo changes made directly in the cluster. prune = delete things that were removed from Git. Together: the cluster always becomes what Git says.",
      check: (s) => { const a = app(s); return !!a && a.auto && a.selfHeal && a.prune && dep(s)?.replicas === 3; },
    },
    {
      id: "drift", act: 2, title: "Try to cheat", xp: 20,
      say: "Leo always 'just quickly' scales by hand. Do what he'd do: scale menu-api to 1 with kubectl, and watch.",
      brief: "Scale the deployment by hand with kubectl and watch self-heal.",
      hints: ["kubectl scale deployment menu-api --replicas=1 -n pizza", "kubectl get pods -n pizza"],
      learn: "That manual change is called drift. With self-heal, ArgoCD sees the cluster no longer matches Git and puts it back within seconds. Want 1 replica? Change Git. That's the whole point.",
      check: (s, l) => ran(l, /^kubectl\s+(scale|get)/) && dep(s)?.replicas === 3 && app(s)?.history.length >= 3,
    },
    {
      id: "prune", act: 2, title: "Delete by deleting", xp: 30, boss: true,
      say: "Boss ⚔ The Halloween promo is still sending emails in December. 🎃 Remove its file from Git and push. Prune does the rest.",
      brief: "git rm the promo CronJob, commit, push, and make sure it's gone from the cluster.",
      hints: ["git rm apps/menu-api/promo-cronjob.yaml", 'git commit -m "remove halloween promo"', "git push", "kubectl get all -n pizza"],
      learn: "Without prune, a file deleted from Git leaves an orphan running in the cluster forever. With prune, deleting the file IS how you delete the resource, and the deletion is reviewed and in history.",
      check: (s) => !s.live.pizza?.["CronJob/halloween-promo"] && !("apps/menu-api/promo-cronjob.yaml" in remoteTree(s.repo)),
    },
    // ACT 4 · When it breaks
    {
      id: "degraded", act: 3, title: "Something is red", xp: 15,
      say: "The CI bot just bumped menu-api to 1.5.0 in Git and ArgoCD synced it. My dashboard is red. Check the app.",
      brief: "Show the app's status.",
      hints: ["argocd app get menu-api"],
      learn: "Synced but Degraded: ArgoCD did exactly what Git said, and what Git said doesn't work. GitOps doesn't stop bad changes; it makes them visible, traceable and easy to undo.",
      check: (_, l) => ran(l, /^argocd\s+app\s+(get|list)/) && said(l, /Degraded/),
      setup: (s) => {
        const out = teammateCommit(s.repo, "ci: menu-api → 1.5.0", "azure-pipelines[bot]", (f) => { f["apps/menu-api/deployment.yaml"] = f["apps/menu-api/deployment.yaml"].replace(/menu-api:[\d.]+/, "menu-api:1.5.0"); });
        return { state: s, out: [...out, ...reconcile(s)] };
      },
    },
    {
      id: "cause", act: 3, title: "Find the cause", xp: 20,
      say: "Degraded why? Ask the pods.",
      brief: "Find out why the new pods won't start.",
      hints: ["kubectl get pods -n pizza", "kubectl describe pods -n pizza"],
      learn: "ImagePullBackOff = Kubernetes can't download the image. Here tag 1.5.0 doesn't exist in ACR: the pipeline's push step failed, but the bot still updated Git. The old pods keep serving while the new ones fail.",
      check: (_, l) => said(l, /ImagePullBackOff|not found in rocketpizza/),
    },
    {
      id: "history", act: 3, title: "What changed?", xp: 10,
      say: "Look at the app's deploy history.",
      brief: "Show menu-api's sync history.",
      hints: ["argocd app history menu-api"],
      learn: "Every sync records the Git revision it deployed. History answers 'what was running at 19:00?' in one command.",
      check: (_, l) => l.ok && ran(l, /^argocd\s+app\s+history/),
    },
    {
      id: "rollback", act: 3, title: "The wrong undo button", xp: 15,
      say: "There's an `argocd app rollback` command. Try it on history ID 3 and read what ArgoCD says.",
      brief: "Try argocd app rollback.",
      hints: ["argocd app rollback menu-api 3"],
      learn: "ArgoCD refuses while auto-sync is on: it would just sync Git's broken version again. Rollback in the tool is for emergencies with auto-sync off. In GitOps the real undo happens in Git.",
      check: (_, l) => said(l, /auto-sync is enabled/),
    },
    {
      id: "revert", act: 3, title: "Undo in Git", xp: 35, boss: true,
      say: "Boss ⚔ Revert the bot's commit and push. ArgoCD will do the rest.",
      brief: "git revert the bad commit, push, and get menu-api Healthy on 1.4.0 again.",
      hints: ["git log --oneline", "git revert HEAD", "git push", "argocd app get menu-api"],
      learn: "`git revert` adds a NEW commit that undoes the bad one. History stays honest, Git and the cluster agree again, and the fix itself went through the same path as every other change.",
      check: (s) => { const a = app(s); return !!a && status(s, a).health === "Healthy" && tag(dep(s)?.image) === "1.4.0" && /^Revert/.test(s.repo.commits[s.repo.remote.main].msg); },
    },
    // ACT 5 · Order matters
    {
      id: "hook", act: 4, title: "Migrate first", xp: 15,
      say: "Leo's loyalty-points release needs a new DB column BEFORE the new code starts. We paired on it: it's in your working tree. Read the migration Job.",
      brief: "Look at the uncommitted changes and read db-migrate.yaml.",
      hints: ["git status", "cat apps/menu-api/db-migrate.yaml", "git diff"],
      learn: "`argocd.argoproj.io/hook: PreSync` runs this Job before anything else is synced. If it fails, the sync stops and the old version keeps running. Sync waves order the normal resources; hooks run around them.",
      check: (_, l) => l.ok && ran(l, /^cat\s+(\.\/)?apps\/menu-api\/db-migrate\.ya?ml/),
      setup: (s) => {
        s.repo.work["apps/menu-api/db-migrate.yaml"] = MIGRATE_JOB;
        s.repo.work["apps/menu-api/deployment.yaml"] = (s.repo.work["apps/menu-api/deployment.yaml"] ?? "").replace(/menu-api:[\d.]+/, "menu-api:1.5.1");
        return { state: s, out: [L.dim("✎ Leo's changes are in your working tree (2 files) · git status")] };
      },
    },
    {
      id: "release", act: 4, title: "Ship loyalty points", xp: 35, boss: true,
      say: "Boss ⚔ Commit both files, push, and read the order ArgoCD ran things in.",
      brief: "Commit and push the release, then check the last operation.",
      hints: ["git add -A", 'git commit -m "feat: loyalty points with db migration"', "git push", "argocd app get menu-api"],
      learn: "Order was: PreSync hook (migration) → wave -1 (ConfigMap) → wave 0 (Deployment). Hooks and waves let ArgoCD do multi-step releases that used to need a human with a checklist.",
      check: (s) => tag(dep(s)?.image) === "1.5.1" && !!app(s)?.lastOp.some((o) => o.startsWith("PreSync")),
    },
    // ACT 6 · Many environments
    {
      id: "root", act: 5, title: "One app to rule them", xp: 25,
      say: "I pushed a new layout: dev, staging and prod each get their own Application, and one 'root' app manages those. Apply the root and watch it create the others.",
      brief: "Apply argocd/root.yaml and list the apps.",
      hints: ["cat argocd/root.yaml", "ls argocd/envs", "kubectl apply -n argocd -f argocd/root.yaml", "argocd app list"],
      learn: "App-of-apps: the root Application points at a folder full of Application files. Add an environment = add a file. Bootstrapping a new cluster = apply one root app.",
      check: (s) => ["dev", "staging", "prod"].every((e) => { const a = s.apps[`menu-api-${e}`]; return !!a && status(s, a).sync === "Synced"; }),
      setup: (s) => {
        const out = teammateCommit(s.repo, "platform: app-of-apps for dev/staging/prod", "priya", (f) => {
          f["argocd/root.yaml"] = appYaml("root", "argocd/envs", "argocd", true);
          for (const [e, r, t] of ENVS) { f[`argocd/envs/${e}.yaml`] = appYaml(`menu-api-${e}`, `envs/${e}`, `pizza-${e}`, true); f[`envs/${e}/deployment.yaml`] = deployYaml("menu-api", r, t); }
        });
        reconcile(s);
        return { state: s, out };
      },
    },
    {
      id: "promote", act: 5, title: "Promote to prod", xp: 40, boss: true,
      say: "Boss ⚔ 1.5.1 has been fine in dev and staging all day. Promote it to prod the GitOps way: a branch, a one-line change, a pull request Leo approves.",
      brief: "Change envs/prod to 1.5.1 on a branch, open a PR, complete it, and see prod sync.",
      hints: ["git switch -c promote-prod-1.5.1", "sed -i 's/menu-api:1.4.0/menu-api:1.5.1/' envs/prod/deployment.yaml", 'git commit -am "promote menu-api 1.5.1 to prod"', "git push -u origin promote-prod-1.5.1", 'az repos pr create --source-branch promote-prod-1.5.1 --target-branch main --title "Promote 1.5.1 to prod"', "az repos pr update --id 12 --status completed", "argocd app list"],
      learn: "Promotion = copying a known-good version from one environment's folder to the next, through a reviewed PR. CI builds the image once; Git records who promoted what and when; ArgoCD deploys it. Nobody needed cluster credentials.",
      check: (s) => tag(dep(s, "pizza-prod")?.image) === "1.5.1" && s.prs.some((p) => p.status === "completed"),
    },
  ],
};
