"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Trash2, Zap } from "lucide-react";
import "./account.css";
import { useUser } from "@/lib/useUser";
import { openAuth } from "@/lib/auth";
import { accountsEnabled, deleteAccount } from "@/lib/account";

export default function AccountPage() {
  const user = useUser();
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState(false);

  const lessons = user ? Object.values(user.progress).filter(Boolean).length : 0;
  const missions = user ? Object.values(user.labs ?? {}).filter(Boolean).length : 0;

  async function remove() {
    setBusy(true); setError("");
    try {
      await deleteAccount();
      setDeleted(true);
    } catch (e) {
      setError((e as Error).message === "signed out"
        ? "Your sign-in has expired. Please sign in again, then delete your account."
        : "Something went wrong and nothing was deleted. Please try again.");
    } finally { setBusy(false); }
  }

  if (deleted) {
    return (
      <section className="container acct">
        <span className="kicker">Account</span>
        <h1>Your account is deleted</h1>
        <p className="muted acct-lead">
          Your profile, progress, XP and saved labs are gone from EduDops and from this browser, and EduDops no longer has
          access to your Google account. You can still use EduDops without an account at any time.
        </p>
        <Link className="btn btn-primary" href="/">Back to EduDops</Link>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="container acct">
        <span className="kicker">Account</span>
        <h1>You&apos;re not signed in</h1>
        <p className="muted acct-lead">Sign in to see your account. Without an account, your progress stays only in this browser.</p>
        <button className="btn btn-primary" onClick={openAuth}>Sign in</button>
      </section>
    );
  }

  const cloud = accountsEnabled && Boolean(user.uid);

  return (
    <section className="container acct">
      <span className="kicker">Account</span>
      <h1>Your account</h1>

      <div className="acct-card">
        {user.photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img className="acct-photo" src={user.photo} alt="" referrerPolicy="no-referrer" />
          : <span className="acct-photo">{user.name[0]?.toUpperCase()}</span>}
        <div>
          <b>{user.name}</b>
          <span className="dim">{user.email}</span>
          <span className="acct-stats">
            <Zap size={13} color="var(--amber)" fill="var(--amber)" /> {user.xp.toLocaleString()} XP · {lessons} lessons · {missions} lab missions
          </span>
        </div>
      </div>
      <p className="dim acct-note">
        {cloud ? "Signed in with Google: your progress and saved labs are kept in your EduDops account." : "Browser-only profile: your progress is kept in this browser, not on our servers."}
      </p>

      <div className="acct-danger">
        <h2><Trash2 size={18} /> Delete my account</h2>
        <p>
          {cloud
            ? <>This permanently deletes your EduDops account and <strong>everything stored with it</strong>: your name, email and
                photo, all finished lessons and lab missions, your XP, every saved lab, and your sign-in sessions on all devices.
                It also clears EduDops progress from this browser and removes EduDops from your Google account&apos;s connected apps.</>
            : <>This permanently deletes your profile, progress, XP and saved labs from this browser.</>}
          {" "}<strong>It can&apos;t be undone.</strong>
        </p>

        {!asking ? (
          <button className="btn acct-delete" onClick={() => setAsking(true)}><Trash2 size={15} /> Delete my account</button>
        ) : (
          <div className="acct-confirm">
            <label htmlFor="acct-typed">Type <b>DELETE</b> to confirm</label>
            <input id="acct-typed" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
            <div className="acct-actions">
              <button className="btn acct-delete" disabled={typed !== "DELETE" || busy} onClick={remove}>
                {busy ? "Deleting…" : "Delete everything"}
              </button>
              <button className="btn btn-ghost" disabled={busy} onClick={() => { setAsking(false); setTyped(""); setError(""); }}>Cancel</button>
            </div>
          </div>
        )}
        {error && <p className="acct-error"><AlertTriangle size={15} /> {error}</p>}
      </div>

      <p className="dim acct-foot">See our <Link href="/privacy">Privacy Policy</Link> for what we keep and why.</p>
    </section>
  );
}
