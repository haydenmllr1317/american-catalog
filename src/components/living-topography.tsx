"use client";
import { useEffect, useRef } from "react";
import { ATOM_RADIUS, topographyAt } from "../lib/topography";
const initial = topographyAt(0);
export default function LivingTopography() {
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
      topographyAt(time).forEach((point, i) => {
        circles[i].setAttribute("cx", String(point.x));
        circles[i].setAttribute("cy", String(point.y));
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
    <svg ref={svg} className="living-topography" viewBox="0 0 100 100"
      width="100" height="100" aria-hidden="true" focusable="false">
      {initial.map((atom, i) => (
        <circle key={i} cx={atom.x} cy={atom.y} r={ATOM_RADIUS}
          className={atom.level % 2 === 0 ? "topography-detail" : undefined}
          fill="currentColor" />
      ))}
    </svg>
  );
}
