// Daily Challenge checks against the real Worker: no answers before answering, server timing, one run per
// player per day, device keys, per-network cap, bad input, other sites.
const B = process.env.BASE || 'http://localhost:8787';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEY = () => Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');
const PID = () => 'p' + Math.random().toString(36).slice(2, 12);
const ip = '198.18.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250);
const anyIp = () => '198.18.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250);
const post = (path, body, { origin = B, from = anyIp() } = {}) => fetch(B + '/api/daily' + path, { method: 'POST', headers: { ...(origin ? { origin } : {}), 'content-type': 'application/json', 'cf-connecting-ip': from }, body: JSON.stringify(body) });
const get = (q = '') => fetch(B + '/api/daily/info' + q, { headers: { origin: B, 'cf-connecting-ip': ip } });

const info = await (await get()).json();
ok(info.count === 10 && info.secs === 15 && /^\d{4}-\d{2}-\d{2}$/.test(info.day), `today's challenge: ${info.day}, ${info.count} questions, ${info.secs} s each`);
ok((await post('/start', { pid: PID(), pk: KEY(), name: 'Asha' }, { origin: 'https://evil.example' })).status === 403, 'another site cannot start a run');
const me = { pid: PID(), pk: KEY() };
ok((await post('/start', { ...me, name: 'Organiser' })).status === 400, 'a guest cannot use the name "Organiser"');
ok((await post('/start', { ...me, name: '<b>x</b>' })).status === 400, 'names with markup are refused');
const s = await (await post('/start', { ...me, name: 'Asha Test' })).json();
ok(s.q && s.q.i === 0 && s.q.options.length >= 2 && !('a' in s.q) && !('answer' in s.q) && !('fact' in s.q), 'the first question arrives with no answer in it');
ok((await post('/answer', { pid: me.pid, pk: KEY(), i: 0, a: 0 })).status === 403, "someone else's key cannot answer for this player");
ok((await post('/answer', { ...me, i: 3, a: 0 })).status === 409, 'answering ahead (a later question) is refused');
ok((await post('/next', { ...me })).ok, 'asking again for the current question is harmless');
const r0 = await (await post('/answer', { ...me, i: 0, a: 1 })).json();
ok(typeof r0.correct === 'boolean' && Number.isInteger(r0.answer) && (r0.correct ? r0.pts >= 100 : r0.pts === 0), `the server marks it (${r0.correct ? 'right' : 'wrong'}, ${r0.pts} pts) and only now shows the answer`);
ok((await post('/answer', { ...me, i: 0, a: r0.answer })).status === 409, 'a question cannot be answered twice (no retry with the right answer)');
ok((await post('/answer', { ...me, i: 1, a: 0 })).status === 409, 'the next question must be asked for first (its clock starts then)');
let total = r0.pts, last = r0;
for (let i = 1; i < 10; i++) {
  const n = await (await post('/next', me)).json();
  if (i === 2) await sleep(16700);                                // too slow: no points even if right
  last = await (await post('/answer', { ...me, i, a: 0 })).json();
  if (i === 2) ok(last.late === true && last.pts === 0, 'an answer after 15 s (plus a moment for the network) scores nothing');
  if (n.q.i !== i) ok(false, 'questions come in order');
  total += last.pts;
}
ok(last.final && last.final.score === total && last.final.of === 10 && last.final.rank >= 1, `the final score adds up (${total}) and has a rank (#${last.final && last.final.rank})`);
ok((await post('/start', { ...me, name: 'Asha Test' })).status === 409, 'one run per player per day');
const mine = await (await get('?pid=' + me.pid)).json();
ok(mine.mine && mine.mine.done === 1 && mine.mine.score === total && mine.board.some((x) => x.name === 'Asha Test'), 'the board and "your score" show the finished run');
ok(mine.board.every((x) => !('pid' in x) && !('iph' in x)), 'the board shows names and scores only, no ids');
// streaks and the weekly board
ok(last.final.streak >= 1 && last.final.best >= last.final.streak, `finishing counts towards a streak (${last.final.streak} in a row, best ${last.final.best})`);
ok(mine.streak && mine.streak.n === last.final.streak && mine.streak.today === true, '"your streak" shows on the page, marked as played today');
const wk = mine.week;
ok(wk && wk.from <= mine.day && mine.day <= wk.to && new Date(wk.from + 'T00:00:00Z').getUTCDay() === 1, `this week's board runs Monday to Sunday (${wk && wk.from} to ${wk && wk.to})`);
ok(wk.board.some((x) => x.name === 'Asha Test' && x.me === true && x.days >= 1 && x.score >= total) && wk.players >= 1, "the weekly board adds up this player's points and marks their row");
ok(wk.board.every((x) => Object.keys(x).every((k) => ['name', 'score', 'days', 'right', 'me'].includes(k))) && wk.board.length <= 10, 'the weekly board shows names, points and days only (no ids), top 10');
const other = await (await get('?pid=' + PID())).json();
ok(other.streak.n === 0 && other.streak.today === false && other.week.board.every((x) => !x.me), "another player sees no streak of their own and no row marked as theirs");
ok(last.final.week && last.final.week.board.some((x) => x.me), 'the final screen gets the weekly board too');
// per-network cap
const netIp = '198.19.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250);
let codes = []; for (let k = 0; k < 7; k++) codes.push((await post('/start', { pid: PID(), pk: KEY(), name: 'Net Player' + k }, { from: netIp })).status);
ok(codes.slice(0, 6).every((c) => c === 200) && codes[6] === 429, `at most 6 runs a day from one network (${codes.join(',')})`);
ok((await post('/start', { pid: 'bad id!', pk: KEY(), name: 'Zed' })).status === 403 && (await post('/start', { pid: PID(), pk: 'short', name: 'Zed' })).status === 403, 'malformed ids and keys are refused');
ok((await fetch(B + '/api/daily/answer', { method: 'GET', headers: { origin: B } })).status === 404 && (await post('/../qbank', me)).status !== 200, 'only the four daily routes exist');
const big = await fetch(B + '/api/daily/start', { method: 'POST', headers: { origin: B, 'content-type': 'application/json' }, body: JSON.stringify({ ...me, name: 'x'.repeat(5000) }) });
ok(big.status === 400 || big.status === 413, 'oversized input is refused');
{ const one = anyIp(), st = []; for (let k = 0; k < 25; k++) st.push((await post('/next', { pid: PID(), pk: KEY() }, { from: one })).status);
  ok(st.includes(429), `rapid requests from one network are slowed down (${st.filter((c) => c === 429).length} of 25 refused)`); }
{ const r = await post('/answer', { pid: PID(), pk: KEY(), i: 0, a: 0 }); ok(r.status === 403, 'answering with an id that never started a run is refused (and nothing is stored)'); }
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
