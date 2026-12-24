// One-off: move the v2 bank (112 questions) into the M&C Trivia round pools and give every question a difficulty.
// Question text and ids are unchanged, so the organiser's played history still applies.
import { readFileSync, writeFileSync } from 'node:fs';
import { validate } from './bank_lib.mjs';

const bank = JSON.parse(readFileSync('data/quiz_bank.json', 'utf8'));
const PROVERB = /Ghar ki|Bandar|Der aaye|pachhtaye|Naach na/;
const RAPID_LINGO = ['End of day', 'Out of office', "Too long; didn't read", 'As soon as possible'];
const RAPID_GK = ['Three', 'Blue', 'Hummingbird', 'Koala'];

// difficulty by correct answer (anything not listed: moderate)
const EASY = ['3 Idiots', 'The Lion King', 'Titanic', 'Dangal', 'Jurassic Park', 'Frozen', 'Spider-Man', 'Brainstorm', 'SAMOSA', 'BIRYANI', 'JALEBI', 'PANTRY',
  'Sunday', 'Ctrl + Chai', 'Pav Bhaji', 'Lassi', 'A keyboard', 'A towel', 'A candle', 'A cold', 'Your age', 'A clock', 'A river', 'A sponge', 'A bottle', 'An egg', 'A comb',
  'daal', 'adrak', 'offline', 'email', 'mute', 'screen', 'it', 'Its metal expands in the heat', 'Still edible', 'Koala', 'Hummingbird', 'They are neither pigs nor from Guinea',
  'Pigments in the food they eat', 'End of day', 'Out of office', 'Blind carbon copy', "Too long; didn't read", 'As soon as possible', 'Eddie Murphy', 'Taylor Swift', 'Disneyland', 'OpenAI'];
const HARD = ['Ducks in a row', 'APPRAISAL', 'SPREADSHEET', 'PROMOTION', 'Genghis Khan', 'A stamp', 'Switzerland', 'Cosmic latte', 'One day', 'Picasso and Monet', 'Male',
  'Virgin birth', 'The male platypus', 'Banana', 'Computers', 'The Michael Scott Paper Company', 'Parr', 'Jay-Z'];

for (const q of bank.questions) {
  const a = q.correctAnswer;
  if (q.category === 'Emoji Decoder' || q.category === 'Pop Culture') q.roundType = 'decode';
  else if (q.category === 'Finish the Phrase') { if (PROVERB.test(q.question)) { q.roundType = 'decode'; q.category = 'Desi Proverbs'; } else { q.roundType = 'office'; q.category = 'Office Lingo'; } }
  else if (q.category === 'Jumble Mumble') q.roundType = 'rapid';
  else if (q.category === 'Workplace Humour') { if (RAPID_LINGO.includes(a)) { q.roundType = 'rapid'; q.category = 'Office Lingo'; } else q.roundType = 'office'; }
  else if (q.category === 'Quick Riddles' || q.category === 'Odd One Out') q.roundType = 'brain';
  else if (q.category === 'Weird Facts' || q.category === 'Funny GK') { if (RAPID_GK.includes(a)) { q.roundType = 'rapid'; q.category = 'Quick GK'; } else q.roundType = 'weird'; }
  q.difficulty = EASY.includes(a) ? 'easy' : HARD.includes(a) ? 'hard' : 'moderate';
  q.format = 'mc';
  const errs = validate(q); if (errs.length) { console.error(q.id, errs); process.exit(1); }
}
bank.version = 3;
writeFileSync('data/quiz_bank.json', JSON.stringify(bank, null, 1));
const count = (f) => bank.questions.reduce((m, q) => ((m[f(q)] = (m[f(q)] || 0) + 1), m), {});
console.log('migrated', bank.questions.length, JSON.stringify(count((q) => q.roundType)), JSON.stringify(count((q) => q.difficulty)));
