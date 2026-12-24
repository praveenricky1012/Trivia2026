// every Tank Fire arena: 40 × 24, 2 spawns per team, every spawn reaches every other one (crates and barrels count as blocked)
import { build } from 'esbuild';
const o = await build({ entryPoints: ['src/tankmaps.js'], bundle: true, write: false, format: 'esm' });
const M = await import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].text).toString('base64'));
let bad = 0;
for (const a of M.ARENAS) {
  const A = M.buildArena(a.id), g = A.grid;
  const dims = g.length === 24 && g.every((r) => r.length === 40);
  const sp = Object.values(A.spawns).every((l) => l.length === 2);
  const block = (ch) => '#Scb~'.includes(ch);
  const start = A.spawns.A[0], sx = Math.floor(start.x / 24), sy = Math.floor(start.y / 24);
  const seen = new Set([sy * 40 + sx]), q = [[sx, sy]];
  while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= 40 || ny >= 24 || block(g[ny][nx]) || seen.has(ny * 40 + nx)) continue; seen.add(ny * 40 + nx); q.push([nx, ny]); } }
  const reach = Object.values(A.spawns).flat().every((p) => seen.has(Math.floor(p.y / 24) * 40 + Math.floor(p.x / 24)));
  const ok = dims && sp && reach && A.picks.length === 4;
  if (!ok) bad++;
  console.log((ok ? 'PASS ' : 'FAIL ') + `${a.name}: ${dims ? '40x24' : 'BAD SIZE'} spawns ${sp} reach ${reach} pickups ${A.picks.length} pads ${A.pads.length} crates ${A.crates.length} barrels ${A.barrels.length}`);
}
process.exit(bad ? 1 : 0);
