import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLUMNS, ROWS, LANDSCAPE_ATOMS, landscapeAt } from '../src/lib/landscape.ts';
test('landscape preserves its lattice and smoothly renders three intensity regions', () => {
 assert.equal(LANDSCAPE_ATOMS.length,80*12);
 const original=JSON.stringify(LANDSCAPE_ATOMS);
 for(let t=0;t<=180;t+=0.5) {
  const a=landscapeAt(t),b=landscapeAt(t+1/60);
  assert.equal(a.length,COLUMNS*ROWS);
  assert(a.every((opacity,i)=>opacity>=0.045 && opacity<=0.87 && Math.abs(opacity-b[i])<0.015));
  assert(a.some(v=>v===0.045));
  assert(a.some(v=>v===0.24));
  assert(a.some(v=>v===0.87));
 }
 assert.equal(JSON.stringify(LANDSCAPE_ATOMS),original);
 assert.notDeepEqual(landscapeAt(0),landscapeAt(8));
});
