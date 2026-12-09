import { Suspense } from "react";
import { notFound } from "next/navigation";
import LabView from "@/components/labs/LabView";
import { LABS } from "@/lib/labs/labs";

export function generateStaticParams() {
  return LABS.map((l) => ({ lab: l.id }));
}

type Params = Promise<{ lab: string }>;

// Reading `params` happens inside <Suspense>, so the page shell can render
// instantly on navigation while the lab id resolves.
async function Lab({ params }: { params: Params }) {
  const { lab } = await params;
  if (!LABS.some((l) => l.id === lab)) notFound();
  return <LabView id={lab} />;
}

export default function LabPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<div className="lab-loading" aria-busy="true" style={{ minHeight: "100vh" }} />}>
      <Lab params={params} />
    </Suspense>
  );
}
