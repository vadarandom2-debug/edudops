"use client";

// Google sign-in and account sync with the EduDops API (Cloudflare Pages Functions + D1).
// Only the Cloudflare build has the API, so other builds keep browser-only progress.

import { GOOGLE_CLIENT_ID } from "./accounts-config";
import { getUser, saveUser, type User } from "./auth";

export const accountsEnabled = Boolean(GOOGLE_CLIENT_ID) && process.env.NEXT_PUBLIC_ACCOUNTS === "on";

type State = { user: { id: string; name: string; email: string; photo: string | null }; items: string[]; xp: number };

async function api<T>(path: string, init?: RequestInit): Promise<T | null> {
  const res = await fetch(`/api/${path}`, { credentials: "same-origin", ...init, headers: { "content-type": "application/json", ...init?.headers } });
  if (res.status === 401) throw Object.assign(new Error("signed out"), { status: 401 });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

// "a:<slug>" for lessons, "m:<lab>:<mission>" for lab missions.
const itemsOf = (u: User | null) => (u ? [
  ...Object.keys(u.progress).filter((k) => u.progress[k]).map((k) => `a:${k}`),
  ...Object.keys(u.labs ?? {}).filter((k) => u.labs![k]).map((k) => `m:${k}`),
] : []);

function apply(s: State, createdAt?: string): User {
  const progress: Record<string, boolean> = {};
  const labs: Record<string, boolean> = {};
  for (const i of s.items) {
    if (i.startsWith("a:")) progress[i.slice(2)] = true;
    else if (i.startsWith("m:")) labs[i.slice(2)] = true;
  }
  const user: User = {
    id: s.user.id, uid: s.user.id, name: s.user.name, email: s.user.email, photo: s.user.photo ?? undefined,
    createdAt: createdAt ?? new Date().toISOString(), progress, labs, xp: s.xp,
  };
  saveUser(user, false);
  return user;
}

// ── Google button ────────────────────────────────────────

type Gis = { accounts: { id: {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string; auto_select?: boolean }): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
  disableAutoSelect(): void;
  revoke(hint: string, done?: () => void): void;
} } };
let gis: Promise<Gis> | null = null;
function loadGis(): Promise<Gis> {
  return (gis ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve((window as unknown as { google: Gis }).google);
    s.onerror = () => { gis = null; reject(new Error("Google sign-in could not load")); };
    document.head.appendChild(s);
  }));
}

export async function renderGoogleButton(el: HTMLElement, onSignedIn: () => void, onError: (msg: string) => void): Promise<void> {
  const google = await loadGis();
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    ux_mode: "popup",
    callback: async ({ credential }) => {
      try { await signIn(credential); onSignedIn(); }
      catch { onError("Google sign-in didn't work. Please try again."); }
    },
  });
  google.accounts.id.renderButton(el, { theme: "outline", size: "large", shape: "pill", text: "continue_with", width: Math.min(el.clientWidth || 360, 400) });
}

// Signing in also uploads anything finished as a guest, and every lab session saved in this browser.
async function signIn(credential: string): Promise<void> {
  const local = getUser();
  const guest = local && !local.uid ? itemsOf(local) : [];
  const s = await api<State>("auth/google", { method: "POST", body: JSON.stringify({ credential, guest }) });
  if (!s) throw new Error("sign-in failed");
  apply(s, local?.createdAt);
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    const labId = key?.startsWith(LAB_PREFIX) ? key.slice(LAB_PREFIX.length) : null;
    const raw = labId ? localStorage.getItem(key!) : null;
    if (labId && raw) void putLab(labId, raw).catch(() => {});
  }
}

export async function signOutAccount(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
  if (gis) (await gis).accounts.id.disableAutoSelect();
}

// Delete the account: everything on the server, then everything this site keeps in this browser,
// then EduDops's access in the learner's Google account. Throws if the server didn't delete it.
const BROWSER_KEYS = ["devops_platform_user", "edudops-interview-v1"];
export async function deleteAccount(): Promise<void> {
  const uid = accountsEnabled ? getUser()?.uid : undefined; // browser-only profiles have nothing on the server
  if (uid) {
    const res = await fetch("/api/me", {
      method: "DELETE", credentials: "same-origin",
      headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: "DELETE" }),
    });
    if (!res.ok) throw new Error(res.status === 401 ? "signed out" : "delete failed");
  }

  for (const k of Object.keys(localStorage)) {
    if (BROWSER_KEYS.includes(k) || k.startsWith("edudops-lab-")) localStorage.removeItem(k);
  }
  window.dispatchEvent(new Event("edudops:user"));
  if (uid) {
    try {
      const google = await loadGis();
      google.accounts.id.disableAutoSelect();
      await new Promise<void>((done) => { google.accounts.id.revoke(uid, done); setTimeout(done, 4000); });
    } catch { /* Google script blocked: the account data is gone anyway */ }
  }
}

// On page load: refresh from the server, so progress made on other devices shows up here.
export async function startAccount(): Promise<void> {
  const local = getUser();
  if (!accountsEnabled || !local?.uid) return;
  try {
    const s = await api<State>("me");
    if (!s) return;
    const missing = itemsOf(local).filter((i) => !s.items.includes(i));
    const merged = missing.length ? await api<State>("progress", { method: "POST", body: JSON.stringify({ items: missing }) }) : s;
    apply(merged ?? s, local.createdAt);
  } catch (e) {
    // Session ended (expired or signed out elsewhere): keep the progress here as a guest.
    if ((e as { status?: number }).status === 401) saveUser({ ...local, uid: undefined, photo: undefined }, false);
  }
}

// Finished something while signed in: send it (batched), and take the server's XP total.
let timer: ReturnType<typeof setTimeout> | undefined;
export function queuePush(user: User): void {
  if (!accountsEnabled || !user.uid) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      const s = await api<State>("progress", { method: "POST", body: JSON.stringify({ items: itemsOf(getUser()) }) });
      if (s) apply(s, getUser()?.createdAt);
    } catch { /* offline or signed out: the next sign-in or page load catches up */ }
  }, 800);
}

// ── lab sessions ─────────────────────────────────────────

export const LAB_PREFIX = "edudops-lab-v2-";
const labTimers: Record<string, ReturnType<typeof setTimeout>> = {};

function putLab(labId: string, raw: string) {
  const savedAt = Number(JSON.parse(raw).savedAt) || Date.now();
  return api("labs/" + encodeURIComponent(labId), { method: "PUT", body: JSON.stringify({ data: raw, savedAt }) });
}

// Save a lab to the account a moment after the learner stops typing.
export function queueLabSave(labId: string, raw: string): void {
  if (!accountsEnabled || !getUser()?.uid) return;
  clearTimeout(labTimers[labId]);
  labTimers[labId] = setTimeout(() => { void putLab(labId, raw).catch(() => {}); }, 2000);
}

// The account's copy of a lab, if it's newer than the one in this browser.
export async function loadLab(labId: string, localSavedAt: number): Promise<Record<string, unknown> | null> {
  if (!accountsEnabled || !getUser()?.uid) return null;
  try {
    const r = await api<{ data: string; savedAt: number }>("labs/" + encodeURIComponent(labId));
    if (!r || r.savedAt <= localSavedAt) return null;
    const saved = JSON.parse(r.data);
    return saved && typeof saved === "object" && "state" in saved ? saved : null; // ignore anything that isn't a lab save
  } catch { return null; }
}
