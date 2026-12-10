import { Suspense } from "react";
import type { Metadata } from "next";
import ArticleView from "@/components/ArticleView";
import JsonLd from "@/components/site/JsonLd";
import { getAllArticles, getArticleBySlug, getSectionByArticleSlug } from "@/data/curriculum";
import { ORGANIZATION, SITE, canonicalPath, clip, pageMeta } from "@/lib/seo";

export function generateStaticParams() {
  return getAllArticles().map((a) => ({ slug: a.slug }));
}

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const a = getArticleBySlug(slug);
  if (!a) return {};
  return pageMeta({ title: a.title, description: clip(a.description), path: `/learn/${a.slug}`, type: "article" });
}

// Tells search engines this page is a free lesson from EduDops, and where it sits on the site.
function LessonData({ slug }: { slug: string }) {
  const a = getArticleBySlug(slug);
  if (!a) return null;
  const section = getSectionByArticleSlug(slug);
  const url = `${SITE}${canonicalPath(`/learn/${a.slug}`)}`;
  return (
    <JsonLd data={{
      "@graph": [
        {
          "@type": "Course",
          "@id": `${url}#course`,
          name: a.title,
          description: a.description,
          url,
          provider: ORGANIZATION,
          isAccessibleForFree: true,
          inLanguage: "en",
          timeRequired: `PT${a.readTime}M`,
          ...(section && { isPartOf: { "@type": "Course", name: section.title, provider: ORGANIZATION } }),
          keywords: a.tags.join(", "),
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "EduDops", item: `${SITE}/` },
            { "@type": "ListItem", position: 2, name: a.title, item: url },
          ],
        },
      ],
    }} />
  );
}

// Reading `params` happens inside <Suspense>, so the page shell can render
// instantly on navigation while the article slug resolves.
async function Article({ params }: { params: Params }) {
  const { slug } = await params;
  return (
    <>
      <LessonData slug={slug} />
      <ArticleView slug={slug} />
    </>
  );
}

export default function ArticlePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<div aria-busy="true" style={{ minHeight: "100vh" }} />}>
      <Article params={params} />
    </Suspense>
  );
}
