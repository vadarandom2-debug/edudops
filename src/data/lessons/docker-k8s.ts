import type { Extra } from "@/data/curriculum";
import { DOCKER_BETTER_IMAGES, DOCKER_UNDER_HOOD } from "@/data/lessons/docker-deep";
import { DOCKER_DATA_NET } from "@/data/lessons/docker-compose";
import { K8S_ARCHITECTURE, K8S_WORKLOADS } from "@/data/lessons/k8s-core";
import { K8S_HEALTHY, K8S_HELM_AKS } from "@/data/lessons/k8s-ops";

// Docker (PDF Module 03) and Kubernetes (PDF Module 04) deep dives, after each module's core episodes.
export const EXTRA_DOCKER_K8S: Extra = {
  containers: { after: [DOCKER_UNDER_HOOD, DOCKER_BETTER_IMAGES, DOCKER_DATA_NET] },
  kubernetes: { after: [K8S_ARCHITECTURE, K8S_WORKLOADS, K8S_HEALTHY, K8S_HELM_AKS] },
};
