"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { Fx, SceneSpec } from "@/lib/labs/scene";
import type { Stage } from "@/lib/labs/stage";

export type SceneHandle = { celebrate(): void; recenter(): void };
type Props = { spec: SceneSpec; fx?: { list: Fx[]; n: number }; autoRotate?: boolean; className?: string; children?: React.ReactNode; inset?: { right: number; bottom: number } };

/** Mounts a three.js Stage lazily (keeps three out of the initial bundle). */
const Scene3D = forwardRef<SceneHandle, Props>(function Scene3D({ spec, fx, autoRotate, className, children, inset }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const latest = useRef(spec);
  latest.current = spec;
  const insetRef = useRef(inset);
  insetRef.current = inset;

  useEffect(() => {
    let alive = true;
    let s: Stage | null = null;
    import("@/lib/labs/stage").then(({ Stage }) => {
      if (!alive || !host.current) return;
      try {
        s = new Stage(host.current, { autoRotate });
      } catch {
        host.current.classList.add("no-webgl");
        return;
      }
      stage.current = s;
      if (insetRef.current) s.setInsets(insetRef.current.right, insetRef.current.bottom);
      s.apply(latest.current);
    });
    return () => { alive = false; s?.dispose(); stage.current = null; };
  }, [autoRotate]);

  useEffect(() => { stage.current?.apply(spec); }, [spec]);
  useEffect(() => { if (inset) stage.current?.setInsets(inset.right, inset.bottom); }, [inset?.right, inset?.bottom]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (fx?.list.length) stage.current?.fx(fx.list); }, [fx]);

  useImperativeHandle(ref, () => ({
    celebrate: () => stage.current?.celebrate(),
    recenter: () => stage.current?.recenter(),
  }));

  return (
    <div className={`stage ${className ?? ""}`}>
      <div ref={host} className="stage-host" />
      {spec.empty && <div className="stage-empty">{spec.empty}</div>}
      {children}
    </div>
  );
});

export default Scene3D;
