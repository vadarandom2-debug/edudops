// POST /api/auth/google  { credential, guest?: string[] }
// Checks the Google sign-in token, creates or updates the account, adds any progress made
// before signing in, and starts a session (HttpOnly cookie).
import { accountState, addItems, createSession, fail, json, readJson, sameOrigin, touchUser, verifyGoogleToken, type Ctx } from "../../../server/lib";

export const onRequestPost = async ({ request, env }: Ctx) => {
  if (!sameOrigin(request)) return fail(403, "bad origin");
  const body = await readJson<{ credential?: unknown; guest?: unknown }>(request, 64 * 1024);
  if (!body) return fail(400, "bad request");
  const g = await verifyGoogleToken(body.credential);
  if (!g) return fail(401, "google sign-in could not be verified");

  await env.DB.prepare(
    `INSERT INTO users (id, email, name, photo, last_seen) VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name, photo = excluded.photo, last_seen = excluded.last_seen`,
  ).bind(g.sub, g.email, g.name, g.picture ?? null).run();
  await Promise.all([addItems(env, g.sub, body.guest), touchUser(env, request, g.sub)]);

  const cookie = await createSession(env, g.sub);
  return json(await accountState(env, g.sub), 200, { "set-cookie": cookie });
};
