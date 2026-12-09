import type { Diagram } from "./kit";
import { D_BASICS } from "./basics";
import { D_GIT } from "./git";
import { D_LINUX } from "./linux";

export const D_GIT_LINUX: Record<string, Diagram> = { ...D_BASICS, ...D_GIT, ...D_LINUX };
