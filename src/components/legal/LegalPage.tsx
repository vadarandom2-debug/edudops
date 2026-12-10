import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import "@/app/legal.css";
import { LEGAL_UPDATED, legalIsDraft } from "@/data/legal";

// Shared layout for the Privacy Policy and Terms of Use.
export default function LegalPage({ kicker, title, children }: { kicker: string; title: string; children: React.ReactNode }) {
  return (
    <section className="container legal">
      <span className="kicker">{kicker}</span>
      <h1>{title}</h1>
      <p className="dim legal-updated">Last updated: {LEGAL_UPDATED}</p>
      {legalIsDraft && (
        <p className="legal-draft"><AlertTriangle size={16} /> Draft: the operator and Grievance Officer details still need filling in.</p>
      )}
      <div className="legal-body">{children}</div>
      <p className="legal-foot dim">
        <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms of Use</Link>
      </p>
    </section>
  );
}
