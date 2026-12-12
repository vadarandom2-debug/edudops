import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Admin",
  description: "EduDops admin: who has signed up.",
  path: "/admin",
  noindex: true,
});

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
