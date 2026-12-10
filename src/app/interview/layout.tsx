import { pageMeta } from "@/lib/seo";
import { QUESTIONS, TOPICS } from "@/data/interview";

export const metadata = pageMeta({
  title: `${QUESTIONS.length} DevOps interview questions with answers`,
  description: `${QUESTIONS.length} real DevOps interview questions across ${TOPICS.length} topics, from Linux and Git to Kubernetes and Terraform. Each shows what the interviewer is testing, a strong answer outline and the common trap.`,
  path: "/interview",
});

export default function InterviewLayout({ children }: { children: React.ReactNode }) {
  return children;
}
