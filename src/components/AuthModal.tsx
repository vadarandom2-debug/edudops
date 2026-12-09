"use client";

import { useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { login } from "@/lib/auth";

export default function AuthModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Enter your name first.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email.");
    login(name.trim(), email.trim().toLowerCase());
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button onClick={onClose} aria-label="Close" style={{ position: "absolute", top: 18, right: 18, color: "var(--ink-3)" }}>
          <X size={18} />
        </button>
        <span className="pill"><span className="dot" /> Free, no password</span>
        <h2 id="auth-title">Clone your <span className="serif aurora-text">career</span></h2>
        <p className="muted" style={{ fontSize: 14 }}>Track every episode you finish, climb the ranks and unlock the holo badge.</p>

        <form onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span>Your name</span>
            <input className="input" value={name} onChange={(e) => { setName(e.target.value); setError(""); }} placeholder="e.g. Alex Kumar" autoFocus />
          </label>
          <label className="field">
            <span>Email</span>
            <input className="input" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} placeholder="you@example.com" />
          </label>
          {error && <p className="field-error">{error}</p>}
          <button type="submit" className="btn btn-primary" style={{ width: "100%", marginTop: 22 }}>
            Begin learning <ArrowRight size={16} />
          </button>
        </form>
        <p className="dim" style={{ fontSize: 12, marginTop: 14, textAlign: "center" }}>Progress is saved in this browser.</p>
      </div>
    </div>
  );
}
