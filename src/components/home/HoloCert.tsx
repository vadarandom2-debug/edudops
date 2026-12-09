"use client";

import { useRef } from "react";
import { useTilt } from "@/lib/useReveal";
import { commitHash } from "@/lib/journey";
import { ParrotMark } from "@/components/Logo";

type Props = { name?: string; pct: number; modules: number; articles: number };

export default function HoloCert({ name, pct, modules, articles }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useTilt(ref, 16);
  return (
    <div className="holo-scene">
      <div className="holo" ref={ref}>
        <div className="holo-top">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 18, letterSpacing: "-0.03em" }}>
            <ParrotMark size={26} /> EduDops
          </span>
          <span className="holo-chip" />
        </div>
        <div className="holo-title">
          DevOps → GitOps<br />→ AI Engineer
        </div>
        <div className="holo-foot">
          <span>Holder<b>{name ?? "Your name here"}</b></span>
          <span>{modules} modules<b>{articles} eps</b></span>
          <span style={{ textAlign: "right" }}>#{commitHash(name ?? "you")}<b>{pct}% merged</b></span>
        </div>
      </div>
    </div>
  );
}
