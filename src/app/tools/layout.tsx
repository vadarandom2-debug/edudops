import { pageMeta } from "@/lib/seo";
import { TOOLS } from "@/lib/tools";

export const metadata = pageMeta({
  title: `${TOOLS.length} free DevOps tools: cron, base64, subnets, JWT, YAML`,
  description: `${TOOLS.length} free online DevOps tools: decode a Kubernetes Secret, check a cron schedule, split a subnet, read a JWT, turn YAML into JSON. They run in your browser, so nothing you paste is uploaded.`,
  path: "/tools",
});

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
