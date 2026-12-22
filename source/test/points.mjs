// Points + avatar rules for Ludo, Snakes & Ladders and Office Dash
import { build } from 'esbuild';
const out = await build({ entryPoints: ['src/boards.js'], bundle: true, write: false, format: 'esm', platform: 'node' });
const B = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const photo = 'data:image/jpeg;base64,' + 'A'.repeat(3000);
ok(B.cleanAvatar('e:😎') === 'e:😎', 'emoji avatar kept');
ok(B.cleanAvatar(photo) === photo, 'small photo kept');
ok(B.cleanAvatar('data:image/jpeg;base64,' + 'A'.repeat(9500)) === null, 'oversized photo dropped');
ok(B.cleanAvatar('javascript:alert(1)') === null && B.cleanAvatar('data:text/html;base64,AAAA') === null && B.cleanAvatar('data:image/svg+xml;base64,AAAA') === null, 'unsafe avatars dropped');
// snakes: play out a full game with two players
const sc = { gid: 'g1', room: 'R', seed: 'seed1', createdAt: 0 };
const log = [{ id: 'j1', t: 'join', pid: 'p1', name: 'Asha', avatar: 'e:🦊', at: 1, gid: 'g1' }, { id: 'j2', t: 'join', pid: 'p2', name: 'Ravi', avatar: photo, at: 2, gid: 'g1' }, { id: 's', t: 'start', byHost: true, at: 3, gid: 'g1' }];
let S = B.snakes(sc, log, 4); ok(S.players[0].avatar === 'e:🦊' && S.players[1].avatar === photo, 'snakes keeps avatars');
let at = 10; for (let n = 0; n < 400 && S.phase !== 'over'; n++) { const cur = S.players[S.turn]; log.push({ id: 'r' + n, t: 'roll', pid: cur.pid, at: at++, gid: 'g1' }); S = B.snakes(sc, log, at); }
ok(S.phase === 'over', 'snakes game finishes'); ok(S.points[S.winner] >= 250, `snakes winner has win bonus (${S.points[S.winner]})`);
ok(Object.values(S.points).every((v) => v >= 0), 'snakes points never negative');
// ludo
const sl = { gid: 'g2', room: 'R', seed: 'seed2', createdAt: 0 };
const ll = [{ id: 'j1', t: 'join', pid: 'p1', name: 'Asha', at: 1, gid: 'g2' }, { id: 'j2', t: 'join', pid: 'p2', name: 'Ravi', at: 2, gid: 'g2' }, { id: 's', t: 'start', byHost: true, at: 3, gid: 'g2' }];
let L = B.ludo(sl, ll, 4); at = 10;
for (let n = 0; n < 3000 && L.phase !== 'over'; n++) {
  const cur = L.players[L.turn];
  if (L.phase === 'move') { const mv = B.ludoMoves(L, cur.color, L.roll); ll.push({ id: 'm' + n, t: 'move', pid: cur.pid, token: mv[mv.length - 1], at: at++, gid: 'g2' }); }
  else ll.push({ id: 'r' + n, t: 'roll', pid: cur.pid, at: at++, gid: 'g2' });
  L = B.ludo(sl, ll, at);
}
ok(Object.values(L.points).some((v) => v > 0), `ludo awards points (${JSON.stringify(L.points)}, phase ${L.phase})`);
// dash
const sd = { gid: 'g3', room: 'R', levels: [0, 1], limitMin: 6, createdAt: 0 };
const dl = [{ id: 'j1', t: 'join', pid: 'p1', name: 'Asha', at: 1, gid: 'g3', avatar: 'e:🐯' }, { id: 'j2', t: 'join', pid: 'p2', name: 'Ravi', at: 2, gid: 'g3' }, { id: 's', t: 'start', byHost: true, at: 3, gid: 'g3' }];
let D = B.dash(sd, dl, 4); const st = D.startAt;
dl.push({ id: 'f1', t: 'fin', pid: 'p1', level: 0, ms: 20000, coins: 5, stomps: 2, at: st + 20000, gid: 'g3' });
dl.push({ id: 'f2', t: 'fin', pid: 'p2', level: 0, ms: 18000, coins: 0, stomps: 0, at: st + 18000, gid: 'g3' });
D = B.dash(sd, dl, st + 21000);
ok(D.results.p1.points === 500 + 800 + 50 + 50, `dash points p1 = ${D.results.p1.points}`);
ok(D.results.p2.points === 500 + 820, `dash points p2 = ${D.results.p2.points}`);
ok(D.rank[0].pid === 'p1', 'dash ranks by points when levels are equal');
dl.push({ id: 'f3', t: 'fin', pid: 'p2', level: 1, ms: 30000, coins: 0, stomps: 0, at: st + 50000, gid: 'g3' });
D = B.dash(sd, dl, st + 51000); ok(D.rank[0].pid === 'p2', 'more levels cleared still ranks first');
dl.push({ id: 'f4', t: 'fin', pid: 'p1', level: 1, ms: 30000, coins: 99999, stomps: 9999, at: st + 52000, gid: 'g3' });
D = B.dash(sd, dl, st + 53000); ok(D.results.p1.done[1].coins === 999 && D.results.p1.done[1].stomps === 99, 'dash caps cheating coin/stomp counts');
process.exit(fails ? 1 : 0);
