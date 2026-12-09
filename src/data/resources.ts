// Curated DevOps resources. Every link checked on 2026-12-07.
export type Kind = "Course" | "Lab" | "Book" | "Docs" | "Video" | "Repo" | "Cert" | "Guide" | "Tool";
export type Cost = "free" | "freemium" | "paid";
export type Resource = { title: string; url: string; kind: Kind; cost: Cost; why: string; pick?: boolean };
export type Category = { id: string; label: string; icon: string; blurb: string; items: Resource[] };

export const CATEGORIES: Category[] = [
  { id: "start", label: "Roadmaps", icon: "map", blurb: "Know the whole map before you pick a road.", items: [
    { title: "roadmap.sh: DevOps", url: "https://roadmap.sh/devops", kind: "Guide", cost: "free", pick: true, why: "The community roadmap everyone links to. Use it as a checklist, not a to-do list." },
    { title: "90DaysOfDevOps", url: "https://github.com/MichaelCade/90DaysOfDevOps", kind: "Repo", cost: "free", why: "A free day-by-day curriculum from Linux to Kubernetes, written in public by the community." },
    { title: "DevOps Exercises", url: "https://github.com/bregman-arie/devops-exercises", kind: "Repo", cost: "free", why: "Thousands of interview-style questions and exercises with answers. Great for self-testing." },
    { title: "The Twelve-Factor App", url: "https://12factor.net", kind: "Guide", cost: "free", why: "Twelve short rules for building cloud-ready services. Interviewers still quote it." },
  ] },
  { id: "linux", label: "Linux & shell", icon: "linux", blurb: "Everything else runs on top of this.", items: [
    { title: "OverTheWire: Bandit", url: "https://overthewire.org/wargames/bandit/", kind: "Lab", cost: "free", pick: true, why: "A real SSH wargame. Each level teaches one command or concept, and it's genuinely fun." },
    { title: "Linux Journey", url: "https://labex.io/linuxjourney", kind: "Course", cost: "free", why: "Bite-sized lessons from the command line to the kernel. Now hosted by LabEx, no account needed." },
    { title: "The Linux Command Line (book)", url: "https://linuxcommand.org/tlcl.php", kind: "Book", cost: "free", why: "William Shotts' classic, free to download. Read it cover to cover once." },
    { title: "explainshell", url: "https://explainshell.com", kind: "Tool", cost: "free", why: "Paste any command and see what every flag does, straight from the man pages." },
    { title: "ShellCheck", url: "https://www.shellcheck.net", kind: "Tool", cost: "free", why: "Finds bugs in your bash scripts before production does. Add it to CI." },
  ] },
  { id: "network", label: "Networking", icon: "net", blurb: "DNS, TCP, TLS, HTTP: where most outages hide.", items: [
    { title: "Cloudflare Learning Center", url: "https://www.cloudflare.com/learning/", kind: "Guide", cost: "free", pick: true, why: "Clear explainers on DNS, CDNs, TLS, load balancing and DDoS, with diagrams." },
    { title: "High Performance Browser Networking", url: "https://hpbn.co", kind: "Book", cost: "free", why: "Ilya Grigorik's free book on TCP, UDP, TLS and HTTP/2. Deep but readable." },
    { title: "Mess With DNS", url: "https://messwithdns.net", kind: "Lab", cost: "free", why: "Julia Evans' playground: get a real subdomain and break DNS records safely." },
  ] },
  { id: "git", label: "Git & GitHub", icon: "git", blurb: "Version control, collaboration and automation.", items: [
    { title: "Learn Git Branching", url: "https://learngitbranching.js.org", kind: "Lab", cost: "free", pick: true, why: "A visual, interactive game for branching, rebasing and cherry-picking." },
    { title: "Pro Git (book)", url: "https://git-scm.com/book/en/v2", kind: "Book", cost: "free", why: "The official Git book. Chapters 2, 3 and 7 cover 90% of daily work." },
    { title: "GitHub Skills", url: "https://skills.github.com", kind: "Course", cost: "free", why: "Free courses that run inside your own repo, guided by GitHub Actions." },
    { title: "Oh Shit, Git!?!", url: "https://ohshitgit.com", kind: "Guide", cost: "free", why: "Simple fixes for the Git messes everyone makes." },
  ] },
  { id: "cicd", label: "CI/CD", icon: "github-actions", blurb: "From merged PR to production, safely.", items: [
    { title: "GitHub Actions docs", url: "https://docs.github.com/en/actions", kind: "Docs", cost: "free", pick: true, why: "Workflows, OIDC to cloud, reusable workflows and security hardening." },
    { title: "GitLab CI/CD docs", url: "https://docs.gitlab.com/ci/", kind: "Docs", cost: "free", why: "If your company runs GitLab: pipelines, environments and review apps." },
    { title: "Continuous Integration (Martin Fowler)", url: "https://martinfowler.com/articles/continuousIntegration.html", kind: "Guide", cost: "free", why: "The definitive essay on what CI actually means. Most teams don't do it." },
    { title: "Modern Software Engineering (YouTube)", url: "https://www.youtube.com/c/ContinuousDelivery", kind: "Video", cost: "free", why: "Dave Farley on deployment pipelines, trunk-based development and testing." },
  ] },
  { id: "k8s", label: "Containers & Kubernetes", icon: "kubernetes", blurb: "Package once, run anywhere, self-heal.", items: [
    { title: "Docker: Get started", url: "https://docs.docker.com/get-started/", kind: "Docs", cost: "free", why: "The official path through images, containers, volumes and Compose." },
    { title: "Kubernetes tutorials", url: "https://kubernetes.io/docs/tutorials/", kind: "Docs", cost: "free", pick: true, why: "Official hands-on tutorials. The docs are also allowed in the CKA exam, so learn to navigate them." },
    { title: "iximiuz Labs", url: "https://labs.iximiuz.com", kind: "Lab", cost: "freemium", why: "Browser playgrounds and challenges for containers, Kubernetes and networking. Free daily runtime." },
    { title: "Killercoda", url: "https://killercoda.com", kind: "Lab", cost: "freemium", why: "Free interactive Linux and Kubernetes scenarios, including CKA/CKAD practice." },
    { title: "Kubernetes The Hard Way", url: "https://github.com/kelseyhightower/kubernetes-the-hard-way", kind: "Repo", cost: "free", why: "Bootstrap a cluster by hand to really understand every component." },
    { title: "Argo CD docs", url: "https://argo-cd.readthedocs.io", kind: "Docs", cost: "free", why: "The most popular GitOps controller: Git as the source of truth for clusters." },
  ] },
  { id: "iac", label: "IaC & cloud", icon: "terraform", blurb: "Infrastructure you can review, version and rebuild.", items: [
    { title: "Terraform tutorials", url: "https://developer.hashicorp.com/terraform/tutorials", kind: "Course", cost: "free", pick: true, why: "Official tracks for AWS, Azure and GCP, plus prep for the Associate exam." },
    { title: "Ansible docs", url: "https://docs.ansible.com", kind: "Docs", cost: "free", why: "Agentless configuration management. Start with the getting-started guide." },
    { title: "AWS Free Tier", url: "https://aws.amazon.com/free/", kind: "Lab", cost: "freemium", why: "New accounts get credits to practise on real cloud. Set a budget alarm on day one." },
    { title: "AWS Well-Architected", url: "https://aws.amazon.com/architecture/well-architected/", kind: "Guide", cost: "free", why: "Six pillars for designing reliable, secure, cost-aware systems. Gold for system design rounds." },
  ] },
  { id: "sre", label: "Observability & SRE", icon: "prometheus", blurb: "Know it's broken before users tell you.", items: [
    { title: "Google SRE books", url: "https://sre.google/books/", kind: "Book", cost: "free", pick: true, why: "Site Reliability Engineering and The SRE Workbook, free online. SLOs, toil, incidents." },
    { title: "Prometheus docs", url: "https://prometheus.io/docs/introduction/overview/", kind: "Docs", cost: "free", why: "Metrics, PromQL and alerting: the open-source standard." },
    { title: "OpenTelemetry docs", url: "https://opentelemetry.io/docs/", kind: "Docs", cost: "free", why: "Vendor-neutral traces, metrics and logs. Where observability is heading." },
    { title: "DORA research", url: "https://dora.dev", kind: "Guide", cost: "free", why: "The research behind the four key metrics. The 2025 report focuses on AI-assisted delivery." },
  ] },
  { id: "security", label: "DevSecOps", icon: "shield", blurb: "Security as part of the pipeline, not a gate at the end.", items: [
    { title: "OWASP Cheat Sheet Series", url: "https://cheatsheetseries.owasp.org", kind: "Guide", cost: "free", pick: true, why: "Short, practical guides: secrets, Docker, Kubernetes, CI/CD security." },
    { title: "SLSA", url: "https://slsa.dev", kind: "Guide", cost: "free", why: "A framework for supply-chain integrity: provenance, signed builds, levels." },
    { title: "Trivy", url: "https://trivy.dev", kind: "Tool", cost: "free", why: "One scanner for images, IaC, repos and SBOMs. Easy to drop into CI." },
  ] },
  { id: "video", label: "Video & community", icon: "video", blurb: "When you'd rather watch than read.", items: [
    { title: "TechWorld with Nana", url: "https://www.youtube.com/@TechWorldwithNana", kind: "Video", cost: "free", pick: true, why: "Very clear visual explainers on Docker, Kubernetes, Terraform and CI/CD." },
    { title: "KodeKloud", url: "https://kodekloud.com", kind: "Course", cost: "freemium", why: "Courses with built-in labs. Free tier available; paid plans for cert prep." },
    { title: "CNCF Landscape", url: "https://landscape.cncf.io", kind: "Tool", cost: "free", why: "The map of every cloud-native project. Useful to see what fits where." },
  ] },
  { id: "certs", label: "Certifications", icon: "award", blurb: "Optional, but they open doors, especially early on.", items: [
    { title: "CKA: Certified Kubernetes Administrator", url: "https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/", kind: "Cert", cost: "paid", pick: true, why: "Hands-on, performance-based exam. Troubleshooting is the biggest domain." },
    { title: "CKAD: Kubernetes Application Developer", url: "https://training.linuxfoundation.org/certification/certified-kubernetes-application-developer-ckad/", kind: "Cert", cost: "paid", why: "For people who deploy apps onto Kubernetes rather than run clusters." },
    { title: "HashiCorp Terraform Associate", url: "https://developer.hashicorp.com/certifications/terraform-associate", kind: "Cert", cost: "paid", why: "Entry-level IaC cert, about one hour. The current exam is version 004." },
    { title: "AWS DevOps Engineer – Professional", url: "https://aws.amazon.com/certification/certified-devops-engineer-professional/", kind: "Cert", cost: "paid", why: "Advanced AWS CI/CD, monitoring and automation. Take an Associate cert first." },
    { title: "Microsoft AZ-400: DevOps Engineer Expert", url: "https://learn.microsoft.com/en-us/credentials/certifications/devops-engineer/", kind: "Cert", cost: "paid", why: "Azure DevOps and GitHub pipelines, for Azure-heavy companies." },
  ] },
];
