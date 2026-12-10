import { pageMeta } from "@/lib/seo";
import { CATEGORIES } from "@/data/resources";

const total = CATEGORIES.reduce((n, c) => n + c.items.length, 0);
const free = CATEGORIES.reduce((n, c) => n + c.items.filter((i) => i.cost === "free").length, 0);

export const metadata = pageMeta({
  title: "Best DevOps learning resources: books, courses, docs and certs",
  description: `${total} hand-picked DevOps books, labs, docs, videos and certifications, ${free} of them completely free. Every link checked, with the best starting points marked.`,
  path: "/resources",
});

export default function ResourcesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
