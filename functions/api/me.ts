// GET    /api/me — the signed-in learner, everything they've finished, and their XP (called on each page load,
//                 so it also records when and from where the account was last used: see touchUser).
// DELETE /api/me — delete the account and everything stored with it (body: {"confirm": "DELETE"}).
import { accountState, clearCookie, fail, json, readJson, sessionUser, touchUser, type Ctx } from "../../server/lib";

export const onRequestGet = async ({ request, env }: Ctx) => {
  const uid = await sessionUser(env, request);
  if (!uid) return fail(401, "not signed in");
  const [state] = await Promise.all([accountState(env, uid), touchUser(env, request, uid)]);
  return state ? json(state) : fail(401, "not signed in");
};

export const onRequestDelete = async ({ request, env }: Ctx) => {
  // Must come from the site's own page (browsers always send Origin on DELETE).
  if (request.headers.get("origin") !== new URL(request.url).origin) return fail(403, "bad origin");
  const uid = await sessionUser(env, request);
  if (!uid) return fail(401, "not signed in");
  const body = await readJson<{ confirm?: string }>(request, 1024);
  if (body?.confirm !== "DELETE") return fail(400, "confirmation missing");

  // Every table that holds this learner's data, in one all-or-nothing batch.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM lab_sessions WHERE user_id = ?").bind(uid),
    env.DB.prepare("DELETE FROM progress WHERE user_id = ?").bind(uid),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(uid),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(uid),
  ]);
  return json({ deleted: true }, 200, { "set-cookie": clearCookie });
};
