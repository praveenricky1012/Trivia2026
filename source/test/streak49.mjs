// Daily Challenge streaks and weeks: days in a row, a missed day starting over, the best streak kept, streaks
// rebuilt from older runs, and Monday-to-Sunday weeks (India dates), including across month and year ends.
import { addDays, weekOf, nextStreak, liveStreak, fromHistory, isDay } from '../server/streak.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok(addDays('2026-12-31', 1) === '2027-01-01' && addDays('2027-03-01', -1) === '2027-02-28' && addDays('2028-03-01', -1) === '2028-02-29', 'days step across month, year and leap-year ends');
ok(isDay('2026-12-26') && !isDay('2026-02-30') && !isDay('26-12-2026') && !isDay(null) && !isDay("2026-12-26' OR 1=1"), 'only real YYYY-MM-DD dates count as days');

// weeks run Monday to Sunday
ok(eq(weekOf('2026-12-26'), { from: '2026-12-21', to: '2026-12-27' }), 'a Saturday belongs to the week starting the Monday before');
ok(eq(weekOf('2026-12-21'), { from: '2026-12-21', to: '2026-12-27' }) && eq(weekOf('2026-12-27'), { from: '2026-12-21', to: '2026-12-27' }), 'Monday starts the week and Sunday ends it');
ok(eq(weekOf('2026-12-30'), { from: '2026-12-28', to: '2027-01-03' }), 'a week can cross into the new year');
let allWeeks = true; for (let k = 0; k < 400; k++) { const d = addDays('2026-01-01', k), w = weekOf(d); if (!(w.from <= d && d <= w.to && addDays(w.from, 6) === w.to && new Date(w.from + 'T00:00:00Z').getUTCDay() === 1)) allWeeks = false; }
ok(allWeeks, 'every day of 400 sits inside its own seven-day, Monday-first week');

// streaks
let row = null;
for (const d of ['2026-12-20', '2026-12-21', '2026-12-22']) row = nextStreak(row, d);
ok(eq(row, { last: '2026-12-22', n: 3, best: 3 }), 'three days in a row make a 3-day streak');
ok(eq(nextStreak(row, '2026-12-22'), row), 'finishing twice on the same day changes nothing');
const broken = nextStreak(row, '2026-12-24');
ok(eq(broken, { last: '2026-12-24', n: 1, best: 3 }), 'a missed day starts the streak over at 1 and keeps the best');
ok(liveStreak(row, '2026-12-22') === 3 && liveStreak(row, '2026-12-23') === 3 && liveStreak(row, '2026-12-24') === 0 && liveStreak(null, '2026-12-24') === 0, 'a streak shows today and tomorrow (still savable), then drops to 0');
ok(nextStreak({ last: '2026-12-31', n: 9, best: 9 }, '2027-01-01').n === 10, 'a streak carries over New Year');

// rebuilt from older runs (players who played before streaks were kept)
ok(eq(fromHistory(['2026-12-25', '2026-12-24', '2026-12-26']), { last: '2026-12-26', n: 3, best: 3 }), 'older runs in any order rebuild the streak');
ok(eq(fromHistory(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-25', '2026-12-26']), { last: '2026-12-26', n: 2, best: 3 }), 'a gap in older runs rebuilds both the current and the best streak');
ok(fromHistory([]) === null && fromHistory(['nonsense', '2026-12-24', '2026-12-24']).n === 1, 'no runs means no streak; junk and repeats are ignored');

console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
