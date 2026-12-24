// Crowd Mode: spectators back a winner before (or just after) the game starts. Shared by the server, which
// refuses picks from players and late picks, and by the screens, which show the crowd's favourite and who called it.
export const CROWD_WINDOW = 90000;   // picks stay open for 90 s after the start
const TEAM_GAMES = new Set(['tank', 'turbo']);

// what the crowd can back: teams in team games and the quiz, otherwise players
export function crowdOptions(S) {
  if (!S) return [];
  const trivia = !Array.isArray(S.players);
  if (trivia || TEAM_GAMES.has(S.game)) return (S.teams || []).map((t) => ({ id: String(t.id), label: t.name, color: t.color || null }));
  return S.players.map((p) => ({ id: p.pid, label: p.name, color: p.color || null }));
}
export const isPlayer = (S, pid) => !!S && (Array.isArray(S.players) ? S.players.some((p) => p.pid === pid) : !!(S.players[pid] && !S.players[pid].spect));
export const startedAt = (S) => (S && (S.startAt || S.startedAt)) || null;
export const isOver = (S) => !!S && (S.phase === 'over' || S.phase === 'final');
export function crowdOpen(S, now) {
  if (!S || isOver(S)) return false;
  const t = startedAt(S); return !t || now < t + CROWD_WINDOW;
}
// the official winner as an option id (null while playing or on a draw)
export function crowdWinner(S) {
  if (!isOver(S)) return null;
  if (Array.isArray(S.players)) return S.winner ? String(S.winner) : null;
  const teams = (S.teams || []).slice().sort((a, b) => (S.scores[b.id] || 0) - (S.scores[a.id] || 0));
  if (!teams.length) return null;
  if (teams.length > 1 && (S.scores[teams[0].id] || 0) === (S.scores[teams[1].id] || 0)) return null;
  return String(teams[0].id);
}
// everyone's last pick in this game; counts per option; who called it
export function crowdTally(S, log) {
  const picks = {};
  for (const e of log || []) if (e && e.t === 'crowd' && (!e.gid || !S.gid || e.gid === S.gid)) picks[e.pid] = { pick: e.pick, name: e.name || 'Spectator', at: e.at };
  const counts = {}; for (const p of Object.values(picks)) counts[p.pick] = (counts[p.pick] || 0) + 1;
  const total = Object.keys(picks).length, win = crowdWinner(S);
  const callers = win ? Object.entries(picks).filter(([, p]) => p.pick === win).map(([pid, p]) => ({ pid, name: p.name })) : [];
  const fav = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return { picks, counts, total, winner: win, callers, favourite: fav ? fav[0] : null };
}
