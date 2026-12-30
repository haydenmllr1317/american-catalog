export const COLUMNS = 80;
export const ROWS = 12;
export const ATOM_RADIUS = 1.5;
export const LANDSCAPE_ATOMS = Array.from({ length: COLUMNS * ROWS }, (_, i) => ({
  x: 3 + (i % COLUMNS) * 6,
  y: 7 + Math.floor(i / COLUMNS) * 6,
}));

function smoothstep(low: number, high: number, value: number) {
  const u = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return u * u * (3 - 2 * u);
}

export function landscapeAt(time: number): number[] {
  time *= 3; // More visible evolution, with the same smooth ridge transitions.
  // A positive gap between ridges preserves a visible distant mountain layer.
  const ridges = Array.from({ length: COLUMNS }, (_, column) => {
    const x = column / (COLUMNS - 1);
    const distant = 0.29 + 0.11 * Math.sin(11 * x - 0.14 * time)
      + 0.055 * Math.cos(23 * x + 0.09 * time);
    const near = distant + 0.27 + 0.11 * Math.sin(9 * x + 0.2 * time + 0.8)
      + 0.065 * Math.sin(19 * x - 0.12 * time)
      + 0.025 * Math.sin(31 * x + 0.07 * time);
    return { distant, near };
  });
  return LANDSCAPE_ATOMS.map((_, i) => {
    const y = Math.floor(i / COLUMNS) / (ROWS - 1);
    const { distant, near } = ridges[i % COLUMNS];
    const back = smoothstep(distant - 0.065, distant + 0.065, y);
    const front = smoothstep(near - 0.065, near + 0.065, y);
    // Stable precision also gives identical initial SVG attributes on hydration.
    return Number((0.045 + 0.405 * back + 0.55 * front).toFixed(5));
  });
}
