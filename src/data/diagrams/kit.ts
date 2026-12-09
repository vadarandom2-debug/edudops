// Tiny SVG drawing kit for lesson diagrams.
// Diagrams are plain SVG strings themed by CSS variables (see .dgm in article.css),
// so they follow light/dark mode. Use them in lesson markdown as a line on its own:
//   [[diagram:some-name]]

export type Diagram = { title: string; caption?: string; svg: string };
export type Tone = "ink" | "amber" | "pink" | "violet" | "cyan" | "ok" | "danger";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Wrap a drawing in an <svg> with a viewBox and the shared arrowhead marker. */
export function svg(w: number, h: number, label: string, ...parts: string[]): string {
  return (
    `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg">` +
    `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="ah"/></marker></defs>` +
    parts.join("") +
    `</svg>`
  ).replace(/\n\s*/g, " ");
}

type TextOpts = { cls?: "t" | "sub" | "mono" | "big" | "tiny"; anchor?: "start" | "middle" | "end"; tone?: Tone; bold?: boolean };

/** One line of text. Use \n in s for several lines (line height 1.3em). */
export function text(x: number, y: number, s: string, o: TextOpts = {}): string {
  const cls = ["t", o.cls && o.cls !== "t" ? o.cls : "", o.tone ? `c-${o.tone}` : "", o.bold ? "b" : ""].filter(Boolean).join(" ");
  const lines = s.split("\n");
  const tspans = lines.map((l, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : "1.3em"}">${esc(l)}</tspan>`).join("");
  return `<text x="${x}" y="${y}" class="${cls}" text-anchor="${o.anchor ?? "start"}">${tspans}</text>`;
}

type BoxOpts = { tone?: Tone; r?: number; label?: string; sub?: string; mono?: boolean; dashed?: boolean };

/** A rounded box with an optional centered label (bold) and smaller sub-label. Both accept \n. */
export function box(x: number, y: number, w: number, h: number, o: BoxOpts = {}): string {
  const cls = ["bx", o.tone ?? "ink", o.dashed ? "dash" : ""].filter(Boolean).join(" ");
  let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r ?? 12}" class="${cls}"/>`;
  const cx = x + w / 2;
  const subLines = o.sub ? o.sub.split("\n").length : 0;
  const labelLines = o.label ? o.label.split("\n").length : 0;
  const total = labelLines * 19 + subLines * 16;
  let y0 = y + h / 2 - total / 2 + 14;
  if (o.label) {
    out += text(cx, y0, o.label, { anchor: "middle", cls: o.mono ? "mono" : "t", bold: true });
    y0 += labelLines * 19;
  }
  if (o.sub) out += text(cx, y0 - 1, o.sub, { anchor: "middle", cls: "sub" });
  return out;
}

/** A dashed area that groups boxes, with its name in the top-left corner. */
export function zone(x: number, y: number, w: number, h: number, label: string, tone: Tone = "ink"): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" class="zone ${tone}"/>` + text(x + 14, y + 22, label, { cls: "tiny", tone, bold: true });
}

type LineOpts = { tone?: Tone; flow?: boolean; head?: boolean; both?: boolean; label?: string; lx?: number; ly?: number };

/** A straight arrow. flow=true animates dashes along it (data moving). */
export function arrow(x1: number, y1: number, x2: number, y2: number, o: LineOpts = {}): string {
  return path(`M${x1} ${y1}L${x2} ${y2}`, { ...o, lx: o.lx ?? (x1 + x2) / 2, ly: o.ly ?? (y1 + y2) / 2 - 8 });
}

/** Any SVG path as a connector, e.g. "M10 10C60 10 60 90 110 90". */
export function path(d: string, o: LineOpts = {}): string {
  const cls = ["ln", o.tone && o.tone !== "ink" ? o.tone : "", o.flow ? "flow" : ""].filter(Boolean).join(" ");
  const head = o.head === false ? "" : ` marker-end="url(#ah)"`;
  const start = o.both ? ` marker-start="url(#ah)"` : "";
  let out = `<path d="${d}" class="${cls}"${head}${start}/>`;
  if (o.label && o.lx !== undefined && o.ly !== undefined) out += pill(o.lx, o.ly, o.label, o.tone);
  return out;
}

/** A small rounded tag centered on (cx, cy). \n makes extra lines. */
export function pill(cx: number, cy: number, s: string, tone: Tone = "ink"): string {
  const lines = s.split("\n");
  const w = Math.max(36, Math.max(...lines.map((l) => l.length)) * 7.2 + 20);
  const h = 22 + (lines.length - 1) * 15;
  return `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="11" class="pill ${tone}"/>` + text(cx, cy + 4.5 - (lines.length - 1) * 7.5, s, { anchor: "middle", cls: "tiny", bold: true });
}

/** A numbered circle, handy for "step 1, 2, 3" diagrams. */
export function step(cx: number, cy: number, n: number | string, tone: Tone = "amber"): string {
  return `<circle cx="${cx}" cy="${cy}" r="13" class="dot ${tone}"/>` + text(cx, cy + 4.5, String(n), { anchor: "middle", cls: "tiny", bold: true });
}

/** An emoji or symbol as a picture inside a diagram. */
export function icon(cx: number, cy: number, emoji: string, size = 26): string {
  return `<text x="${cx}" y="${cy + size * 0.35}" font-size="${size}" text-anchor="middle">${emoji}</text>`;
}
