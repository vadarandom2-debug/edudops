import type { Extra } from "@/data/curriculum";
import { AI_DEVOPS_PLAIN } from "@/data/lessons/ai-devops-intro";
import { AZURE_OPENAI_PIPELINE } from "@/data/lessons/ai-devops-build";
import { CAPSTONE_ROCKET_PIZZA } from "@/data/lessons/ai-devops-capstone";

// Module 09 · AI DevOps: a plain-English opener first, then the build lesson and the capstone last.
export const EXTRA_AI_DEVOPS: Extra = {
  "ai-devops": { before: [AI_DEVOPS_PLAIN], after: [AZURE_OPENAI_PIPELINE, CAPSTONE_ROCKET_PIZZA] },
};
