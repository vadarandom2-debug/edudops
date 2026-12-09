import type { AnyLab } from "./labs";
import { dockerLab } from "./docker-lab";
import { k8sLab } from "./k8s-lab";

// Containers track: images → containers → clusters.
export const CONTAINER_LABS: AnyLab[] = [dockerLab, k8sLab];
