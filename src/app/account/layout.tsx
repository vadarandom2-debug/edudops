import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Your account",
  description: "Your EduDops account: progress, XP and account deletion.",
  path: "/account",
  noindex: true,
});

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return children;
}
