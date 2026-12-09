import type { Extra } from "@/data/curriculum";
import { GIT_BRANCHES_UNDO, GIT_SAVE_POINTS } from "./git-plain";
import { GITHUB_TEAMWORK } from "./git-github";
import { LINUX_ORGANISED } from "./linux-plain";
import { LINUX_TOOLBOX } from "./linux-toolbox";
import { LINUX_SCRIPTING } from "./linux-scripting";

// Git & Linux plain-English lessons (covering the course PDF's Modules 01 and 02).
export const EXTRA_GIT_LINUX: Extra = {
  "git-github": { before: [GIT_SAVE_POINTS, GIT_BRANCHES_UNDO], after: [GITHUB_TEAMWORK] },
  "linux-devops": { before: [LINUX_ORGANISED], after: [LINUX_TOOLBOX, LINUX_SCRIPTING] },
};
