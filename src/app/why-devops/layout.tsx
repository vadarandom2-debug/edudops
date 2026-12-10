import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Why learn DevOps in the age of AI?",
  description: "AI writes more code than ever, but getting it to production safely, quickly and legally is the bottleneck. Why DevOps skills matter more in 2027, not less.",
  path: "/why-devops",
  type: "article",
});

export default function WhyDevopsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
