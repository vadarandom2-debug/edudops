// Shared helpers for the EduDops API (Cloudflare Pages Functions + D1).

import catalog from "./catalog.json";
import { GOOGLE_CLIENT_ID } from "../src/lib/accounts-config";

// ADMIN_EMAILS: Pages secret, comma-separated Google emails allowed to open /admin (never stored in the repo).
export type Env = { DB: D1Database; ADMIN_EMAILS?: string };
export type Ctx = EventContext<Env, string, unknown>;

export const ITEMS: Record<string, number> = catalog.items;
export const LAB_IDS = new Set<string>(catalog.labs);

const COOKIE = "edudops_session";
const SESSION_DAYS = 60;
export const MAX_LAB_BYTES = 256 * 1024;

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export const fail = (status: number, error: string) => json({ error }, status);

// Requests that change data must come from the site itself (stops other sites posting with the cookie).
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  return !origin || origin === new URL(req.url).origin;
}

export async function readJson<T>(req: Request, maxBytes: number): Promise<T | null> {
  const text = await req.text();
  if (text.length > maxBytes) return null;
  try { return JSON.parse(text) as T; } catch { return null; }
}

// ── sessions ─────────────────────────────────────────────

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function sha256(text: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cookieToken(req: Request): string | null {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_-]{20,})`));
  return m ? m[1] : null;
}

export async function createSession(env: Env, userId: string): Promise<string> {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const expires = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").bind(userId, Math.floor(Date.now() / 1000)),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha256(token), userId, expires),
  ]);
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}

export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function sessionUser(env: Env, req: Request): Promise<string | null> {
  const token = cookieToken(req);
  if (!token) return null;
  const row = await env.DB.prepare("SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(await sha256(token), Math.floor(Date.now() / 1000)).first<{ user_id: string }>();
  return row?.user_id ?? null;
}

export async function endSession(env: Env, req: Request): Promise<void> {
  const token = cookieToken(req);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
}

/** The signed-in user's id if their email is on the ADMIN_EMAILS list, else null. */
export async function adminUser(env: Env, req: Request): Promise<string | null> {
  const uid = await sessionUser(env, req);
  if (!uid) return null;
  const allowed = (env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length) return null;
  const email = await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(uid).first<string>("email");
  return email && allowed.includes(email.toLowerCase()) ? uid : null;
}

// ── last active: IP address and approximate location ─────

type CfGeo = { city?: string; region?: string; country?: string };
const clip = (v: unknown, n: number) => (typeof v === "string" && v ? v.slice(0, n) : null);

/** Record when and from where (IP + Cloudflare's approximate city/region/country) an account was last used.
 *  Writes at most once every 5 minutes per account, unless the IP changed. */
export async function touchUser(env: Env, req: Request, userId: string): Promise<void> {
  const ip = clip(req.headers.get("cf-connecting-ip"), 64);
  const geo = ((req as Request & { cf?: CfGeo }).cf ?? {}) as CfGeo;
  await env.DB.prepare(
    `UPDATE users SET last_active = datetime('now'), last_ip = ?, last_city = ?, last_region = ?, last_country = ?
     WHERE id = ? AND (last_active IS NULL OR last_active < datetime('now', '-5 minutes') OR last_ip IS NOT ?)`,
  ).bind(ip, clip(geo.city, 80), clip(geo.region, 80), clip(geo.country, 8), userId, ip).run();
}

// ── progress ─────────────────────────────────────────────

export async function addItems(env: Env, userId: string, items: unknown): Promise<void> {
  if (!Array.isArray(items)) return;
  const valid = [...new Set(items.filter((i): i is string => typeof i === "string" && i in ITEMS))].slice(0, 2000);
  if (!valid.length) return;
  const stmt = env.DB.prepare("INSERT OR IGNORE INTO progress (user_id, item, xp) VALUES (?, ?, ?)");
  await env.DB.batch(valid.map((i) => stmt.bind(userId, i, ITEMS[i])));
}

export async function accountState(env: Env, userId: string) {
  const [user, rows] = await Promise.all([
    env.DB.prepare("SELECT name, email, photo FROM users WHERE id = ?").bind(userId).first<{ name: string; email: string; photo: string | null }>(),
    env.DB.prepare("SELECT item, xp FROM progress WHERE user_id = ?").bind(userId).all<{ item: string; xp: number }>(),
  ]);
  if (!user) return null;
  const items = rows.results.map((r) => r.item);
  const xp = rows.results.reduce((s, r) => s + r.xp, 0);
  return { user: { id: userId, ...user }, items, xp };
}

// ── Google ID tokens ─────────────────────────────────────

type Jwk = JsonWebKey & { kid: string };
let keys: { list: Jwk[]; until: number } | null = null;

async function googleKeys(): Promise<Jwk[]> {
  if (keys && keys.until > Date.now()) return keys.list;
  const res = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!res.ok) throw new Error("google keys unavailable");
  const maxAge = Number((res.headers.get("cache-control") ?? "").match(/max-age=(\d+)/)?.[1] ?? 3600);
  keys = { list: ((await res.json()) as { keys: Jwk[] }).keys, until: Date.now() + maxAge * 1000 };
  return keys.list;
}

const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export type GoogleProfile = { sub: string; email: string; name: string; picture?: string };

// Checks the token's signature against Google's public keys, then who it was issued to and when.
export async function verifyGoogleToken(token: unknown): Promise<GoogleProfile | null> {
  if (!GOOGLE_CLIENT_ID || typeof token !== "string" || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
    if (header.alg !== "RS256") return null;
    const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    const now = Math.floor(Date.now() / 1000);
    if (!ok) return null;
    if (claims.iss !== "accounts.google.com" && claims.iss !== "https://accounts.google.com") return null;
    if (claims.aud !== GOOGLE_CLIENT_ID || typeof claims.exp !== "number" || claims.exp < now - 60) return null;
    if (!claims.sub || !claims.email || claims.email_verified !== true) return null;
    return {
      sub: String(claims.sub),
      email: String(claims.email).slice(0, 320),
      name: String(claims.name || claims.email.split("@")[0]).slice(0, 120),
      picture: typeof claims.picture === "string" ? claims.picture.slice(0, 500) : undefined,
    };
  } catch {
    return null;
  }
}
