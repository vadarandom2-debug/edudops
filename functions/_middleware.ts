// Until launch, every page shows the countdown (/coming-soon/). The owner can still see the
// real site by opening any page with ?preview=<PREVIEW_KEY> once (sets a cookie for 7 days).
// The clock is the server's, so changing your computer's time doesn't skip the countdown.
//
// It also keeps one official address for search engines: edudops.pages.dev and www.edudops.com
// redirect to https://edudops.com, and per-deploy preview addresses (abc123.edudops.pages.dev) are "noindex".
import { LAUNCH_AT } from "../src/data/launch";

type Env = { PREVIEW_KEY?: string };
type Ctx = Parameters<PagesFunction<Env>>[0];

const MAIN_HOST = "edudops.com";
const ALIASES = new Set(["edudops.pages.dev", "www.edudops.com"]);

const LAUNCH = Date.parse(LAUNCH_AT);
const OPEN = /^\/(api\/|_next\/|coming-soon|privacy|terms|icon\.svg|logo\.svg|favicon|robots\.txt|sitemap\.xml)/;
const FILE = /\.(js|css|png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf|map|webmanifest)$/i;
const COOKIE = "edudops_preview";

export const onRequest: PagesFunction<Env> = async (ctx) => {
  const url = new URL(ctx.request.url);
  if (ALIASES.has(url.hostname)) {
    const to = `https://${MAIN_HOST}${url.pathname}${url.search}`;
    const method = ctx.request.method;
    return new Response(null, { status: method === "GET" || method === "HEAD" ? 301 : 308, headers: { location: to } });
  }
  const res = await gate(ctx, url);
  if (url.hostname.endsWith(".edudops.pages.dev")) {
    const out = new Response(res.body, res);
    out.headers.set("x-robots-tag", "noindex");
    return out;
  }
  return res;
};

async function gate({ request, env, next }: Ctx, url: URL): Promise<Response> {
  if (Date.now() >= LAUNCH) return next();
  if (OPEN.test(url.pathname) || FILE.test(url.pathname)) return next();

  const key = env.PREVIEW_KEY;
  if (key && key.length >= 16) {
    if (url.searchParams.get("preview") === key) {
      url.searchParams.delete("preview");
      return new Response(null, {
        status: 302,
        headers: {
          location: url.pathname + url.search,
          "set-cookie": `${COOKIE}=${key}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 86400}`,
          "cache-control": "no-store",
        },
      });
    }
    const cookie = request.headers.get("cookie") ?? "";
    if (cookie.split(/;\s*/).includes(`${COOKIE}=${key}`)) return next();
  }

  return new Response(null, { status: 302, headers: { location: "/coming-soon/", "cache-control": "no-store" } });
}
