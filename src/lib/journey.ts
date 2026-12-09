export const SECTION_COLORS = ["var(--amber)", "var(--pink)", "var(--violet)", "var(--cyan)"];

export function sectionColor(index: number): string {
  return SECTION_COLORS[index % SECTION_COLORS.length];
}

export function commitHash(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

export const STAGES = [
  { id: "devops", label: "stage/01-devops", title: "DevOps", sections: ["devops-foundations", "git-github", "linux-devops", "cicd-pipelines", "containers"] },
  { id: "gitops", label: "stage/02-cloud-gitops", title: "Cloud & GitOps", sections: ["kubernetes", "terraform", "azure", "azure-devops", "gitops"] },
  { id: "ai", label: "stage/03-ai-ops", title: "AI-Powered DevOps", sections: ["observability", "ai-devops"] },
] as const;

export const RANKS = [
  { name: "Intern", xp: 0 },
  { name: "Junior", xp: 100 },
  { name: "Engineer", xp: 300 },
  { name: "Senior", xp: 600 },
  { name: "Staff", xp: 900 },
  { name: "Architect", xp: 1250 },
] as const;

export function rankFor(xp: number) {
  let idx = 0;
  RANKS.forEach((r, i) => { if (xp >= r.xp) idx = i; });
  const next = RANKS[idx + 1];
  return { idx, rank: RANKS[idx], next, toNext: next ? next.xp - xp : 0 };
}
