import type { Extra } from "@/data/curriculum";
import { ADO_PIPELINE, ADO_PLAIN } from "@/data/lessons/azure-devops";
import { ADO_WELL } from "@/data/lessons/azure-devops-well";
import { ARGO_PLAIN } from "@/data/lessons/argocd";
import { ARGO_DAY2, ARGO_SCALE } from "@/data/lessons/argocd-ops";

// Azure DevOps CI/CD fills its own module; the ArgoCD lessons open the GitOps module,
// ahead of the existing "Introduction to GitOps" and "Advanced GitOps Patterns".
export const EXTRA_ADO_ARGOCD: Extra = {
  "azure-devops": { after: [ADO_PLAIN, ADO_PIPELINE, ADO_WELL] },
  gitops: { before: [ARGO_PLAIN, ARGO_DAY2, ARGO_SCALE] },
};
