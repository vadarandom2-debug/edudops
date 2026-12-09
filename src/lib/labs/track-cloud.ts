import type { AnyLab } from "./labs";
import { terraformLab } from "./tf-lab";
import { azureLab } from "./az-lab";

// Cloud & IaC track: Terraform, then the Azure CLI.
export const CLOUD_LABS: AnyLab[] = [terraformLab, azureLab];
