import { linuxLab } from "./linux-lab";
import { linuxAdminLab } from "./linux-admin-lab";
import { netLab } from "./net-lab";
import { gitLab } from "./git-lab";
import { githubLab } from "./github-lab";
import { ossLab } from "./oss-lab";
import { actionsLab } from "./actions-lab";
import type { Lab } from "./types";
import { CONTAINER_LABS } from "./track-containers";
import { CLOUD_LABS } from "./track-cloud";
import { DELIVERY_LABS } from "./track-delivery";
import { OBS_LABS } from "./track-obs";
import { AI_LABS } from "./track-ai";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyLab = Lab<any>;
export const LABS: AnyLab[] = [
  linuxLab, linuxAdminLab, netLab, gitLab, githubLab, ossLab, actionsLab,
  ...CONTAINER_LABS, ...CLOUD_LABS, ...DELIVERY_LABS, ...OBS_LABS, ...AI_LABS,
];
export const getLab = (id: string) => LABS.find((l) => l.id === id);
export const labXp = (lab: AnyLab) => lab.missions.reduce((s, m) => s + m.xp, 0);
