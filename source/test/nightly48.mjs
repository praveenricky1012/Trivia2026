// The nightly job against the real Worker (wrangler dev --test-scheduled, with TRIVIA_TAPI/TRIVIA_OTDB pointing at a
// local stand-in): fresh Daily Challenge questions, new bank questions, no repeats when it runs again.
const B = process.env.BASE || 'http://localhost:8787', PW = process.env.PW || 'ci-only-test-password';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const r = await fetch(B + '/api/login', { method: 'POST', headers: { origin: B, 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.230' }, body: JSON.stringify({ password: PW }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
const bank = async () => (await (await fetch(B + '/api/qbank', { headers: { origin: B, cookie } })).json());
const before = (await bank()).questions.length;
const run = async () => { const x = await fetch(B + '/__scheduled?cron=31+18+*+*+*'); await new Promise((res) => setTimeout(res, 3000)); return x.status; };
ok((await run()) === 200, 'the nightly job runs');
const b1 = await bank();
ok(b1.refreshed && b1.refreshed.added >= 30 && b1.refreshed.added <= 40 && b1.questions.length === before + b1.refreshed.added, `the bank grew by ${b1.refreshed && b1.refreshed.added} new questions (was ${before}, now ${b1.questions.length})`);
ok(b1.questions.some((q) => q.roundType === 'factfiction' && /Mock fact/.test(q.question)) && b1.questions.some((q) => q.region === 'india' && q.credit), 'new questions cover Fact or Fiction and India-focused rounds, with credit to the source');
const daily = await (await fetch(B + '/api/daily/info', { headers: { origin: B } })).json();
ok(daily.count === 10, `today's Daily Challenge is ready (${daily.day})`);
await run();
const b2 = await bank(), texts = b2.questions.map((q) => (q.question + '|' + (q.emoji || '') + '|' + q.correctAnswer).toLowerCase());   // emoji puzzles share a prompt, so the emoji and answer count too
ok(new Set(texts).size === texts.length, `running again adds only questions not already in the bank (${b2.refreshed.added} more, no repeated question in ${texts.length})`);
const st = await fetch(B + '/api/daily/prepare', { method: 'POST', headers: { origin: B, 'x-raxy-internal': 'nightly', 'content-type': 'application/json' }, body: '{}' });
ok(st.status === 404, 'the nightly-only route cannot be called from the website');
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
