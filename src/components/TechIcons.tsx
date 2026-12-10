// Real tech icons from TechIcons.dev (originally hosted at icon.icepanel.io)
// Attribution: https://techicons.dev · CC-BY license
// Served from edudops.com itself (public/tech-icons), so visitors' browsers never contact a third party.

const CDN = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/tech-icons`;

export type TechIcon = {
  src: string;
  alt: string;
  color: string;
  bg: string;
  invert?: boolean;
};

// All confirmed URLs from techicons.dev
export const TECH_ICONS: Record<string, TechIcon> = {
  bash: {
    src: `${CDN}/Bash.png`,
    alt: "Bash",
    color: "#4EAA25",
    bg: "rgba(78,170,37,0.1)",
    invert: true,
  },
  git: {
    src: `${CDN}/Git.svg`,
    alt: "Git",
    color: "#F05032",
    bg: "rgba(240,80,50,0.1)",
  },
  github: {
    src: `${CDN}/GitHub.png`,
    alt: "GitHub",
    color: "#e2e8f0",
    bg: "rgba(255,255,255,0.08)",
    invert: true,
  },
  linux: {
    src: `${CDN}/Linux.png`,
    alt: "Linux",
    color: "#FFB800",
    bg: "rgba(255,184,0,0.1)",
  },
  "github-actions": {
    src: `${CDN}/GitHub-Actions.svg`,
    alt: "GitHub Actions",
    color: "#2088FF",
    bg: "rgba(32,136,255,0.1)",
  },
  docker: {
    src: `${CDN}/Docker.svg`,
    alt: "Docker",
    color: "#2496ED",
    bg: "rgba(36,150,237,0.1)",
  },
  kubernetes: {
    src: `${CDN}/Kubernetes.svg`,
    alt: "Kubernetes",
    color: "#326CE5",
    bg: "rgba(50,108,229,0.1)",
  },
  argocd: {
    src: `${CDN}/Argo-CD.svg`,
    alt: "Argo CD",
    color: "#EF7B4D",
    bg: "rgba(239,123,77,0.1)",
  },
  prometheus: {
    src: `${CDN}/Prometheus.svg`,
    alt: "Prometheus",
    color: "#E6522C",
    bg: "rgba(230,82,44,0.1)",
  },
  grafana: {
    src: `${CDN}/Grafana.svg`,
    alt: "Grafana",
    color: "#F46800",
    bg: "rgba(244,104,0,0.1)",
  },
  python: {
    src: `${CDN}/Python.svg`,
    alt: "Python",
    color: "#3776AB",
    bg: "rgba(55,118,171,0.1)",
  },
  azure: {
    src: `${CDN}/Azure.svg`,
    alt: "Azure",
    color: "#0078D4",
    bg: "rgba(0,120,212,0.1)",
  },
  "azure-devops": {
    src: `${CDN}/Azure-Devops.svg`,
    alt: "Azure DevOps",
    color: "#0078D4",
    bg: "rgba(0,120,212,0.1)",
  },
  terraform: {
    src: `${CDN}/HashiCorp-Terraform.svg`,
    alt: "Terraform",
    color: "#7B42BC",
    bg: "rgba(123,66,188,0.1)",
  },
  ansible: {
    src: `${CDN}/Ansible.png`,
    alt: "Ansible",
    color: "#EE0000",
    bg: "rgba(238,0,0,0.1)",
  },
};

// Map each curriculum section to its primary tech icon
export const SECTION_ICON_MAP: Record<string, keyof typeof TECH_ICONS> = {
  "devops-foundations": "bash",
  "git-github":         "git",
  "linux-devops":       "linux",
  "cicd-pipelines":     "github-actions",
  "containers":         "docker",
  "kubernetes":         "kubernetes",
  "terraform":          "terraform",
  "azure":              "azure",
  "azure-devops":       "azure-devops",
  "gitops":             "argocd",
  "observability":      "grafana",
  "ai-devops":          "python",
};

type Props = { name: keyof typeof TECH_ICONS; size?: number; style?: React.CSSProperties };

export default function TechIcon({ name, size = 24, style }: Props) {
  const icon = TECH_ICONS[name];
  if (!icon) return null;
  return (
    <img
      src={icon.src}
      alt={`${icon.alt} icon`}
      width={size}
      height={size}
      className={icon.invert ? "icon-invert" : undefined}
      style={{ objectFit: "contain", ...style }}
    />
  );
}
