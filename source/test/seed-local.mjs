// Local test runs only: log in to the local Worker and load the placeholder question bank (no real questions),
// so the quiz tests have questions to play with. Usage: PW=<local password> node test/seed-local.mjs
import { readFileSync } from 'node:fs';
const B = process.env.BASE || 'http://localhost:8787', PW = process.env.PW || 'ci-only-test-password';
const r = await fetch(B + '/api/login', { method: 'POST', headers: { origin: B, 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.199' }, body: JSON.stringify({ password: PW }) });
if (!r.ok) { console.error('login failed', r.status); process.exit(1); }
const cookie = (r.headers.get('set-cookie') || '').split(';')[0], { csrf } = await r.json();
const qs = JSON.parse(readFileSync(new URL('./fixtures/test_bank.json', import.meta.url), 'utf8')).questions;
let total = 0;
for (let i = 0; i < qs.length; i += 120) {
  const x = await fetch(B + '/api/qbank/import', { method: 'POST', headers: { origin: B, cookie, 'x-csrf-token': csrf, 'content-type': 'application/json' }, body: JSON.stringify({ questions: qs.slice(i, i + 120) }) });
  total = (await x.json()).total;
}
console.log('local bank:', total, 'placeholder questions');
