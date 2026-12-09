"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Globe, Lock } from "lucide-react";
import ToolRunner from "./ToolRunner";
import { CatIcon } from "./CatIcon";
import { TOOL_CATS, TOOLS, toolById } from "@/lib/tools";

export default function ToolPage({ id }: { id: string }) {
  const tool = toolById(id)!;
  const cat = TOOL_CATS.find((c) => c.id === tool.cat)!;
  const related = TOOLS.filter((t) => t.cat === tool.cat && t.id !== tool.id).slice(0, 6);
  const online = tool.id === "dns-lookup";

  return (
    <section className="tl-page">
      <div className="container">
        <nav className="tl-crumbs" aria-label="Breadcrumb">
          <Link href="/tools"><ArrowLeft size={14} /> All tools</Link>
          <span>/</span>
          <Link href={`/tools#${cat.id}`}>{cat.label}</Link>
        </nav>
        <header className="tl-head">
          <span className="tl-head-icon"><CatIcon icon={cat.icon} size={24} /></span>
          <div>
            <h1>{tool.name}</h1>
            <p>{tool.blurb}</p>
            <span className={`tl-privacy ${online ? "net" : ""}`}>
              {online ? <><Globe size={13} /> Asks Cloudflare&apos;s public DNS (1.1.1.1)</> : <><Lock size={13} /> Runs in your browser: nothing you type is uploaded</>}
            </span>
          </div>
        </header>

        <ToolRunner key={tool.id} tool={tool} />

        {related.length > 0 && (
          <div className="tl-related">
            <h2>More {cat.label.toLowerCase()} tools</h2>
            <div className="tl-grid">
              {related.map((t) => (
                <Link key={t.id} href={`/tools/${t.id}`} className="card card-hover tl-card">
                  <h3>{t.name} <ArrowRight size={15} /></h3>
                  <p>{t.blurb}</p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
