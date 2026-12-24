// Fresh questions every day: mapping from the public sites, junk dropped, and thirty simulated days with no
// Daily Challenge question ever repeated.
import { mapTriviaApi, mapOpenTdb, pickFresh, fingerprint } from '../server/refresh.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const tq = (k, extra = {}) => ({ category: k % 3 ? 'general_knowledge' : 'film_and_tv', question: { text: `Which made-up thing number ${k} is the ${k % 7} kind?` }, correctAnswer: `Right ${k}`, incorrectAnswers: [`Wrong ${k}a`, `Wrong ${k}b`, `Wrong ${k}c`], difficulty: ['easy', 'medium', 'hard'][k % 3], regions: k % 2 ? ['IN'] : [], ...extra });
const m = mapTriviaApi([tq(1), tq(2), { question: { text: 'broken' } }, tq(3, { incorrectAnswers: ['a', 'a', 'b'] }), tq(4, { correctAnswer: 'Wrong 4a' })], true);
ok(m.length === 2 && m.every((q) => q.options.length === 4 && q.options.includes(q.correctAnswer)), `The Trivia API: good questions kept, broken ones dropped (${m.length} of 5)`);
const pop = mapTriviaApi([tq(6)], false)[0], longQ = mapTriviaApi([tq(7, { question: { text: 'A much longer made-up question that runs well past eighty characters to land in the weird facts round?' } })], false)[0];
ok(m[0].region === 'india' && m[0].roundType === 'rapid' && pop.roundType === 'decode' && pop.region === 'global' && longQ.roundType === 'weird', 'regions and rounds are set from the source (India batch, pop culture, long questions)');
const o = mapOpenTdb({ results: [{ type: 'boolean', question: encodeURIComponent('The sun is a star.'), correct_answer: 'True', difficulty: 'easy', category: 'Science%3A%20Nature' }, { type: 'multiple', question: 'x' }] });
ok(o.length === 1 && o[0].format === 'tf' && o[0].correctAnswer === 'Fact' && o[0].roundType === 'factfiction', 'Open Trivia DB true/false becomes Fact or Fiction');
ok(fingerprint('What is  X?', 'Y') === fingerprint('what is x', 'y'), 'the same question with different spacing or case has the same fingerprint');
// thirty days: each day the sites return 60 random questions from a pool of 600; nothing may repeat
const pool = mapTriviaApi(Array.from({ length: 600 }, (_, k) => tq(k + 10)), true);
const seen = new Set(); let repeats = 0, short = 0, mix = true;
for (let day = 0; day < 30; day++) {
  const today = Array.from({ length: 60 }, () => pool[Math.floor(Math.random() * pool.length)]);
  const pick = pickFresh(today, seen);
  if (pick.length < 10) short++;
  for (const q of pick) { if (seen.has(q.fp)) repeats++; seen.add(q.fp); }
  if (pick.filter((q, i) => i % 2 === 0).length && !pick.some((q) => q)) mix = false;
}
ok(repeats === 0, `30 days, ${seen.size} questions used, 0 repeats`);
ok(short <= 2, `almost every day gets a full set of 10 (${30 - short} of 30)`);
const one = pickFresh([...pool.slice(0, 30), ...pool.slice(0, 30)], new Set());
ok(new Set(one.map((q) => q.fp)).size === one.length, 'duplicates inside one day are dropped');
ok(one.every((q) => !('correctAnswer' in q)) && one.every((q) => Number.isInteger(q.a) && q.a >= 0), 'Daily questions keep the answer index for the server only');
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
