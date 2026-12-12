"use client";

// Owner-only screen: everyone who signed up with Google, newest first. The server decides who may see it
// (ADMIN_EMAILS secret, see functions/api/admin/users.ts); this page only shows what it is given.
import { useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import "./admin.css";
import { openAuth } from "@/lib/auth";
import { useUser } from "@/lib/useUser";

type Learner = {
  name: string; email: string; photo: string | null; created_at: string; last_seen: string | null;
  last_active: string | null; last_ip: string | null; last_city: string | null; last_region: string | null; last_country: string | null;
  xp: number; lessons: number; missions: number; labs: number;
};
type State = { kind: "loading" } | { kind: "signed-out" } | { kind: "denied" } | { kind: "error" } | { kind: "ok"; users: Learner[]; now: string };

// D1 stores UTC as "YYYY-MM-DD HH:MM:SS"; show it in India time.
const toDate = (s: string) => new Date(s.replace(" ", "T") + "Z");
const IST = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const when = (s: string | null) => (s ? IST.format(toDate(s)) : "—");
const active = (u: Learner) => u.last_active ?? u.last_seen;

// "IN" → "India". Location is Cloudflare's approximate guess from the IP address.
const COUNTRY = new Intl.DisplayNames(["en"], { type: "region" });
const countryName = (c: string | null) => { if (!c) return ""; try { return COUNTRY.of(c) ?? c; } catch { return c; } };
const place = (u: Learner) => [u.last_city, u.last_region, countryName(u.last_country)].filter(Boolean).join(", ");

function csv(users: Learner[]): string {
  const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Name", "Email", "Signed up (UTC)", "Last active (UTC)", "Last IP", "Last location", "XP", "Lessons", "Lab missions", "Saved labs"];
  return [head, ...users.map((u) => [u.name, u.email, u.created_at, active(u) ?? "", u.last_ip ?? "", place(u), u.xp, u.lessons, u.missions, u.labs])]
    .map((r) => r.map(cell).join(",")).join("\n");
}

export default function AdminPage() {
  const user = useUser();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [q, setQ] = useState("");

  useEffect(() => {
    let live = true;
    fetch("/api/admin/users", { credentials: "same-origin" })
      .then(async (r) => {
        if (!live) return;
        if (r.status === 401) return setState({ kind: "signed-out" });
        if (r.status === 403) return setState({ kind: "denied" });
        if (!r.ok) return setState({ kind: "error" });
        const data = (await r.json()) as { users: Learner[]; now: string };
        setState({ kind: "ok", ...data });
      })
      .catch(() => live && setState({ kind: "error" }));
    return () => { live = false; };
  }, [user?.uid]);

  const users = state.kind === "ok" ? state.users : [];
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? users.filter((u) => [u.name, u.email, u.last_ip ?? "", place(u)].some((v) => v.toLowerCase().includes(t))) : users;
  }, [users, q]);

  const stats = useMemo(() => {
    if (state.kind !== "ok") return null;
    const now = toDate(state.now).getTime();
    const within = (s: string | null, days: number) => !!s && now - toDate(s).getTime() < days * 86400e3;
    return {
      total: users.length,
      today: users.filter((u) => within(u.created_at, 1)).length,
      week: users.filter((u) => within(u.created_at, 7)).length,
      active: users.filter((u) => within(active(u), 7)).length,
    };
  }, [state, users]);

  function download() {
    const url = URL.createObjectURL(new Blob([csv(shown)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `edudops-signups-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  if (state.kind !== "ok") {
    const msg = {
      loading: ["Loading…", ""],
      "signed-out": ["Admin", "Sign in with your admin Google account to see who has signed up."],
      denied: ["Not allowed", "This account isn't an EduDops admin."],
      error: ["Something went wrong", "Couldn't load sign-ups. Please reload the page."],
    }[state.kind];
    return (
      <section className="container adm">
        <span className="kicker">Admin</span>
        <h1>{msg[0]}</h1>
        {msg[1] && <p className="muted">{msg[1]}</p>}
        {state.kind === "signed-out" && <button className="btn btn-primary" onClick={openAuth}>Sign in</button>}
      </section>
    );
  }

  return (
    <section className="container adm">
      <span className="kicker">Admin</span>
      <h1>Sign-ups</h1>

      <div className="adm-stats">
        <div><b>{stats!.total.toLocaleString()}</b><span>Total sign-ups</span></div>
        <div><b>{stats!.today.toLocaleString()}</b><span>Last 24 hours</span></div>
        <div><b>{stats!.week.toLocaleString()}</b><span>Last 7 days</span></div>
        <div><b>{stats!.active.toLocaleString()}</b><span>Active, last 7 days</span></div>
      </div>

      <div className="adm-bar">
        <label className="adm-search">
          <Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, IP or place" aria-label="Search name, email, IP or place" />
        </label>
        <button className="btn" onClick={download} disabled={!shown.length}><Download size={16} /> Download CSV</button>
      </div>

      {shown.length === 0 ? (
        <p className="muted adm-empty">{users.length ? "No one matches that search." : "No sign-ups yet."}</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr><th>#</th><th>Learner</th><th>Signed up</th><th>Last active</th><th>IP · location</th><th className="num">XP</th><th className="num">Lessons</th><th className="num">Missions</th></tr>
            </thead>
            <tbody>
              {shown.map((u, i) => (
                <tr key={u.email + u.created_at}>
                  <td className="dim">{users.length - users.indexOf(u)}</td>
                  <td>
                    <div className="adm-who">
                      {u.photo
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={u.photo} alt="" referrerPolicy="no-referrer" loading={i > 30 ? "lazy" : "eager"} />
                        : <span>{u.name[0]?.toUpperCase()}</span>}
                      <div><b>{u.name}</b><a href={`mailto:${u.email}`}>{u.email}</a></div>
                    </div>
                  </td>
                  <td>{when(u.created_at)}</td>
                  <td>{when(active(u))}</td>
                  <td>
                    {u.last_ip
                      ? <div className="adm-where"><code>{u.last_ip}</code><span>{place(u) || "Unknown place"}</span></div>
                      : <span className="dim">Not yet</span>}
                  </td>
                  <td className="num">{u.xp.toLocaleString()}</td>
                  <td className="num">{u.lessons}</td>
                  <td className="num">{u.missions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="dim adm-foot">Times are India time (IST). IP and place are from each learner&apos;s latest visit; the place is approximate. Showing {shown.length.toLocaleString()} of {users.length.toLocaleString()}.</p>
    </section>
  );
}
