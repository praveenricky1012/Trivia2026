// The plausibility limits: the numbers copied into src/plausible.js still match the games, and the checks
// accept real results and refuse impossible ones.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
writeFileSync('/tmp/raxy-w.mjs', `import { levelWidth as dw } from '${process.cwd()}/src/dash.js'; import { levelWidth as vw } from '${process.cwd()}/src/devil.js'; import { DASH_LEVELS, DEVIL_LEVELS } from '${process.cwd()}/src/boards.js'; import { CLASSES } from '${process.cwd()}/src/turbo.js';
console.log(JSON.stringify({ dash: DASH_LEVELS.map((_, i) => dw(i)), devil: [...new Set(DEVIL_LEVELS.map((_, i) => vw(i)))], car: Math.max(...Object.values(CLASSES).map((c) => c.max)) }));`);
execFileSync('npx', ['esbuild', '/tmp/raxy-w.mjs', '--bundle', '--platform=node', '--format=esm', '--loader:.js=jsx', '--jsx=automatic', '--log-level=error', '--outfile=/tmp/raxy-w.out.mjs']);
const real = JSON.parse(execFileSync('node', ['/tmp/raxy-w.out.mjs']).toString());
const P = await import('../src/plausible.js');
ok(JSON.stringify(real.dash) === JSON.stringify(P.DASH_W) && real.devil.length === 1 && real.devil[0] === P.DEVIL_W && real.car === P.CAR_MAX, `copied numbers match the games (${JSON.stringify(real)})`);
const now = 1e6, start = now - 60000;
const dashS = { startAt: start, levels: [0, 1, 2], results: { p1: { done: [], total: 0 } }, late: {} };
ok(!P.implausible('dash', dashS, {}, { t: 'fin', pid: 'p1', ms: 25000, at: now }), 'a normal Office Dash level (25 s) is accepted');
ok(!!P.implausible('dash', dashS, {}, { t: 'fin', pid: 'p1', ms: 900, at: now }), 'a 0.9 s Office Dash level is refused (faster than running allows)');
ok(!!P.implausible('dash', dashS, {}, { t: 'fin', pid: 'p1', ms: 90000, at: now }), 'a 90 s level only 60 s after the start is refused');
const devS = { startAt: start, levels: [3], results: { p1: { done: [], total: 0 } } };
ok(!P.implausible('devil', devS, {}, { t: 'fin', pid: 'p1', ms: 2500, at: now }) && !!P.implausible('devil', devS, {}, { t: 'fin', pid: 'p1', ms: 400, at: now }), "Devil's Door: 2.5 s accepted, 0.4 s refused");
const tS = { startAt: start, res: { p1: { total: 0, laps: [] } } };
const min = P.minLapMs(0);
ok(!P.implausible('turbo', tS, { track: 0 }, { t: 'lap', pid: 'p1', ms: 30000, at: now }) && !!P.implausible('turbo', tS, { track: 0 }, { t: 'lap', pid: 'p1', ms: min - 100, at: now }), `Turbo Drift: a 30 s lap accepted, under ${Math.round(min)} ms refused`);
ok(!P.implausible('tank', tS, {}, { t: 'kill', pid: 'p1', at: now }) && !P.implausible('dash', { startAt: null }, {}, { t: 'fin', pid: 'p1', ms: 1, at: now }), 'other events and games not started yet are left to the game rules');
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
