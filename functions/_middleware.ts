// Keeps one official address for search engines: edudops.pages.dev and www.edudops.com
// redirect to https://edudops.com, and per-deploy preview addresses (abc123.edudops.pages.dev) are "noindex".
// Functions only run for "/" and "/api/*" (public/_routes.json), so every other request is a free static file
// and doesn't count towards the daily Functions limit. public/_headers marks all pages.dev pages "noindex".
const MAIN_HOST = "edudops.com";
const ALIASES = new Set(["edudops.pages.dev", "www.edudops.com"]);

export const onRequest: PagesFunction = async ({ request, next }) => {
  const url = new URL(request.url);
  if (ALIASES.has(url.hostname)) {
    const to = `https://${MAIN_HOST}${url.pathname}${url.search}`;
    const method = request.method;
    return new Response(null, { status: method === "GET" || method === "HEAD" ? 301 : 308, headers: { location: to } });
  }
  const res = await next();
  if (url.hostname.endsWith(".edudops.pages.dev")) {
    const out = new Response(res.body, res);
    out.headers.set("x-robots-tag", "noindex");
    return out;
  }
  return res;
};
