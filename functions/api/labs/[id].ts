// GET /api/labs/:id — this learner's saved session for one lab (404 if none yet).
// PUT /api/labs/:id  { data: string, savedAt: number } — save it; the newest save wins.
import { LAB_IDS, MAX_LAB_BYTES, fail, json, readJson, sameOrigin, sessionUser, type Ctx } from "../../../server/lib";

const labId = (p: Ctx["params"]) => (typeof p.id === "string" && LAB_IDS.has(p.id) ? p.id : null);

export const onRequestGet = async ({ request, env, params }: Ctx) => {
  const uid = await sessionUser(env, request);
  if (!uid) return fail(401, "not signed in");
  const id = labId(params);
  if (!id) return fail(404, "no such lab");
  const row = await env.DB.prepare("SELECT data, saved_at FROM lab_sessions WHERE user_id = ? AND lab_id = ?")
    .bind(uid, id).first<{ data: string; saved_at: number }>();
  return row ? json({ data: row.data, savedAt: row.saved_at }) : fail(404, "nothing saved");
};

export const onRequestPut = async ({ request, env, params }: Ctx) => {
  if (!sameOrigin(request)) return fail(403, "bad origin");
  const uid = await sessionUser(env, request);
  if (!uid) return fail(401, "not signed in");
  const id = labId(params);
  if (!id) return fail(404, "no such lab");
  const body = await readJson<{ data?: unknown; savedAt?: unknown }>(request, MAX_LAB_BYTES + 1024);
  if (!body || typeof body.data !== "string" || body.data.length > MAX_LAB_BYTES || typeof body.savedAt !== "number") return fail(400, "bad request");
  try { JSON.parse(body.data); } catch { return fail(400, "bad request"); }
  const savedAt = Math.min(Math.floor(body.savedAt), Date.now() + 60_000);
  await env.DB.prepare(
    `INSERT INTO lab_sessions (user_id, lab_id, data, saved_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, lab_id) DO UPDATE SET data = excluded.data, saved_at = excluded.saved_at
     WHERE excluded.saved_at > lab_sessions.saved_at`,
  ).bind(uid, id, body.data, savedAt).run();
  return json({ ok: true });
};
