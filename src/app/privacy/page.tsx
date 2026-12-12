import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import LegalPage from "@/components/legal/LegalPage";
import { GRIEVANCE, OPERATOR } from "@/data/legal";

// Privacy Policy under the Digital Personal Data Protection Act, 2023 (DPDP Act) and the
// Information Technology Act, 2000 with the IT (Reasonable Security Practices ...) Rules, 2011.

const ext = (href: string, text: string) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
const mailto = (email: string) => <a href={`mailto:${email}`}>{email}</a>;

export const metadata = pageMeta({
  title: "Privacy Policy",
  description: "How EduDops handles your personal data under India's DPDP Act 2023: what we collect, why, where it is stored, your rights and our Grievance Officer.",
  path: "/privacy",
});

export default function PrivacyPage() {
  const o = OPERATOR;
  const g = GRIEVANCE;
  return (
    <LegalPage kicker="Legal" title="Privacy Policy">
      <p>
        <strong>In short:</strong> you can use all of EduDops without an account, and then your progress stays in your own browser.
        If you sign in with Google, we store your name, email, profile photo and learning progress so it follows you to any device.
        We don&apos;t use analytics, advertising or tracking cookies, and we never sell your data.
      </p>
      <p>
        This policy is published under the Digital Personal Data Protection Act, 2023 (&ldquo;DPDP Act&rdquo;) and the Information
        Technology Act, 2000 with the Information Technology (Reasonable Security Practices and Procedures and Sensitive Personal
        Data or Information) Rules, 2011.
      </p>

      <h2>1. Who we are</h2>
      <p>
        EduDops (<a href="https://edudops.com">edudops.com</a>) is run by {o.name}, {o.city}, India, who is the
        &ldquo;Data Fiduciary&rdquo; for your personal data. Contact: {mailto(o.email)}.
      </p>

      <h2>2. What we collect, and why</h2>
      <div className="legal-scroll">
        <table className="legal-table">
          <thead><tr><th>Personal data</th><th>Purpose</th><th>Kept for</th></tr></thead>
          <tbody>
            <tr><td>Connection data when you visit (IP address, time, page, browser)</td><td>Deliver the site and protect it from attacks</td><td>Short-term logs at our hosting provider</td></tr>
            <tr><td>Google account ID, name, email, profile photo</td><td>Create and run your EduDops account</td><td>Until you delete your account</td></tr>
            <tr><td>When you last used your account, from which IP address, and the approximate city, region and country that IP address points to (worked out by our hosting provider, Cloudflare)</td><td>Keep accounts secure, spot misuse, and understand where our learners are</td><td>Only the latest visit is kept, replaced each time; deleted when you delete your account</td></tr>
            <tr><td>Finished lessons and lab missions, XP</td><td>Track your progress across devices</td><td>Until you delete your account</td></tr>
            <tr><td>Saved lab sessions (terminal history, lab files, missions)</td><td>Let you resume a lab on any device</td><td>Until you delete your account</td></tr>
            <tr><td>Sign-in session cookie</td><td>Keep you signed in</td><td>60 days, or until you sign out</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        We don&apos;t collect passwords, financial information, health data or any other sensitive personal data or information
        as defined in the 2011 Rules. We use your data only for the purposes above.
      </p>

      <h2>3. Your consent</h2>
      <p>
        By signing in with Google, you consent to us processing the personal data listed above for those purposes (Section 6,
        DPDP Act). You can withdraw your consent at any time by deleting your account (see section 9). Withdrawing
        doesn&apos;t affect processing done before it. Without an account, you can keep using every lesson, lab and tool.
      </p>

      <h2>4. Using EduDops without an account</h2>
      <p>
        Your theme choice, finished lessons, lab progress and interview practice are saved in your browser&apos;s local storage
        (keys starting with <code>edudops</code> and <code>devops_platform_user</code>). This data stays on your device and is not
        sent to us. If you choose &ldquo;use this browser only&rdquo;, the name and email you type are also stored only in your browser.
        You can delete all of it by clearing this site&apos;s data in your browser.
      </p>

      <h2>5. Signing in with Google</h2>
      <p>
        When you open the sign-in box, your browser loads Google&apos;s sign-in service from <code>accounts.google.com</code>.
        If you continue, Google sends us a signed token with your Google account ID, name, email address, whether the email is
        verified, and the address of your profile photo. We check the token and store your account ID, name, email and photo
        address. We never receive your Google password. See the {ext("https://policies.google.com/privacy", "Google privacy policy")}.
      </p>

      <h2>6. Your account data</h2>
      <ul>
        <li><strong>Progress:</strong> which lessons and lab missions you finished, and when. XP is calculated by our server.</li>
        <li><strong>Lab sessions:</strong> the state of each lab, including the commands you typed and the terminal output. Please don&apos;t type real passwords, keys or other secrets into the labs.</li>
        <li><strong>Session cookie:</strong> <code>edudops_session</code> keeps you signed in. Scripts can&apos;t read it, and we store only a hashed version.</li>
      </ul>
      <p>Anything you finished in the browser before signing in is added to your account when you sign in.</p>

      <h2>7. Who processes your data, and where</h2>
      <ul>
        <li><strong>Cloudflare, Inc.</strong> hosts the site and the account database (Cloudflare D1, located in Western Europe). {ext("https://www.cloudflare.com/privacypolicy/", "Privacy policy")}.</li>
        <li><strong>Google LLC</strong> provides the sign-in service. Google&apos;s sign-in script loads only when you choose to sign in.</li>
        <li><strong>Cloudflare DNS</strong> (<code>cloudflare-dns.com</code>) receives the domain name you enter in the DNS Lookup tool. Every other tool runs only in your browser.</li>
      </ul>
      <p>
        The site&apos;s fonts and technology logos are served from edudops.com itself, so viewing pages doesn&apos;t contact any
        other company. Your data is stored and processed outside India,
        which the DPDP Act permits (Section 16) for countries not restricted by the Government of India. We don&apos;t share
        your personal data with anyone else, except where the law requires it.
      </p>

      <h2>8. How we protect it</h2>
      <p>
        The site is served only over HTTPS. Sign-in tokens are verified with Google before an account is touched, session tokens
        are stored hashed, each account can only read and change its own data, and access to the database is limited to the
        operator. If a personal data breach happens, we will inform the Data Protection Board of India and the affected users as
        the DPDP Act requires.
      </p>

      <h2>9. Your rights</h2>
      <p>Under the DPDP Act (Sections 11 to 14) you can:</p>
      <ul>
        <li>get a summary of the personal data we hold about you and how we use it,</li>
        <li>have it corrected, completed, updated, or erased (this deletes your account and everything stored with it),</li>
        <li>withdraw your consent,</li>
        <li>nominate another person to exercise these rights if you die or become unable to,</li>
        <li>have your grievances addressed by our Grievance Officer (section 11).</li>
      </ul>
      <p>
        <strong>To delete your account yourself:</strong> sign in, open <Link href="/account">your Account page</Link> (click your
        photo at the top), and choose <em>Delete my account</em>. This immediately and permanently deletes your profile, all
        progress and XP, every saved lab and your sign-in sessions on all devices, clears EduDops data from that browser, and
        removes EduDops from your Google account&apos;s connected apps.
      </p>
      <p>
        For anything else, email {mailto(g.email)} from the address linked to your account. You can also remove EduDops&apos;
        access in your {ext("https://myaccount.google.com/connections", "Google account settings")}.
      </p>

      <h2>10. Children</h2>
      <p>
        Accounts are for people aged 18 and over. If you are under 18, please use EduDops without an account, where nothing is
        sent to us; we don&apos;t knowingly process children&apos;s personal data. If you believe a child has created an account,
        write to the Grievance Officer and we will delete it.
      </p>

      <h2>11. Grievance Officer</h2>
      <p>
        For any question or complaint about your personal data or this policy, contact our Grievance Officer:
      </p>
      <address>{g.name}<br />EduDops, {o.city}, India<br />Email: {mailto(g.email)}</address>
      <p>
        We will acknowledge your message and resolve it within 30 days. If you are not satisfied with our response, you can
        complain to the Data Protection Board of India.
      </p>

      <h2>12. Changes</h2>
      <p>
        We update this policy when EduDops changes. The date at the top shows the latest version. See also our{" "}
        <Link href="/terms">Terms of Use</Link>.
      </p>
    </LegalPage>
  );
}
