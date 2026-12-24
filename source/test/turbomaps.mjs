// every Turbo Drift track: inside the world, and no two parts of the road closer than road + both run-offs
import { build } from 'esbuild';
const o = await build({ entryPoints: ['src/turbomaps.js'], bundle: true, write: false, format: 'esm' });
const M = await import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].text).toString('base64'));
let bad = 0; const need = M.ROAD + 2 * M.RUNOFF;
for (const t of M.TRACKS) {
  const T = M.buildTrack(t.id); let min = Infinity, where = null;
  for (let i = 0; i < T.N; i += 3) for (let j = i + 3; j < T.N; j += 3) {
    const along = Math.min(Math.abs(T.cum[i] - T.cum[j]), T.L - Math.abs(T.cum[i] - T.cum[j])); if (along < need * 2.2) continue;
    const d = Math.hypot(T.pts[i][0] - T.pts[j][0], T.pts[i][1] - T.pts[j][1]); if (d < min) { min = d; where = [T.pts[i].map(Math.round), T.pts[j].map(Math.round)]; }
  }
  const inside = T.pts.every(([x, y]) => x > M.ROAD && y > M.ROAD && x < M.TW - M.ROAD && y < M.TH - M.ROAD);
  // tightest corner: road edge must not fold over itself (radius of curvature > half road)
  let minR = Infinity; for (let i = 0; i < T.N; i++) { const j = (i + 4) % T.N, da = Math.abs(Math.atan2(T.tx[i] * T.ty[j] - T.ty[i] * T.tx[j], T.tx[i] * T.tx[j] + T.ty[i] * T.ty[j])), ds = T.cum[j > i ? j : j + 0] - T.cum[i]; if (da > 1e-3 && ds > 0 && ds / da < minR) { minR = ds / da; globalThis.rw = T.pts[i].map(Math.round); } }
  const ok = min >= need && inside && minR > M.ROAD / 2;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${t.name}: lap ${Math.round(T.L)} px, closest other road ${Math.round(min)} (need ${need}) ${min < need ? JSON.stringify(where) : ''} inside ${inside} tightest radius ${Math.round(minR)} at ${JSON.stringify(globalThis.rw)}`);
}
process.exit(bad ? 1 : 0);
