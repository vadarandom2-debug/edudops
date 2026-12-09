import { FOUNDATION_QUESTIONS } from "@/data/interview/questions-foundations";
import { CONTAINER_QUESTIONS } from "@/data/interview/questions-containers";
import { CLOUD_QUESTIONS } from "@/data/interview/questions-cloud";
import { DELIVERY_QUESTIONS } from "@/data/interview/questions-delivery";
import { OPS_QUESTIONS } from "@/data/interview/questions-ops";

export type Level = "junior" | "mid" | "senior";
export type TopicId = "linux" | "network" | "git" | "cicd" | "containers" | "k8s" | "iac" | "cloud" | "gitops" | "ai" | "sre" | "security" | "behavioral";
export type Question = { id: string; topic: TopicId; level: Level; q: string; probe: string; answer: string[]; trap?: string };

export const TOPICS: { id: TopicId; label: string; icon: string }[] = [
  { id: "linux", label: "Linux", icon: "linux" },
  { id: "network", label: "Networking", icon: "net" },
  { id: "git", label: "Git & GitHub", icon: "git" },
  { id: "containers", label: "Docker", icon: "docker" },
  { id: "k8s", label: "Kubernetes", icon: "kubernetes" },
  { id: "iac", label: "Terraform & IaC", icon: "terraform" },
  { id: "cloud", label: "Azure & Cloud", icon: "azure" },
  { id: "cicd", label: "CI/CD & Azure DevOps", icon: "azure-devops" },
  { id: "gitops", label: "GitOps & ArgoCD", icon: "argocd" },
  { id: "ai", label: "AI DevOps", icon: "python" },
  { id: "sre", label: "Observability & SRE", icon: "prometheus" },
  { id: "security", label: "DevSecOps", icon: "shield" },
  { id: "behavioral", label: "Behavioral", icon: "users" },
];

// The loop most DevOps/SRE/platform hiring runs through. Order and names vary by company.
export const STAGES = [
  { n: "01", title: "Recruiter screen", time: "20–30 min", tip: "Have a 60-second story ready: what you run, what you automated, the impact in numbers. Know your salary range." },
  { n: "02", title: "Technical screen", time: "45–60 min", tip: "Rapid fundamentals across Linux, networking, Git and CI/CD. Think out loud, and say \"I'd check…\" rather than guessing." },
  { n: "03", title: "Live troubleshooting", time: "45–60 min", tip: "A broken server or cluster. Narrate a method (observe, hypothesize, test, fix, verify). Process beats speed." },
  { n: "04", title: "System design", time: "45–60 min", tip: "Design a pipeline, platform or HA service. Clarify requirements first, draw boxes, then go deep on failure modes and trade-offs." },
  { n: "05", title: "Behavioral / culture", time: "30–45 min", tip: "STAR stories about incidents, conflict, automation and ownership. Blameless language matters here." },
  { n: "06", title: "Take-home (sometimes)", time: "2–4 h", tip: "Dockerize an app, write Terraform or build a pipeline. Add a README with decisions, trade-offs and what you'd do next." },
];

export const PLAN = [
  { week: "Week 1", focus: "Git & Linux (modules 1–2)", items: ["Do the EduDops Linux, Linux Admin and Git labs; finish OverTheWire Bandit 0–15", "Drill out loud: \"server is slow\", \"disk is full\", \"cron job never runs\", merge conflict, detached HEAD", "Practise reset vs revert vs reflog on a throwaway repo until it's boring"] },
  { week: "Week 2", focus: "Docker & Kubernetes (modules 3–4)", items: ["Write a multi-stage Dockerfile, shrink the image, push it to a registry tagged with the commit SHA", "Deploy it on minikube or kind with probes, limits, a ConfigMap, a Secret and an HPA", "Break it on purpose: CrashLoopBackOff, ImagePullBackOff, Pending, then fix each from `kubectl describe`"] },
  { week: "Week 3", focus: "Terraform, Azure & Azure DevOps (modules 5–7)", items: ["Terraform a resource group, ACR and AKS with remote state in Azure Blob; read every plan line", "Learn RBAC scopes, managed identity and Key Vault access by fixing a 403 yourself", "Build an Azure Pipeline: test → build → push to ACR → deploy to AKS behind an approval on the prod environment"] },
  { week: "Week 4", focus: "ArgoCD, AI & interview stories (modules 8–9)", items: ["Install Argo CD, deploy from a config repo, then cause drift and watch self-heal undo it", "Add an AI step to your pipeline (log summary or PR review) with secret redaction and a human in the loop", "Two mock system designs (CI/CD + GitOps platform, HA app on AKS) and 6 STAR stories said out loud"] },
];

export const STAR = [
  { k: "S", title: "Situation", text: "One or two sentences of context: team, system, scale." },
  { k: "T", title: "Task", text: "What was your responsibility? What was at stake?" },
  { k: "A", title: "Action", text: "Most of your time here. What did you do, with \"I\" not \"we\"?" },
  { k: "R", title: "Result", text: "Numbers where you can: minutes saved, error rate, cost. Then what you learned." },
];

export const ASK_THEM = [
  "How does code get from a merged PR to production today, and how long does it take?",
  "What does on-call look like: rotation size, pages per week, who fixes the noisy alerts?",
  "What was your last major incident, and what changed afterwards?",
  "How much of the infrastructure is in code, and how is drift handled?",
  "What would success look like for this role after 90 days?",
];

export const MISTAKES = [
  "Reciting definitions when they asked for a scenario. Walk through what you would actually check.",
  "Jumping to a fix without gathering evidence first.",
  "Claiming tools you can't go one level deeper on. \"I've used it lightly\" is a fine answer.",
  "Saying \"we\" for everything, so they can't tell what you did.",
  "Bluffing. \"I don't know, but here's how I'd find out\" scores better.",
  "No questions for them at the end.",
];

export const QUESTIONS: Question[] = [
  ...FOUNDATION_QUESTIONS,
  ...CONTAINER_QUESTIONS,
  ...CLOUD_QUESTIONS,
  ...DELIVERY_QUESTIONS,
  ...OPS_QUESTIONS,
];
