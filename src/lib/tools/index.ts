import { DATA_TOOLS } from "./data";
import { ENCODE_TOOLS } from "./encode";
import { SECURITY_TOOLS } from "./security";
import { TEXT_TOOLS } from "./text";
import { DEVOPS_TOOLS } from "./devops";
import { TIME_TOOLS } from "./time";
import { K8S_DOCTOR } from "./doctor-k8s";
import { DOCKER_DOCTOR } from "./doctor-docker";
import { PIPELINE_CONVERTER } from "./pipelines";
import { GIT_RESCUE } from "./git-rescue";
import { RUN_TO_COMPOSE } from "./compose";
import type { CatId, Tool } from "./types";

export const TOOL_CATS: { id: CatId; label: string; blurb: string; icon: string }[] = [
  { id: "review", label: "Check & Fix", blurb: "Find what would break in production, with the fix and the lesson", icon: "doctor" },
  { id: "devops", label: "DevOps", blurb: "Cron, subnets, chmod, Kubernetes, DNS, ports and SLAs", icon: "server" },
  { id: "data", label: "Data & Config", blurb: "JSON, YAML, CSV and XML: format, convert, compare", icon: "braces" },
  { id: "security", label: "Security", blurb: "Hashes, JWTs, passwords, secrets and UUIDs", icon: "shield" },
  { id: "encode", label: "Encode & Web", blurb: "Base64, URLs, HTML entities and number bases", icon: "binary" },
  { id: "text", label: "Text", blurb: "Count, diff, sort, dedupe, regex and clean up", icon: "text" },
  { id: "time", label: "Time & Units", blurb: "Epochs, time zones, data sizes and transfer times", icon: "clock" },
];

export const TOOLS: Tool[] = TOOL_CATS.flatMap((c) =>
  [K8S_DOCTOR, DOCKER_DOCTOR, PIPELINE_CONVERTER, RUN_TO_COMPOSE, GIT_RESCUE, ...DEVOPS_TOOLS, ...DATA_TOOLS, ...SECURITY_TOOLS, ...ENCODE_TOOLS, ...TEXT_TOOLS, ...TIME_TOOLS].filter((t) => t.cat === c.id));

/** shown first on the hub */
export const POPULAR = ["k8s-doctor", "dockerfile-doctor", "pipeline-converter", "git-rescue", "docker-run-to-compose", "cron-explainer", "yaml-to-json", "json-formatter"];

/** the tools that review and teach, shown with a highlight */
export const STANDOUT = new Set(["k8s-doctor", "dockerfile-doctor", "pipeline-converter", "git-rescue", "docker-run-to-compose"]);

export const toolById = (id: string) => TOOLS.find((t) => t.id === id);
