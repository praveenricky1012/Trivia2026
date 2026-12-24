// Makes test/fixtures/test_bank.json: the same shape and mix as the real question bank (round types, regions,
// difficulty, formats, emoji puzzles) but with placeholder text, so the tests in the public repo need no real
// questions or answers. Run from source/ with the real bank exported from the organiser dashboard:
//   node scripts/make-test-bank.mjs path/to/bank.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const src = process.argv[2]; if (!src) { console.error('usage: node scripts/make-test-bank.mjs bank.json'); process.exit(1); }
const bank = JSON.parse(readFileSync(src, 'utf8'));
const qs = bank.questions.map((q, i) => {
  const n = i + 1, tf = q.format === 'tf';
  const options = tf ? ['Fact', 'Fiction'] : q.options.map((_, j) => `Option ${n}.${j + 1}`);
  const right = tf ? q.correctAnswer : options[Math.max(0, q.options.indexOf(q.correctAnswer))];
  const out = { id: 't_' + String(n).padStart(4, '0'), category: q.category, roundType: q.roundType, question: `Test question ${n} (${q.roundType}, ${q.region}, ${q.difficulty})`,
    options, correctAnswer: right, funFact: `Test fact ${n}.`, difficulty: q.difficulty, format: q.format, region: q.region };
  if (q.emoji) out.emoji = ['🎲 🎯', '🚀 🌙', '🍕 🎉', '🐘 🎈'][n % 4];
  return out;
});
mkdirSync('test/fixtures', { recursive: true });
writeFileSync('test/fixtures/test_bank.json', JSON.stringify({ version: bank.version || 4, updated: 'fixture', questions: qs }, null, 1) + '\n');
console.log(`test bank: ${qs.length} placeholder questions`);
