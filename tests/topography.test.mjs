import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topographyAt, ATOM_RADIUS } from '../src/lib/topography.ts';
test('topographic contours preserve identity, bounds, separation and smooth movement', () => {
 const initial = topographyAt(0);
 for (let t=0;t<=180;t+=0.25) {
  const points=topographyAt(t), next=topographyAt(t+1/60);
  assert.equal(points.length,initial.length);
  for(let i=0;i<points.length;i++) {
   const p=points[i];
   assert.equal(p.level,initial[i].level);
   assert(p.x>ATOM_RADIUS && p.x<100-ATOM_RADIUS && p.y>ATOM_RADIUS && p.y<100-ATOM_RADIUS);
   assert(Math.hypot(p.x-next[i].x,p.y-next[i].y)<0.1);
   for(let j=0;j<i;j++) assert(Math.hypot(p.x-points[j].x,p.y-points[j].y)>2*ATOM_RADIUS+0.4);
  }
 }
});
