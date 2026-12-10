export type User = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  progress: Record<string, boolean>; // articleSlug -> completed
  labs?: Record<string, boolean>; // "lab:mission" -> completed
  xp: number;
  uid?: string; // set when signed in with Google; progress is then saved to the account too
  photo?: string;
};

const STORAGE_KEY = "devops_platform_user";

export function getUser(): User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const USER_EVENT = "edudops:user";
const AUTH_EVENT = "edudops:auth";

// sync=false is for data that just came from the server, so it isn't sent straight back.
export function saveUser(user: User, sync = true): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event(USER_EVENT));
  if (sync && user.uid) import("./account").then((m) => m.queuePush(user));
}

export function onUserChange(cb: () => void): () => void {
  window.addEventListener(USER_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(USER_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function openAuth(): void {
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export function onAuthRequest(cb: () => void): () => void {
  window.addEventListener(AUTH_EVENT, cb);
  return () => window.removeEventListener(AUTH_EVENT, cb);
}

export function login(name: string, email: string): User {
  const existing = getUser();
  if (existing && existing.email === email) {
    const updated = { ...existing, name };
    saveUser(updated);
    return updated;
  }
  const user: User = {
    id: crypto.randomUUID(),
    name,
    email,
    createdAt: new Date().toISOString(),
    progress: {},
    xp: 0,
  };
  saveUser(user);
  return user;
}

export function logout(): void {
  if (typeof window === "undefined") return;
  if (getUser()?.uid) import("./account").then((m) => m.signOutAccount());
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(USER_EVENT));
}

export function markArticleComplete(slug: string, xpAmount: number): User | null {
  const user = getUser();
  if (!user) return null;
  if (user.progress[slug]) return user; // already done
  const updated: User = {
    ...user,
    progress: { ...user.progress, [slug]: true },
    xp: user.xp + xpAmount,
  };
  saveUser(updated);
  return updated;
}

export function markLabMission(key: string, xpAmount: number): User | null {
  const user = getUser();
  if (!user) return null;
  if (user.labs?.[key]) return user;
  const updated: User = { ...user, labs: { ...user.labs, [key]: true }, xp: user.xp + xpAmount };
  saveUser(updated);
  return updated;
}

export function getProgressPercent(total: number): number {
  const user = getUser();
  if (!user) return 0;
  const done = Object.keys(user.progress).filter((k) => user.progress[k]).length;
  return Math.round((done / total) * 100);
}

export function getShareableProfileUrl(email: string): string {
  const encoded = btoa(email);
  return `${window.location.origin}/profile/${encoded}`;
}
