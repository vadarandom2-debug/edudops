// GET  /api/views — the site's total view count.
// POST /api/views — count one page view and return the new total. The browser sends this for every
// page opened (see src/lib/views.ts). Nothing about the visitor is stored, only the running total.
import { fail, json, type Ctx } from "../../server/lib";

const read = async (env: Ctx["env"]) =>
  (await env.DB.prepare("SELECT value FROM counters WHERE name = 'views'").first<number>("value")) ?? 0;

export const onRequestGet = async ({ env }: Ctx) => json({ views: await read(env) });

export const onRequestPost = async ({ request, env }: Ctx) => {
  // Only count visits made from the site's own pages.
  if (request.headers.get("origin") !== new URL(request.url).origin) return fail(403, "wrong origin");
  const row = await env.DB.prepare(
    "INSERT INTO counters (name, value) VALUES ('views', 1) ON CONFLICT(name) DO UPDATE SET value = value + 1 RETURNING value",
  ).first<number>("value");
  return json({ views: row ?? (await read(env)) });
};
