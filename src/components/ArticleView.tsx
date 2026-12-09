"use client";

import { useEffect, useRef, useState } from "react";
import "@/app/article.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Check, CheckCircle2, ChevronRight, Circle, Clock, Zap } from "lucide-react";
import { CURRICULUM, getAllArticles, getArticleBySlug, getSectionByArticleSlug } from "@/data/curriculum";
import { markArticleComplete, openAuth } from "@/lib/auth";
import { useUser } from "@/lib/useUser";
import TechIcon, { SECTION_ICON_MAP } from "@/components/TechIcons";
import Ring from "@/components/Ring";
import { commitHash, sectionColor } from "@/lib/journey";
import { DIAGRAMS } from "@/data/diagrams";

function renderDiagram(name: string): string {
  const d = DIAGRAMS[name];
  if (!d) return `<!-- missing diagram: ${name} -->`;
  return `<figure class="dgm"><figcaption><span class="dgm-kicker">Picture it</span><span class="dgm-title">${d.title}</span></figcaption><div class="dgm-scroll">${d.svg}</div>${d.caption ? `<p class="dgm-cap">${d.caption}</p>` : ""}</figure>`;
}

// Links written inside lesson text are plain <a> tags, so they need the site's
// base path (e.g. /edudops on GitHub Pages) added by hand. Empty in local dev.
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function renderMarkdown(md: string): string {
  // Diagrams are hand-drawn SVG (src/data/diagrams); stash them so no markdown rule touches the SVG.
  const diagrams: string[] = [];
  md = md.replace(/^\[\[diagram:([\w-]+)\]\]$/gm, (_, name) => {
    diagrams.push(renderDiagram(name));
    return `%%DIAGRAM_${diagrams.length - 1}%%`;
  });
  let html = md.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const codeBlocks: string[] = [];
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    codeBlocks.push(`<pre data-lang="${lang || "code"}"><code class="language-${lang}">${code.trimEnd()}</code></pre>`);
    return `%%CODEBLOCK_${codeBlocks.length - 1}%%`;
  });

  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  // [text](/internal) or [text](https://external)
  html = html.replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s"]+)\)/g, (_, text, href) =>
    href.startsWith("/") ? `<a href="${BASE}${href}">${text}</a>` : `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`);
  html = html.replace(/^#### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");
  html = html.replace(/^&gt; (.+)$/gm, "<blockquote>$1</blockquote>");
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");

  html = html.replace(/^\|(.+)\|$/gm, (line) => {
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    return `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
  });
  html = html.replace(/(<tr>.*<\/tr>\n?)+/g, (block) => {
    const rows = block.trim().split("\n").filter((r) => !/^<tr>(<td>:?-+:?<\/td>)+<\/tr>$/.test(r));
    if (rows.length === 0) return block;
    const [head, ...body] = rows;
    return `<table><thead>${head.replace(/td>/g, "th>")}</thead><tbody>${body.join("")}</tbody></table>\n\n`;
  });

  html = html.replace(/(^- .+\n?)+/gm, (block) =>
    `<ul>${block.trim().split("\n").map((l) => `<li>${l.replace(/^- /, "")}</li>`).join("")}</ul>\n\n`);
  html = html.replace(/(^\d+\. .+\n?)+/gm, (block) =>
    `<ol>${block.trim().split("\n").map((l) => `<li>${l.replace(/^\d+\. /, "")}</li>`).join("")}</ol>\n\n`);
  html = html.replace(/^---$/gm, "<hr />");

  html = html
    .split(/\n{2,}/)
    .map((block) => {
      const t = block.trim();
      if (!t) return "";
      if (t.startsWith("<") || t.startsWith("%%CODEBLOCK_") || t.startsWith("%%DIAGRAM_")) return t;
      return `<p>${t.replace(/\n/g, " ")}</p>`;
    })
    .join("\n");

  codeBlocks.forEach((block, i) => {
    html = html.replace(`<p>%%CODEBLOCK_${i}%%</p>`, block).replace(`%%CODEBLOCK_${i}%%`, block);
  });
  diagrams.forEach((fig, i) => {
    html = html.replace(`%%DIAGRAM_${i}%%`, () => fig);
  });
  return html;
}

export default function ArticleView({ slug }: { slug: string }) {
  const article = getArticleBySlug(slug);
  const section = getSectionByArticleSlug(slug);
  const user = useUser();
  const [justCompleted, setJustCompleted] = useState(false);
  if (!article || !section) notFound();

  const all = getAllArticles();
  const idx = all.findIndex((a) => a.slug === slug);
  const prev = idx > 0 ? all[idx - 1] : null;
  const next = idx < all.length - 1 ? all[idx + 1] : null;
  const sectionIdx = CURRICULUM.findIndex((s) => s.id === section.id);
  const isDone = (s: string) => !!user?.progress[s];
  const completed = isDone(slug);
  const sectionDone = section.articles.filter((a) => isDone(a.slug)).length;
  const sectionPct = Math.round((sectionDone / section.articles.length) * 100);
  const objectives = [...article.content.matchAll(/^## (.+)$/gm)].map((m) => m[1].replace(/[*`]/g, "")).slice(0, 4);

  function complete() {
    if (!user) return openAuth();
    if (completed) return;
    markArticleComplete(slug, article!.xp);
    setJustCompleted(true);
  }

  const color = sectionColor(sectionIdx);
  const hash = commitHash(slug);

  return (
    <div className="lesson" style={{ "--c": color } as React.CSSProperties}>
      <ReadProgress />
      <section className="lesson-hero">
        <div className="blobs" aria-hidden><span className="blob a" /><span className="blob c" /></div>
        <span className="lesson-watermark" aria-hidden>{String(sectionIdx + 1).padStart(2, "0")}</span>
        <div className="container">
          <nav className="crumbs">
            <Link href="/#graph">Roadmap</Link> <ChevronRight size={13} />
            <Link href={`/learn/${section.articles[0].slug}`}>{section.title}</Link> <ChevronRight size={13} />
            <span className="here">{article.title}</span>
          </nav>
          <div className="lesson-hero-grid">
            <div>
              <span className="lesson-tag"><TechIcon name={SECTION_ICON_MAP[section.id]} size={18} /> Module {String(sectionIdx + 1).padStart(2, "0")} · Ep {String(idx + 1).padStart(2, "0")}</span>
              <h1>{article.title}</h1>
              <p className="lesson-lead">{article.description}</p>
              <div className="lesson-meta">
                <span><Clock size={15} /> {article.readTime} min</span>
                <span><CalendarDays size={15} /> Week {article.week}</span>
                <span><Zap size={15} color="var(--amber)" fill="var(--amber)" /> +{article.xp} XP</span>
                <span><BookOpen size={15} /> {objectives.length} objectives</span>
              </div>
            </div>
            <div className="term status-term">
              <div className="win-bar"><span className="win-dots"><i /><i /><i /></span><span>git status</span></div>
              <div className="status-body">
                <div><span style={{ color: "#a78bfa" }}>On branch</span> you/{section.id}</div>
                <div className="dimline">commit {hash}</div>
                <div className={completed ? "st-ok" : "st-todo"}>
                  {completed ? "✓ merged into main" : "○ changes not yet merged"}
                </div>
                {completed ? (
                  <span className="status-done"><CheckCircle2 size={15} /> Completed · +{article.xp} XP</span>
                ) : (
                  <button className="status-btn" onClick={complete}>
                    <Circle size={14} /> {user ? "git merge — mark complete" : "Sign in to track"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container lesson-body">
        <article>
          {objectives.length > 0 && (
            <div className="learn-box">
              <div className="eyebrow">In this episode</div>
              <ol className="learn-list">
                {objectives.map((o, i) => (
                  <li key={o}><span className="learn-n">{String(i + 1).padStart(2, "0")}</span>{o}</li>
                ))}
              </ol>
            </div>
          )}

          <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(article.content) }} />

          <div className={`merge-card ${completed ? "done" : ""}`}>
            <div>
              <div className="merge-title">
                {completed ? (justCompleted ? <>+{article.xp} XP. <span className="serif">Merged!</span></> : <>Already <span className="serif">merged</span>.</>) : <>Ready to <span className="serif">merge</span>?</>}
              </div>
              <div className="muted" style={{ fontSize: 15 }}>
                {completed ? "Progress saved. The next commit is waiting." : user ? `Mark it complete to earn +${article.xp} XP.` : "Sign in to save progress and earn XP."}
              </div>
            </div>
            {completed ? (
              next && <Link href={`/learn/${next.slug}`} className="btn btn-primary">Next episode <ArrowRight size={16} /></Link>
            ) : (
              <button className="btn btn-primary" onClick={complete}>
                <Check size={16} strokeWidth={3} /> {user ? `Merge · +${article.xp} XP` : "Sign in to track"}
              </button>
            )}
          </div>

          <div className="pn">
            {prev ? (
              <Link href={`/learn/${prev.slug}`} className="card card-hover pn-card">
                <div className="eyebrow"><ArrowLeft size={12} /> Previous</div>
                <div className="pn-title">{prev.title}</div>
              </Link>
            ) : <span />}
            {next ? (
              <Link href={`/learn/${next.slug}`} className="card card-hover pn-card" style={{ textAlign: "right" }}>
                <div className="eyebrow" style={{ justifyContent: "flex-end" }}>Next <ArrowRight size={12} /></div>
                <div className="pn-title">{next.title}</div>
              </Link>
            ) : <span />}
          </div>
        </article>

        <aside className="lesson-aside">
          <div className="card side-card">
            <div className="side-head">
              <span className="eyebrow">This module</span>
              <Ring pct={sectionPct} size={40} stroke={3} label={<span style={{ fontSize: 10 }}>{sectionPct}%</span>} />
            </div>
            <div className="side-title">{section.title}</div>
            <div className="track">
              {section.articles.map((a) => (
                <Link key={a.slug} href={`/learn/${a.slug}`} className={`track-row ${a.slug === slug ? "active" : ""} ${isDone(a.slug) ? "done" : ""}`}>
                  <span className="track-dot" />
                  <span style={{ flex: 1 }}>{a.title}</span>
                  <span className="mono dim" style={{ fontSize: 11 }}>{a.readTime}m</span>
                </Link>
              ))}
            </div>
          </div>

          <div className="card side-card">
            <div className="eyebrow" style={{ marginBottom: 10 }}>All modules</div>
            {CURRICULUM.map((s, i) => {
              const d = s.articles.filter((a) => isDone(a.slug)).length;
              return (
                <Link key={s.id} href={`/learn/${s.articles[0].slug}`} className={`module-link ${s.id === section.id ? "active" : ""}`} style={{ "--mc": sectionColor(i) } as React.CSSProperties}>
                  <TechIcon name={SECTION_ICON_MAP[s.id]} size={16} />
                  {s.title}
                  <span className="count">{d}/{s.articles.length}</span>
                </Link>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

function ReadProgress() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      ref.current?.style.setProperty("--p", String(max > 0 ? window.scrollY / max : 0));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);
  return <div className="read-progress" ref={ref} aria-hidden />;
}
