// Site view counter (Cloudflare build only: other builds have no API, so they show nothing).
// Counts every page opened, including moves between pages inside the site, like Cloudflare's page views.
import { accountsEnabled } from "./account";

let lastPath: string | null = null; // the page already counted, so re-renders don't count it twice
let pending: Promise<number | null> = Promise.resolve(null);

export function countPageView(path: string): Promise<number | null> {
  if (!accountsEnabled || typeof window === "undefined") return Promise.resolve(null);
  if (path === lastPath) return pending;
  lastPath = path;
  pending = fetch("/api/views", { method: "POST" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { views?: number } | null) => (typeof d?.views === "number" ? d.views : null))
    .catch(() => null);
  return pending;
}
