import { pageMeta } from "@/lib/seo";
import { LABS } from "@/lib/labs/labs";

export const metadata = pageMeta({
  title: `${LABS.length} free hands-on DevOps labs in your browser`,
  description: `Practise Linux, Git, Docker, Kubernetes, Terraform, Azure, Argo CD and more in ${LABS.length} story-driven labs: real commands in a safe simulated terminal, with a live diagram of what each one does.`,
  path: "/labs",
});

export default function LabsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
