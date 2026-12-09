import { Suspense } from "react";
import ArticleView from "@/components/ArticleView";
import { getAllArticles } from "@/data/curriculum";

export function generateStaticParams() {
  return getAllArticles().map((a) => ({ slug: a.slug }));
}

type Params = Promise<{ slug: string }>;

// Reading `params` happens inside <Suspense>, so the page shell can render
// instantly on navigation while the article slug resolves.
async function Article({ params }: { params: Params }) {
  const { slug } = await params;
  return <ArticleView slug={slug} />;
}

export default function ArticlePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<div aria-busy="true" style={{ minHeight: "100vh" }} />}>
      <Article params={params} />
    </Suspense>
  );
}
