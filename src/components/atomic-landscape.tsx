"use client";
import { useEffect, useRef } from "react";
import { ATOM_RADIUS, LANDSCAPE_ATOMS, landscapeAt } from "../lib/landscape";
const initial = landscapeAt(0);
export default function AtomicLandscape() {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const element = svg.current!;
    const circles = element.querySelectorAll("circle");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame: number | null = null,
      last: number | null = null,
      elapsed = 0,
      visible = false;
    const render = (time: number) => {
      landscapeAt(time).forEach((opacity, i) => {
        circles[i].setAttribute("opacity", String(opacity));
      });
    };
    const tick = (now: number) => {
      if (last !== null) elapsed += (now - last) / 1000;
      last = now;
      render(elapsed);
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      last = null;
      if (motion.matches) render(0);
      else if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(element);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return (
    <span className="landscape-slot" aria-hidden="true">
      <svg ref={svg} className="atomic-landscape" viewBox="0 0 480 80"
        width="480" height="80" focusable="false">
        {LANDSCAPE_ATOMS.map((atom, i) => (
          <circle key={i} cx={atom.x} cy={atom.y} r={ATOM_RADIUS}
            fill="currentColor" opacity={initial[i]} />
        ))}
      </svg>
    </span>
  );
}
