import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import LegalPage from "@/components/legal/LegalPage";
import { GRIEVANCE, OPERATOR } from "@/data/legal";

const mailto = (email: string) => <a href={`mailto:${email}`}>{email}</a>;

export const metadata = pageMeta({
  title: "Terms of Use",
  description: "The terms for using EduDops, the free DevOps learning site: accounts, acceptable use, learning content and governing law (India).",
  path: "/terms",
});

export default function TermsPage() {
  const o = OPERATOR;
  return (
    <LegalPage kicker="Legal" title="Terms of Use">
      <p>
        These terms apply when you use EduDops at <a href="https://edudops.com">edudops.com</a>, run by {o.name}, {o.city}, India
        (&ldquo;we&rdquo;). By using the site you agree to them. If you don&apos;t agree, please don&apos;t use EduDops.
      </p>

      <h2>1. What EduDops is</h2>
      <p>
        EduDops is a free learning site for DevOps: lessons, simulated labs, tools and interview practice. The labs are simulations
        that run in your browser; they are not real servers or cloud accounts. We may add, change or remove features at any time.
      </p>

      <h2>2. Accounts</h2>
      <ul>
        <li>You can use EduDops without an account. Signing in with Google lets you save progress across devices.</li>
        <li>You must be 18 or older to create an account.</li>
        <li>You are responsible for activity under your account. Keep your Google account secure.</li>
        <li>You can ask us to delete your account at any time, as described in the <Link href="/privacy">Privacy Policy</Link>.</li>
      </ul>

      <h2>3. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>break the law, or use EduDops to harm others,</li>
        <li>attack, overload, probe or try to break the security of the site or its API,</li>
        <li>manipulate progress or XP through anything other than the lessons and labs themselves,</li>
        <li>copy large parts of the content, or scrape the site with automated tools,</li>
        <li>pretend to be someone else, or create accounts for others without their permission.</li>
      </ul>
      <p>We may suspend or delete accounts that break these rules.</p>

      <h2>4. Learning content</h2>
      <p>
        The lessons, labs and tools are written with care for learning purposes, but they may contain mistakes or become out of
        date. Commands and configuration shown on EduDops are examples: check them before you run them on real systems, and
        never run anything you don&apos;t understand on production. You use the content at your own risk.
      </p>

      <h2>5. Ownership</h2>
      <p>
        The lessons, labs, design and code of EduDops belong to us. You may use them for your own learning and share links to
        them, but not republish or sell them. Product names and logos shown on the site belong to their owners; using them
        doesn&apos;t imply endorsement.
      </p>

      <h2>6. Links to other sites</h2>
      <p>
        EduDops links to other websites, such as courses, documentation and Buy Me a Coffee. We don&apos;t control them and
        are not responsible for their content or practices.
      </p>

      <h2>7. No warranty, and limits of liability</h2>
      <p>
        EduDops is provided free and &ldquo;as is&rdquo;, without any warranty that it will be available, error-free or fit for a
        particular purpose. To the extent permitted by law, we are not liable for any loss or damage arising from your use of
        the site or its content, including lost data or progress.
      </p>

      <h2>8. Changes to these terms</h2>
      <p>
        We may update these terms. The date at the top shows the latest version, and using EduDops after a change means you
        accept the updated terms.
      </p>

      <h2>9. Governing law</h2>
      <p>
        These terms are governed by the laws of India. Courts at {o.city} have exclusive jurisdiction over any dispute arising
        from them.
      </p>

      <h2>10. Contact and grievances</h2>
      <p>
        Questions about these terms: {mailto(o.email)}. Complaints are handled by our Grievance Officer, {GRIEVANCE.name}, at{" "}
        {mailto(GRIEVANCE.email)}, within 30 days.
      </p>
    </LegalPage>
  );
}
