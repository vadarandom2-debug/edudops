import type { Diagram } from "./kit";
import { D_AZURE_DEVOPS } from "./azure-devops";
import { D_ARGOCD } from "./argocd";

export const D_ADO_ARGOCD: Record<string, Diagram> = { ...D_AZURE_DEVOPS, ...D_ARGOCD };
