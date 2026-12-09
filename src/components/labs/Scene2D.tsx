"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { Fx, SceneSpec } from "@/lib/labs/scene";
import { FlatStage, type Pad } from "@/lib/labs/flatstage";

export type SceneHandle = { celebrate(): void; recenter(): void };
type Props = {
  spec: SceneSpec;
  fx?: { list: Fx[]; n: number };
  /** showcase stages don't capture the scroll wheel, so the page keeps scrolling */
  showcase?: boolean;
  className?: string;
  children?: React.ReactNode;
  /** px kept clear for the stage's own UI and overlapping panels; bottomFrac is a share of the height */
  pad?: Pad & { bottomFrac?: number };
};

/** The lab's live diagram: a flat 2D drawing of the scene that updates with every command. */
const Scene2D = forwardRef<SceneHandle, Props>(function Scene2D({ spec, fx, showcase, className, children, pad }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<FlatStage | null>(null);
  const latest = useRef({ spec, pad });
  useEffect(() => { latest.current = { spec, pad }; });

  useEffect(() => {
    if (!host.current) return;
    const s = new FlatStage(host.current, { wheel: !showcase });
    stage.current = s;
    const { spec: sp, pad: pd } = latest.current;
    if (pd) s.setPad(pd, pd.bottomFrac);
    s.apply(sp);
    return () => { s.dispose(); stage.current = null; };
  }, [showcase]);

  useEffect(() => { stage.current?.apply(spec); }, [spec]);
  const padKey = pad ? `${pad.top},${pad.right},${pad.bottom},${pad.left},${pad.bottomFrac ?? 0}` : "";
  useEffect(() => {
    const p = latest.current.pad;
    if (p) stage.current?.setPad(p, p.bottomFrac);
  }, [padKey]);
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

export default Scene2D;
