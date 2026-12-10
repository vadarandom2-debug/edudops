import { useId } from "react";
import Link from "next/link";
import "./logo.css";

/** "Ops parrot" mark: learns by repeating, never forgets a command */
export function ParrotMark({ size = 32 }: { size?: number }) {
  const wing = `wing-${useId().replace(/:/g, "")}`;
  return (
    <svg className="pm" width={size} height={size} viewBox="12 14 100 100" aria-hidden>
      <defs>
        <clipPath id={wing}><path d="M36 54C28 68 32 88 46 98C54 103 64 101 68 94C60 84 54 70 52 56C48 50 40 48 36 54Z" /></clipPath>
      </defs>
      {/* Everything but the feet bobs on the perch; see logo.css for the animations. */}
      <g className="pm-body">
        <g className="pm-tail">
          <path d="M44 84C36 94 28 102 22 106C20 110 24 114 30 112C42 106 52 98 60 92Z" fill="#3B82F6" />
          <path d="M52 90C46 98 40 104 36 110C36 113 40 114 44 112C52 106 58 100 64 94Z" fill="#2563EB" />
        </g>
        <path d="M60 18C40 18 28 34 28 54C28 80 42 98 62 100C80 98 90 84 90 64C90 46 86 32 76 24C71 20 66 18 60 18Z" fill="#E5484D" />
        <g className="pm-wing">
          <g clipPath={`url(#${wing})`}>
            <rect x="20" y="40" width="70" height="70" fill="#C7353B" />
            <path d="M30 60C40 70 54 74 70 72V80C54 82 38 78 28 68Z" fill="#F2C21B" />
            <path d="M28 68C38 78 54 82 70 80V88C54 90 36 86 26 76Z" fill="#2FBF71" />
            <path d="M26 76C36 86 54 90 70 88V100H26Z" fill="#3B82F6" />
          </g>
        </g>
        <path d="M60 25C73 22 84 31 84 42C84 52 76 57 67 55C59 53 54 45 56 36C57 31 58 27 60 25Z" fill="#EEF1F4" />
        <g className="pm-eye">
          <circle cx="70" cy="38" r="4.6" fill="#10241C" />
          <circle cx="71.6" cy="36.6" r="1.4" fill="#fff" />
        </g>
        <path d="M79 33C93 31 104 42 102 56C101 63 97 68 92 70C94 61 91 53 83 51H78Z" fill="#F2C21B" />
        <path className="pm-beak" d="M78 51H85C90 53 91 59 87 64C82 65 78 60 78 51Z" fill="#F29F12" />
      </g>
      <path d="M54 99v8M48 108h12" stroke="#F29F12" strokeWidth="5" strokeLinecap="round" />
      <path d="M66 98v9M61 109h12" stroke="#F2C21B" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo() {
  return (
    <Link href="/" className="logo" aria-label="EduDops home">
      <ParrotMark size={34} />
      <span className="logo-word">
        <span>Edu</span>
        <span className="logo-dops">Dops</span>
      </span>
    </Link>
  );
}
