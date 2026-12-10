import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ToolPage from "@/components/tools/ToolPage";
import { TOOLS } from "@/lib/tools";
import { clip, pageMeta } from "@/lib/seo";
import "../tools.css";

export function generateStaticParams() {
  return TOOLS.map((t) => ({ tool: t.id }));
}

type Params = Promise<{ tool: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { tool } = await params;
  const t = TOOLS.find((x) => x.id === tool);
  if (!t) return {};
  return pageMeta({ title: `${t.name}: free online DevOps tool`, description: clip(t.blurb), path: `/tools/${t.id}` });
}

// Reading `params` happens inside <Suspense>, so the shell renders at once while the tool id resolves.
async function Tool({ params }: { params: Params }) {
  const { tool } = await params;
  if (!TOOLS.some((t) => t.id === tool)) notFound();
  return <ToolPage id={tool} />;
}

export default function ToolRoute({ params }: { params: Params }) {
  return (
    <Suspense fallback={<div aria-busy="true" style={{ minHeight: "100vh" }} />}>
      <Tool params={params} />
    </Suspense>
  );
}
