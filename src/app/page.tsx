import HomePage from "@/components/home/HomePage";
import { LABS } from "@/lib/labs/labs";
import { TOOLS } from "@/lib/tools";
import { QUESTIONS } from "@/data/interview";
import { CATEGORIES } from "@/data/resources";

// Counts for the "everything in one place" row, worked out at build time so the
// home page doesn't ship the lab engines or tool code to the browser.
export default function Page() {
  const stats = {
    labs: LABS.length,
    missions: LABS.reduce((n, l) => n + l.missions.length, 0),
    tools: TOOLS.length,
    questions: QUESTIONS.length,
    resources: CATEGORIES.reduce((n, c) => n + c.items.length, 0),
  };
  return <HomePage stats={stats} />;
}
