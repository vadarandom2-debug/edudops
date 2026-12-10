// POST /api/progress  { items: string[] } — record finished lessons ("a:<slug>") and
// lab missions ("m:<lab>:<mission>"). Unknown items are ignored; XP comes from the catalog.
import { accountState, addItems, fail, json, readJson, sameOrigin, sessionUser, type Ctx } from "../../server/lib";

export const onRequestPost = async ({ request, env }: Ctx) => {
  if (!sameOrigin(request)) return fail(403, "bad origin");
  const uid = await sessionUser(env, request);
  if (!uid) return fail(401, "not signed in");
  const body = await readJson<{ items?: unknown }>(request, 64 * 1024);
  if (!body) return fail(400, "bad request");
  await addItems(env, uid, body.items);
  return json(await accountState(env, uid));
};
