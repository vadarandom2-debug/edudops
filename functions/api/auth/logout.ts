// POST /api/auth/logout — ends this browser's session.
import { clearCookie, endSession, json, sameOrigin, fail, type Ctx } from "../../../server/lib";

export const onRequestPost = async ({ request, env }: Ctx) => {
  if (!sameOrigin(request)) return fail(403, "bad origin");
  await endSession(env, request);
  return json({ ok: true }, 200, { "set-cookie": clearCookie });
};
