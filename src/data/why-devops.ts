// "Why DevOps matters in 2027". Every number here has a source in SOURCES (checked 2026-12-07).

export const STATS = [
  { value: 90, suffix: "%", label: "of software professionals now use AI at work", src: "DORA 2025" },
  { value: 82, suffix: "%", label: "of container users run Kubernetes in production", src: "CNCF 2025" },
  { value: 66, suffix: "%", label: "of orgs hosting GenAI models run inference on Kubernetes", src: "CNCF 2025" },
  { value: 16, suffix: "%", label: "projected US software developer job growth 2024–34, vs 3% for all jobs", src: "US BLS" },
];

// The story as a git log, newest first, like the home page hero.
export const LOG = [
  { hash: "c0ffee7", year: "2027", msg: "EU Cyber Resilience Act fully applies: SBOMs required (11 Dec)", head: true },
  { hash: "5ec0de1", year: "2026", msg: "CRA vulnerability reporting goes live (11 Sep)" },
  { hash: "a1a9e90", year: "2025", msg: "DORA: AI is an amplifier; 90% of devs use it" },
  { hash: "b3d5c21", year: "2024", msg: "Cyber Resilience Act enters into force" },
  { hash: "9e7a113", year: "2022", msg: "Generative AI goes mainstream; platform teams rise" },
  { hash: "4f2c0d8", year: "2021", msg: "AI pair programmers arrive in the editor" },
  { hash: "77ac1e2", year: "2018", msg: "Accelerate puts the four key metrics on the map" },
  { hash: "6170ab0", year: "2017", msg: "\"GitOps\" is coined: Git as the source of truth" },
  { hash: "8c3b2a4", year: "2014", msg: "Kubernetes is announced" },
  { hash: "d0c4e12", year: "2013", msg: "Docker makes containers easy" },
  { hash: "1ab0d09", year: "2009", msg: "DevOpsDays Ghent names the movement" },
];

export const FORCES = [
  { tag: "01", icon: "sparkles", title: "AI amplifies whatever you already have",
    text: "DORA's 2025 research found AI raises delivery throughput, but it also magnifies dysfunction. Teams with fast feedback loops and loosely coupled systems gain; teams with fragile pipelines ship bugs faster. Good CI/CD, tests and observability are the safety net under AI-written code.",
    stat: "AI ≈ amplifier", src: "DORA 2025" },
  { tag: "02", icon: "layers", title: "Platform engineering is DevOps, productized",
    text: "Instead of every team wiring its own pipelines, platform teams build self-service \"golden paths\". Gartner forecast that 80% of large software engineering organizations would have platform teams by 2026, up from 45% in 2022. DORA found AI only pays off when the internal platform is good.",
    stat: "45% → 80%", src: "Gartner" },
  { tag: "03", icon: "cpu", title: "Kubernetes became the operating system for AI",
    text: "Models are just another workload, but a hungry one: GPUs, autoscaling, rollouts, rollbacks. Two-thirds of organizations that host generative AI models already run inference on Kubernetes. Someone has to operate that.",
    stat: "66% on K8s", src: "CNCF 2025" },
  { tag: "04", icon: "shield", title: "Secure delivery is now the law",
    text: "Since 11 September 2026, makers of software sold in the EU must report actively exploited vulnerabilities through ENISA's platform. From 11 December 2027 the full Cyber Resilience Act applies, including SBOMs. Fines reach €15M or 2.5% of global turnover. Signed builds and SBOMs come from pipelines.",
    stat: "Dec 2027", src: "EU CRA" },
  { tag: "05", icon: "coins", title: "Every cloud dollar is questioned",
    text: "GPU-heavy AI workloads made cloud bills a board-level topic. Engineers who can autoscale, right-size, schedule and measure cost per feature are the ones trusted with bigger systems.",
    stat: "FinOps", src: "" },
  { tag: "06", icon: "activity", title: "Reliability is the product",
    text: "When more code ships faster, outages get more expensive. SLOs, progressive delivery, incident response and blameless postmortems are what keep \"move fast\" from becoming \"break everything\".",
    stat: "SLOs", src: "" },
];

export const SHIFTS = [
  { then: "Writing every YAML file by hand", now: "Reviewing, testing and guarding AI-generated config" },
  { then: "An ops team as the gate to production", now: "Self-service platforms with guardrails built in" },
  { then: "Security review at the end", now: "Signed builds, SBOMs and policy as code in every pipeline" },
  { then: "Big releases a few times a year", now: "Small, frequent, progressive rollouts with instant rollback" },
  { then: "Dashboards someone watches", now: "SLOs, error budgets and AI-assisted triage" },
  { then: "Servers you name and SSH into", now: "Clusters, GitOps and infrastructure you can rebuild from Git" },
];

export const HUMAN = [
  { title: "Fundamentals", text: "Linux, networking and Git don't go out of date. They're how you check whether AI output is right." },
  { title: "Judgment under pressure", text: "At 3 a.m. in an incident, someone decides: roll back, fail over, or hold. That's a human call." },
  { title: "System design", text: "Trade-offs between cost, speed, safety and complexity need context no prompt has." },
  { title: "Security thinking", text: "Least privilege, blast radius, supply chain. Attackers use AI too." },
  { title: "Collaboration", text: "DevOps was always culture first: shared ownership between dev, ops, security and business." },
];

export const MYTHS = [
  { myth: "\"DevOps is dead, it's all platform engineering now.\"", truth: "Platform engineering is how DevOps scales. Same principles, packaged as a product for other teams." },
  { myth: "\"AI will write the pipelines, so we won't need DevOps engineers.\"", truth: "AI drafts; someone owns the result in production. DORA found AI without a strong platform barely moves performance." },
  { myth: "\"It's just tools: learn Jenkins and you're done.\"", truth: "Tools change every few years. Flow, feedback, automation and ownership are what transfer." },
];

export const STACK = [
  { tier: "Foundation", color: "amber", items: [{ l: "Linux & shell", h: "/labs/linux" }, { l: "Networking", h: "/labs/linux-net" }, { l: "Git & GitHub", h: "/labs/git" }] },
  { tier: "Delivery", color: "pink", items: [{ l: "CI/CD with Actions", h: "/labs/github-actions" }, { l: "Docker", h: "/learn/docker-fundamentals" }, { l: "Kubernetes", h: "/learn/kubernetes-fundamentals" }] },
  { tier: "Platform", color: "violet", items: [{ l: "GitOps", h: "/learn/gitops-introduction" }, { l: "Advanced GitOps", h: "/learn/gitops-advanced" }, { l: "Free resources", h: "/resources" }] },
  { tier: "AI era", color: "cyan", items: [{ l: "AI in DevOps", h: "/learn/ai-in-devops" }, { l: "LLMOps", h: "/learn/llmops" }, { l: "Interview prep", h: "/interview" }] },
];

export const SOURCES = [
  { label: "DORA: 2025 State of AI-assisted Software Development", url: "https://dora.dev/dora-report-2025/" },
  { label: "Google: inside the 2025 DORA report", url: "https://blog.google/technology/developers/dora-report-2025/" },
  { label: "DORA: platform engineering capability", url: "https://dora.dev/capabilities/platform-engineering/" },
  { label: "CNCF Annual Cloud Native Survey 2025 (Jan 2026)", url: "https://www.cncf.io/reports/the-cncf-annual-survey-2025/" },
  { label: "Gartner: what is platform engineering", url: "https://www.gartner.com/en/articles/what-is-platform-engineering" },
  { label: "US BLS: software developers outlook", url: "https://www.bls.gov/ooh/computer-and-information-technology/software-developers.htm" },
  { label: "European Commission: CRA reporting", url: "https://digital-strategy.ec.europa.eu/en/policies/cra-reporting" },
];
