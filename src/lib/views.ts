// Site view counter (Cloudflare build only: other builds have no API, so they show nothing).
import { accountsEnabled } from "./account";

const KEY = "edudops-view-counted"; // sessionStorage: one count per tab visit, gone when the tab closes
let pending: Promise<number | null> | null = null;

export function getViews(): Promise<number | null> {
  if (!accountsEnabled || typeof window === "undefined") return Promise.resolve(null);
  if (pending) return pending; // footer and countdown page share one request
  let first = false;
  try { first = !sessionStorage.getItem(KEY); sessionStorage.setItem(KEY, "1"); } catch { /* private mode */ }
  pending = fetch("/api/views", { method: first ? "POST" : "GET" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { views?: number } | null) => (typeof d?.views === "number" ? d.views : null))
    .catch(() => null);
  return pending;
}
