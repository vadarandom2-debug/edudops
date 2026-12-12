"use client";

// Opening act, about 5 s, once per browser tab: the parrot pops in big, dances, then flies up
// and lands in its spot in the top bar. A click or any key skips it; reduced-motion users never see it.
// Add ?intro to any address to watch it again.
import { useEffect, useRef, useState } from "react";
import { ParrotMark } from "@/components/Logo";
import { INTRO_KEY } from "@/lib/intro";
import "./logo-intro.css";

const DANCE_MS = 3400; // pop-in + dance, then the flight
const FLY_MS = 1300;

export default function LogoIntro() {
  const [done, setDone] = useState(false);
  const cover = useRef<HTMLDivElement>(null);
  const bird = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (!html.dataset.intro || !cover.current || !bird.current) { setDone(true); return; }
    try { sessionStorage.setItem(INTRO_KEY, "1"); } catch {}

    const timers: number[] = [];
    const anims: Animation[] = [];
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      anims.forEach((a) => a.cancel());
      delete html.dataset.intro;
      const logo = document.querySelector<HTMLElement>(".nav .logo");
      logo?.classList.add("logo-landed");
      window.setTimeout(() => logo?.classList.remove("logo-landed"), 700);
      setDone(true);
    };

    const fly = () => {
      const target = document.querySelector<SVGElement>(".nav .logo .pm");
      const t = target?.getBoundingClientRect();
      anims.push(cover.current!.querySelector(".intro-bg")!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FLY_MS - 300, delay: 250, easing: "ease-in", fill: "forwards" }));
      cover.current!.querySelectorAll(".intro-word, .intro-shadow, .intro-note").forEach((el) => {
        anims.push(el.animate([{ opacity: 0 }], { duration: 250, fill: "forwards" }));
      });
      if (!t || !t.width) { timers.push(window.setTimeout(finish, FLY_MS)); return; }
      const b = bird.current!.getBoundingClientRect();
      const dx = t.left + t.width / 2 - (b.left + b.width / 2);
      const dy = t.top + t.height / 2 - (b.top + b.height / 2);
      const s = t.width / b.width;
      anims.push(bird.current!.animate([
        { transform: "translate(0,0) scale(1) rotate(0deg)" },
        { transform: `translate(${dx * 0.12}px, ${-60}px) scale(1.06) rotate(-10deg)`, offset: 0.2 },
        { transform: `translate(${dx * 0.6}px, ${dy * 0.6 - 90}px) scale(${(1 + s) / 2.4}) rotate(-16deg)`, offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(0deg)` },
      ], { duration: FLY_MS, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" }));
      timers.push(window.setTimeout(finish, FLY_MS));
    };

    // Time already spent since the head script raised the cover (the CSS dance started then).
    const start = (window as unknown as { __introT?: number }).__introT ?? performance.now();
    timers.push(window.setTimeout(fly, Math.max(0, DANCE_MS - (performance.now() - start))));

    const skip = () => finish();
    window.addEventListener("keydown", skip);
    return () => { window.removeEventListener("keydown", skip); timers.forEach(clearTimeout); };
  }, []);

  if (done) return null;
  return (
    <div className="intro" ref={cover} aria-hidden onClick={() => { delete document.documentElement.dataset.intro; setDone(true); }}>
      <div className="intro-bg" />
      <div className="intro-stage">
        <span className="intro-shadow" />
        <div className="intro-bird" ref={bird}>
          <div className="intro-pop">
            <div className="intro-dance"><ParrotMark size={190} /></div>
          </div>
        </div>
        <span className="intro-note n1">♪</span>
        <span className="intro-note n2">♫</span>
        <span className="intro-note n3">♪</span>
        <span className="intro-note n4">♬</span>
        <div className="intro-word">Edu<span>Dops</span></div>
      </div>
    </div>
  );
}
