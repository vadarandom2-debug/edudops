import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Launching soon",
  description: "Lessons, hands-on labs, free tools and interview prep, from your first Linux command to Kubernetes and AI-powered ops. Launching 12 December 2026, 6:30 PM IST.",
  path: "/coming-soon",
  noindex: true,
});

export default function ComingSoonLayout({ children }: { children: React.ReactNode }) {
  return children;
}
