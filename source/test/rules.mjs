import { readFileSync } from 'node:fs';
const src = readFileSync('src/questions.js', 'utf8').replace("import EMBEDDED from '../../quiz-bank-tools/data/quiz_bank.json';", "const EMBEDDED = " + readFileSync('../quiz-bank-tools/data/quiz_bank.json', 'utf8') + ";");
const Q = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const bank = Q.getBank(); const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
// 1. many games in a row: never a repeat, never an automatic reset
const played = new Set(); let games = 0, repeats = 0, sizes = [];
for (;;) { const { qs } = Q.buildGame(bank, Q.DEFAULT_PLAN, played, ['easy', 'moderate', 'hard']); if (!qs.length) break;
  const ids = qs.map((q) => q.id); if (new Set(ids).size !== ids.length) repeats++; for (const id of ids) { if (played.has(id)) repeats++; played.add(id); } games++; sizes.push(qs.length); }
ok(repeats === 0, `${games} games back to back, ${played.size} questions, 0 repeats within or across games (sizes ${sizes.join(',')})`);
ok(played.size === bank.questions.length, 'bank fully used before running out, then the game comes back empty instead of resetting');
// 2. difficulty filter
const hard = Q.buildGame(bank, { brain: 20, weird: 20 }, new Set(), ['hard']).qs; ok(hard.length > 0 && hard.every((q) => q.pub.difficulty === 'hard'), `Hard only: ${hard.length} questions, all hard`);
const em = Q.buildGame(bank, { rapid: 5, decode: 5 }, new Set(), ['easy', 'moderate']).qs; ok(em.every((q) => q.pub.difficulty !== 'hard'), 'Easy + Moderate: no hard questions');
// 3. up to 20 per round
const big = Q.buildGame(bank, Object.fromEntries(Q.THEMES.map((t) => [t.id, 20])), new Set(), ['easy', 'moderate', 'hard']);
ok(Q.THEMES.every((t) => big.qs.filter((q) => q.round === t.id).length <= 20) && big.qs.filter((q) => q.round === 'brain').length === 20, `20 per round accepted (${big.qs.length} total, short rounds: ${big.short.map((s) => s.id + ' ' + s.got).join(', ') || 'none'})`);
ok(Q.buildGame(bank, { brain: 25 }, new Set()).qs.length === 20, 'capped at 20 per round');
// 4. fact or fiction keeps Fact/Fiction order and only takes tf questions
const ff = Q.buildGame(bank, { factfiction: 20 }, new Set()).qs; ok(ff.every((q) => q.pub.tf && q.pub.options.join() === 'Fact,Fiction'), 'Fact or Fiction round: 2 options, Fact then Fiction');
// 5. Double-or-Nothing prefers hard
const rk = Q.buildGame(bank, { risk: 10 }, new Set()).qs; ok(rk.every((q) => q.risk) && rk.filter((q) => q.pub.difficulty === 'hard').length >= 9, `risk round: ${rk.filter((q) => q.pub.difficulty === 'hard').length}/10 hard`);
// 6. mid-game shuffle keeps shown questions and round sizes, draws only unplayed
const g = Q.buildGame(bank, Q.DEFAULT_PLAN, new Set()).qs; const pl = new Set(g.slice(0, 5).map((q) => q.id));
const s2 = Q.reshuffleRemaining(bank, g, 5, pl);
ok(s2.slice(0, 5).map((q) => q.id).join() === g.slice(0, 5).map((q) => q.id).join(), 'shuffle: questions already shown untouched');
ok(s2.map((q) => q.round).join() === g.map((q) => q.round).join(), 'shuffle: round order and sizes unchanged');
ok(s2.slice(5).every((q) => !pl.has(q.id)) && new Set(s2.map((q) => q.id)).size === s2.length, 'shuffle: no played or duplicate questions');
ok(s2.slice(5).map((q) => q.id).join() !== g.slice(5).map((q) => q.id).join(), 'shuffle: upcoming questions changed');
// 7. India / Global mix
const india = Q.buildGame(bank, { weird: 10, decode: 10 }, new Set(), null, 100).qs; ok(india.every((q) => q.pub.region === 'india'), `India-focused: ${india.length}/${india.length} India questions`);
const glob = Q.buildGame(bank, { weird: 10, decode: 10 }, new Set(), null, 0).qs; ok(glob.every((q) => q.pub.region === 'global'), `Global: ${glob.length}/${glob.length} global questions`);
const half = Q.buildGame(bank, { weird: 10, office: 10 }, new Set(), null, 50).qs; ok(half.filter((q) => q.pub.region === 'india').length === 10, `50/50: ${half.filter((q) => q.pub.region === 'india').length} India of ${half.length}`);
const emo = Q.buildGame(bank, { emoji: 20 }, new Set(), null, 50).qs; ok(emo.length === 20 && emo.every((q) => q.pub.big), 'Emoji Quiz: 20 emoji puzzles');
