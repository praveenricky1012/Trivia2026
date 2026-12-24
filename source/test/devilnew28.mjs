// the six new Devil's Door levels: holding Right alone must NOT win (the trap has to matter), the solver's route does
import { build } from 'esbuild';
import fs from 'fs';
const out = await build({ entryPoints: ['src/devil.js'], bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.jsx': 'jsx' }, define: { 'process.env.NODE_ENV': '"production"' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const sol = JSON.parse(fs.readFileSync('test/devil_solutions.json', 'utf8'));
const ACTS = [{ r: 1 }, { r: 1, j: 1 }, {}, { l: 1 }, { l: 1, j: 1 }, { j: 1 }];
let fails = 0;
for (let li = 15; li < M.DEVIL_MAPS.length; li++) {
  const run = (plan) => { const s = new M.DevilSim(li); let deaths = 0; for (let f = 0; f < 900 && !s.won; f++) { s.step(plan(f)); if (s.st.dead === 5) deaths++; if (deaths) break; } return { won: s.won, died: deaths > 0, why: s.st.events.find((e) => e.k === 'die') }; };
  const lazy = run(() => ({ r: 1 })), hop = run((f) => ({ r: 1, j: f % 30 < 12 }));
  const path = (sol[li + 1] || {}).path || ''; const replay = run((f) => ACTS[Number(path[Math.floor(f / 6)] || 2)]);
  const ok = !lazy.won && replay.won;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${li + 1}. ${M.DEVIL_MAPS[li].name}: hold-right ${lazy.won ? 'WINS (trap too weak)' : 'dies'} · bunny-hop ${hop.won ? 'wins' : 'dies'} · solver route ${replay.won ? 'wins' : 'fails'}`);
}
process.exit(fails ? 1 : 0);
