import HomePage from "@/components/home/HomePage";
import JsonLd from "@/components/site/JsonLd";
import { LABS } from "@/lib/labs/labs";
import { TOOLS } from "@/lib/tools";
import { QUESTIONS } from "@/data/interview";
import { CATEGORIES } from "@/data/resources";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, ORGANIZATION, SITE, SITE_NAME, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ title: DEFAULT_TITLE, absoluteTitle: true, description: DEFAULT_DESCRIPTION, path: "/" });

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
  return (
    <>
      <JsonLd data={{
        "@graph": [
          ORGANIZATION,
          { "@type": "WebSite", "@id": `${SITE}/#site`, name: SITE_NAME, url: `${SITE}/`, description: DEFAULT_DESCRIPTION, inLanguage: "en", publisher: { "@id": ORGANIZATION["@id"] } },
        ],
      }} />
      <HomePage stats={stats} />
    </>
  );
}
