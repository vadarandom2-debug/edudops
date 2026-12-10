// GET /api/me — the signed-in learner, everything they've finished, and their XP.
import { accountState, fail, json, sessionUser, type Ctx } from "../../server/lib";

export const onRequestGet = async ({ request, env }: Ctx) => {
  const uid = await sessionUser(env, request);
  if (!uid) return fail(401, "not signed in");
  const state = await accountState(env, uid);
  return state ? json(state) : fail(401, "not signed in");
};
