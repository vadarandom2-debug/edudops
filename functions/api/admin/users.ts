// GET /api/admin/users — everyone who has signed up, newest first, with their progress.
// Only for signed-in accounts whose email is in the ADMIN_EMAILS secret; everyone else gets 401/403.
import { adminUser, fail, json, sessionUser, type Ctx } from "../../../server/lib";

type Row = {
  name: string; email: string; photo: string | null; created_at: string; last_seen: string | null;
  last_active: string | null; last_ip: string | null; last_city: string | null; last_region: string | null; last_country: string | null;
  xp: number; lessons: number; missions: number; labs: number;
};

export const onRequestGet = async ({ request, env }: Ctx) => {
  if (!(await adminUser(env, request))) {
    return (await sessionUser(env, request)) ? fail(403, "not an admin") : fail(401, "not signed in");
  }
  const { results } = await env.DB.prepare(`
    SELECT u.name, u.email, u.photo, u.created_at, u.last_seen,
      u.last_active, u.last_ip, u.last_city, u.last_region, u.last_country,
      COALESCE((SELECT SUM(xp) FROM progress p WHERE p.user_id = u.id), 0) AS xp,
      (SELECT COUNT(*) FROM progress p WHERE p.user_id = u.id AND p.item LIKE 'a:%') AS lessons,
      (SELECT COUNT(*) FROM progress p WHERE p.user_id = u.id AND p.item LIKE 'm:%') AS missions,
      (SELECT COUNT(*) FROM lab_sessions l WHERE l.user_id = u.id) AS labs
    FROM users u ORDER BY u.created_at DESC LIMIT 5000`).all<Row>();
  return json({ users: results, now: new Date().toISOString().slice(0, 19).replace("T", " ") });
};
