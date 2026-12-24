// Splits off a small public question set for the practice demo (which runs entirely in the page).
// The game server leaves these questions out of real games, so knowing them gives no advantage.
import { readFileSync, writeFileSync } from 'node:fs';
const bank = JSON.parse(readFileSync(process.argv[2] || 'data/quiz_bank.json', 'utf8'));   // the bank exported from the organiser dashboard
const ok = (q) => q && q.id && Array.isArray(q.options) && q.options.includes(q.correctAnswer);
const sorted = bank.questions.filter(ok).slice().sort((a, b) => (a.id < b.id ? -1 : 1));
const pick = [], taken = new Set();
for (const q of sorted) if (q.emoji && pick.filter((x) => x.emoji).length < 15) { pick.push(q); taken.add(q.id); }
for (const t of ['weird', 'decode', 'factfiction', 'office', 'brain', 'rapid']) {
  let n = 0; for (const q of sorted) if (!taken.has(q.id) && q.roundType === t && n < 4) { pick.push(q); taken.add(q.id); n++; }
}
writeFileSync('data/demo_bank.json', JSON.stringify({ version: bank.version || 1, demo: true, questions: pick }) + '\n');
console.log('demo bank:', pick.length, 'questions (left out of real games)');
