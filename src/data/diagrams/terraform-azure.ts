import type { Diagram } from "./kit";
import { D_TERRAFORM } from "./terraform";
import { D_AZURE } from "./azure";

// Terraform & IaC + Azure Cloud diagrams.
export const D_TERRAFORM_AZURE: Record<string, Diagram> = { ...D_TERRAFORM, ...D_AZURE };
