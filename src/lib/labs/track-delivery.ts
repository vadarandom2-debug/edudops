import type { AnyLab } from "./labs";
import { pipelinesLab } from "./ado-lab";
import { argoLab } from "./argo-lab";

// Delivery track: Azure Pipelines → ArgoCD GitOps.
export const DELIVERY_LABS: AnyLab[] = [pipelinesLab, argoLab];
