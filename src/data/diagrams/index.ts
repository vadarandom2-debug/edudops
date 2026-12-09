import type { Diagram } from "./kit";
import { D_FOUNDATIONS } from "./foundations";
import { D_GIT_LINUX } from "./git-linux";
import { D_DOCKER_K8S } from "./docker-k8s";
import { D_TERRAFORM_AZURE } from "./terraform-azure";
import { D_ADO_ARGOCD } from "./ado-argocd";
import { D_AI_DEVOPS } from "./ai-devops";
import { D_OBSERVABILITY } from "./observability";

/** Every lesson diagram, by name. Lessons embed one with a line: [[diagram:name]] */
export const DIAGRAMS: Record<string, Diagram> = {
  ...D_FOUNDATIONS,
  ...D_GIT_LINUX,
  ...D_DOCKER_K8S,
  ...D_TERRAFORM_AZURE,
  ...D_ADO_ARGOCD,
  ...D_AI_DEVOPS,
  ...D_OBSERVABILITY,
};
