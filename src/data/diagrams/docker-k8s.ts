import type { Diagram } from "./kit";
import { D_DELIVERY, D_DOCKER } from "./docker";
import { D_K8S } from "./k8s";

export const D_DOCKER_K8S: Record<string, Diagram> = { ...D_DELIVERY, ...D_DOCKER, ...D_K8S };
