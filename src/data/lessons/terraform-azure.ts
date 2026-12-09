import type { Extra } from "@/data/curriculum";
import { TF_PLAIN } from "@/data/lessons/terraform";
import { TF_STATE } from "@/data/lessons/terraform-state";
import { TF_BUILD } from "@/data/lessons/terraform-build";
import { AZURE_PLAIN, AZURE_SERVICES } from "@/data/lessons/azure";
import { AZURE_OPS } from "@/data/lessons/azure-ops";

// Terraform & IaC (PDF module 05) and Azure Cloud (PDF module 06).
export const EXTRA_TERRAFORM_AZURE: Extra = {
  terraform: { after: [TF_PLAIN, TF_STATE, TF_BUILD] },
  azure: { after: [AZURE_PLAIN, AZURE_SERVICES, AZURE_OPS] },
};
