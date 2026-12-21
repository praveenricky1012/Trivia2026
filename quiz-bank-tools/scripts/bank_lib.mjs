// Shared helpers for the M&C Trivia quiz bank: ids, validation and near-duplicate detection.
import { createHash } from 'node:crypto';
import { norm, keywords, jaccard, promptOf, duplicateReason, findDuplicate } from './dedupe.mjs';
export { norm, keywords, jaccard, duplicateReason, findDuplicate };

// Question pools. The Double-or-Nothing round has no pool of its own: it draws from all of them, hardest first.
export const ROUND_TYPES = ['rapid', 'factfiction', 'decode', 'office', 'brain', 'weird'];
export const DIFFICULTIES = ['easy', 'moderate', 'hard'];

export function makeId(q) {
  const h = createHash('sha1').update(norm(promptOf(q)) + '|' + norm(q.correctAnswer)).digest('hex');
  return 'q_' + h.slice(0, 10);
}

export function validate(q) {
  const errs = [];
  for (const f of ['category', 'roundType', 'question', 'correctAnswer', 'funFact', 'difficulty']) if (!q[f] || typeof q[f] !== 'string') errs.push(`missing ${f}`);
  const tf = q.format === 'tf';
  const n = tf ? 2 : 4;
  if (!Array.isArray(q.options) || q.options.length !== n) errs.push(`needs exactly ${n} options`);
  else {
    if (!q.options.includes(q.correctAnswer)) errs.push('correctAnswer is not one of the options');
    if (new Set(q.options.map(norm)).size !== n) errs.push('options repeat');
    if (tf && (q.options[0] !== 'Fact' || q.options[1] !== 'Fiction')) errs.push('fact-or-fiction options must be ["Fact", "Fiction"]');
  }
  if (q.roundType && !ROUND_TYPES.includes(q.roundType)) errs.push('unknown roundType ' + q.roundType);
  if (q.difficulty && !DIFFICULTIES.includes(q.difficulty)) errs.push('difficulty must be easy, moderate or hard');
  if (q.region && !['india', 'global'].includes(q.region)) errs.push('region must be india or global');
  return errs;
}
