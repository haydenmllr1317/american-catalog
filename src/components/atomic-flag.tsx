"use client";
import { useEffect, useRef } from "react";

// Crisp currentColor circles match the personal site's SVG atom renderer.
// Thirteen atom rows form the alternating stripes; the canton contains 50 staggered atoms.
const atoms: { x: number; y: number; opacity: number }[] = [];
for (let row = 0; row < 13; row++)
  for (let col = 0; col < 34; col++) {
    const x = 2 + col * 4,
      y = 2.75 + row * 5.5;
    if (x < 54 && y < 38.5) continue;
    atoms.push({ x, y, opacity: row % 2 === 0 ? 0.88 : 0.13 });
  }
for (let row = 0; row < 9; row++)
  for (let col = 0; col < (row % 2 === 0 ? 6 : 5); col++) {
    atoms.push({
      x: 4 + col * 9 + (row % 2) * 4.5,
      y: 2 + row * 4.25,
      opacity: 0.88,
    });
  }
// Group equal x coordinates: each column moves rigidly, with no per-atom jitter.
const columns = [...new Set(atoms.map((a) => a.x))]
  .sort((a, b) => a - b)
  .map((x) => ({ x, atoms: atoms.filter((a) => a.x === x) }));
export default function AtomicFlag() {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const element = svg.current!;
    const groups = element.querySelectorAll<SVGGElement>("g");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame: number | null = null,
      last: number | null = null,
      elapsed = 0,
      visible = false;
    const render = (time: number, still = false) =>
      groups.forEach((group, i) => {
        const displacement = still
          ? 0
          : 2 * Math.sin(2 * Math.PI * (columns[i].x / 160 - time / 3));
        group.setAttribute(
          "transform",
          `translate(0 ${displacement.toFixed(3)})`,
        );
      });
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
      if (motion.matches) render(0, true);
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
    <svg
      ref={svg}
      className="atomic-flag"
      viewBox="0 -4 136 79.5"
      width="136"
      height="79.5"
      aria-hidden="true"
      focusable="false"
    >
      {columns.map((column) => (
        <g key={column.x}>
          {column.atoms.map((atom, i) => (
            <circle
              key={i}
              cx={atom.x}
              cy={atom.y}
              r="1.25"
              fill="currentColor"
              opacity={atom.opacity}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
