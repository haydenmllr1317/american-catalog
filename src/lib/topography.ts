// Homothetic positive radial contours stay strictly nested at every time.
// Resampling by polygon arc length keeps atoms evenly spaced along each level.
export const LEVELS = [7, 13, 19, 25, 31, 37];
export const ATOM_RADIUS = 1.05;
export function topographyAt(time: number) {
  const samples = 256;
  const curve = Array.from({ length: samples + 1 }, (_, i) => {
    const theta = i * 2 * Math.PI / samples;
    const radius = 1 + 0.12 * Math.sin(3 * theta + time * 2 * Math.PI / 31)
      + 0.08 * Math.cos(5 * theta - time * 2 * Math.PI / 39)
      + 0.07 * Math.cos(theta + 0.4);
    return { x: radius * Math.cos(theta), y: 0.93 * radius * Math.sin(theta) };
  });
  const lengths = [0];
  for (let i = 1; i <= samples; i++) lengths.push(lengths[i - 1] + Math.hypot(curve[i].x - curve[i - 1].x, curve[i].y - curve[i - 1].y));
  return LEVELS.flatMap((radius, level) => {
    const count = Math.round(2 * Math.PI * radius / 5);
    let segment = 1;
    return Array.from({ length: count }, (_, i) => {
      const distance = lengths[samples] * i / count;
      while (lengths[segment] < distance) segment++;
      const fraction = (distance - lengths[segment - 1]) / (lengths[segment] - lengths[segment - 1]);
      const a = curve[segment - 1], b = curve[segment];
      return {
        x: Number((50 + radius * (a.x + fraction * (b.x - a.x))).toFixed(5)),
        y: Number((50 + radius * (a.y + fraction * (b.y - a.y))).toFixed(5)),
        level,
      };
    });
  });
}
