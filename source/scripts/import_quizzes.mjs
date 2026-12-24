// Import new quizzes into the M&C Trivia quiz bank with strict duplicate checks.
// Usage: node scripts/import_quizzes.mjs data/fetched_YYYY-MM-DD.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { makeId, duplicateReason, validate } from './bank_lib.mjs';

const file = process.argv[2];
if (!file) { console.error('Give the file to import, e.g. node scripts/import_quizzes.mjs data/fetched_2026-12-08.json'); process.exit(1); }
const BANK = 'data/quiz_bank.json';
const bank = existsSync(BANK) ? JSON.parse(readFileSync(BANK, 'utf8')) : { version: 3, questions: [] };
const incoming = JSON.parse(readFileSync(file, 'utf8'));
const cands = Array.isArray(incoming) ? incoming : incoming.questions;
const before = bank.questions.length, today = new Date().toISOString().slice(0, 10);
const added = [], skipped = [], invalid = [];

for (const raw of cands) {
  const q = { category: raw.category, roundType: raw.roundType, question: String(raw.question || '').trim(), options: (raw.options || []).map((o) => String(o).trim()),
    correctAnswer: String(raw.correctAnswer || '').trim(), funFact: String(raw.funFact || '').trim(),
    difficulty: String(raw.difficulty || '').toLowerCase().replace('medium', 'moderate'), format: raw.format === 'tf' ? 'tf' : 'mc', region: raw.region === 'india' ? 'india' : 'global' };
  if (raw.emoji) q.emoji = raw.emoji; if (raw.letters) q.letters = raw.letters; if (raw.source) q.source = raw.source;
  const errs = validate(q);
  if (errs.length) { invalid.push({ question: q.question, errs }); continue; }
  const id = makeId(q);
  let dup = bank.questions.find((e) => e.id === id) ? { e: bank.questions.find((e) => e.id === id), why: 'same id' } : null;
  if (!dup) for (const e of bank.questions) { const why = duplicateReason(q, e); if (why) { dup = { e, why }; break; } }
  if (dup) { skipped.push({ question: q.question, matches: dup.e.question, inBatch: added.some((a) => a.id === dup.e.id), why: dup.why }); continue; }
  const entry = { id, ...q, addedOn: today };
  bank.questions.push(entry); added.push(entry);
}

bank.version = 3; bank.updated = new Date().toISOString();
writeFileSync(BANK, JSON.stringify(bank, null, 1));
// (no public quiz_bank.js any more: the game server hands the bank to the signed-in organiser only)
writeFileSync(`data/import_log_${today}.json`, JSON.stringify({ file, before, added: added.map((a) => ({ id: a.id, question: a.question })), skipped, invalid, total: bank.questions.length }, null, 1));

const count = (k) => bank.questions.reduce((m, q) => ((m[q[k]] = (m[q[k]] || 0) + 1), m), {});
console.log(`\nImported from ${file}`);
console.log(`  candidates checked : ${cands.length}`);
console.log(`  new unique added   : ${added.length}`);
console.log(`  duplicates skipped : ${skipped.length}`);
for (const s of skipped) console.log(`     - "${s.question}"\n       matches ${s.inBatch ? 'earlier in this batch' : 'bank'}: "${s.matches}" (${s.why})`);
if (invalid.length) { console.log(`  invalid, skipped   : ${invalid.length}`); for (const v of invalid) console.log(`     - "${v.question}": ${v.errs.join(', ')}`); }
console.log(`  bank before → after: ${before} → ${bank.questions.length}`);
console.log('  by round type      :', JSON.stringify(count('roundType')));
console.log('  by category        :', JSON.stringify(count('category')));
console.log('  by difficulty      :', JSON.stringify(count('difficulty')));
console.log('  by region         :', JSON.stringify(count('region')));
