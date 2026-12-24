// Raxy-Gaming.PK: the always-live game core.
// The whole game is a pure function of (script, event log, time). Every device (and the optional backend)
// runs the same code, so they all agree on the current question, the timer and the scores, with no single
// browser needed to keep the game moving. The organiser's tab can sleep or close: the schedule keeps running.
import { themeOf, streakMult, RISK_LOSS } from './questions.js';
import { cleanAvatar } from './boards.js';

export const INTRO_MS = 3800;
export const LATE_GRACE = 1500;        // an answer may arrive up to this late (network), stamped before the deadline
export const MAX_TEAMS = 6;
export const TEAM_IDS = ['A', 'B', 'C', 'D', 'E', 'F'];
const REACT = {
  all: ['Full marks! Is this a team of geniuses? 🤯', 'Everyone got it. Suspicious… 🕵️', 'Shabaash, all of you! 🎉', 'Too easy for this lot 😎'],
  most: ['Big brain energy! 🧠', 'Arre wah! Most of you nailed it 👏', 'Somebody give them a raise 💸', 'Sharp crowd today ✨'],
  some: ['A few heroes saved the day 🦸', 'Close fight on that one 🥊', 'Half the room is googling now 📱', 'Respect to the ones who knew 🙌'],
  none: ['Bilkul galat! Every single one 🙈', 'Even the intern knew that… 😅', "Ouch. Let's circle back on that one 🔁", 'Nobody? Not even a lucky guess? 🎲'],
};
// deterministic "random" so every device picks the same witty line
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; }
const pickBy = (arr, key) => arr[hash(key) % arr.length];

// The answer key travels with the script so any device can take over as referee. It is scrambled, not secret.
export function scramble(obj, key) { const s = unescape(encodeURIComponent(JSON.stringify(obj))); let o = ''; for (let i = 0; i < s.length; i++) o += String.fromCharCode(s.charCodeAt(i) ^ key.charCodeAt(i % key.length)); return btoa(o); }
export function unscramble(str, key) { const s = atob(str); let o = ''; for (let i = 0; i < s.length; i++) o += String.fromCharCode(s.charCodeAt(i) ^ key.charCodeAt(i % key.length)); return JSON.parse(decodeURIComponent(escape(o))); }

/* Timeline: intro (on a new round) → question → reveal, for every question. The organiser's "next" or the
   referee's "everyone answered" event can end a segment early. Nothing waits for a click. */
export function timeline(script, log) {
  const startEv = log.find((e) => e.t === 'start' && e.gid === script.gid);
  if (!startEv) return null;
  const adv = new Map();
  for (const e of log) if (e.t === 'adv' && e.gid === script.gid) { const k = e.seg; if (!adv.has(k) || e.at < adv.get(k)) adv.set(k, e.at); }
  const endEv = log.filter((e) => e.t === 'end' && e.gid === script.gid).sort((a, b) => a.at - b.at)[0];
  const segs = []; let t = startEv.at;
  script.qs.forEach((q, i) => {
    const parts = [];
    if (i === 0 || script.qs[i - 1].round !== q.round) parts.push(['intro', INTRO_MS]);
    parts.push(['q', q.secs * 1000]); parts.push(['rev', script.revealMs]);
    for (const [k, dur] of parts) {
      const id = `${k}${i}`; let end = t + dur; const a = adv.get(id);
      if (a != null && a >= t && a < end) end = Math.max(t, a);
      segs.push({ id, k, i, start: t, end }); t = end;
    }
  });
  const finalAt = endEv && endEv.at < t ? endEv.at : t;
  return { segs: segs.filter((s) => s.start < finalAt).map((s) => (s.end > finalAt ? { ...s, end: finalAt } : s)), startAt: startEv.at, finalAt };
}

/* Full state at time `now` (answers included). publicView() strips what players must not see yet. */
export function compute(script, logIn, now) {
  const log = logIn.filter((e) => !e.gid || e.gid === script.gid).slice().sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const teams = script.teams.map((t) => ({ ...t }));
  const S = {
    v: 4, gid: script.gid, room: script.room, title: script.title, teams, teamMode: script.teamMode, maxPlayers: script.maxPlayers,
    roster: script.roster.slice(), diffs: script.diffs, mix: script.mix, mode: script.mode || 'trivia', label: script.label,
    players: {}, scores: {}, bonus: {}, rejects: {}, kicked: [], kickedNames: {}, ready: {}, vmuted: {}, muteAll: false, pairs: {}, feed: [], roundStats: {}, history: [], plan: [], queue: script.queue || null,
    phase: 'lobby', q: null, intro: null, reveal: null, answered: {}, risked: {}, total: script.qs.length, i: -1, segEnd: null, now,
    hostKey: script.hostKey || null, revealMs: script.revealMs,
  };
  for (const t of teams) { S.bonus[t.id] = t.start || 0; }
  const feed = (at, text) => { S.feed.unshift({ at, text }); if (S.feed.length > 14) S.feed.pop(); };
  const teamIds = () => S.teams.map((t) => t.id);
  const members = (team) => Object.entries(S.players).filter(([, p]) => p.team === team);
  const smallest = (except) => teamIds().filter((t) => t !== except).sort((a, b) => members(a).length - members(b).length || (a < b ? -1 : 1))[0] || null;
  const cap = () => Math.ceil(S.maxPlayers / Math.max(1, S.teams.length));
  const tName = (id) => (S.teams.find((t) => t.id === id) || { name: 'Team ' + id }).name;
  const rosterEntry = (name) => S.roster.find((r) => r.name.toLowerCase() === String(name).toLowerCase());
  // players carried over from the previous game keep their name and team
  for (const [pid, c] of Object.entries(script.carry || {})) S.players[pid] = { name: c.name, team: c.team && teamIds().includes(c.team) ? c.team : null, score: 0, streak: 0, best: 0, correct: 0, joinedAt: script.createdAt, carried: true };

  const tl = timeline(script, log);
  if (tl) { S.plan = []; let start = 0; for (const r of script.plan || []) { S.plan.push({ ...r, start }); start += r.count; } }
  const answers = {};   // qid → pid → {a, at, risk}
  const apply = (e) => {
    const p = S.players[e.pid];
    switch (e.t) {
      case 'join': {
        if (S.kicked.includes(e.pid) || Object.values(S.kickedNames).includes(String(e.name || '').trim().toLowerCase())) { S.rejects[e.pid] = 'The organiser removed you from this game.'; return; }
        const name = String(e.name || '').trim().slice(0, 40); if (!name) return;
        const entry = S.roster.length ? rosterEntry(name) : { name, team: null };
        if (!entry) { S.rejects[e.pid] = 'That name is not on the player list.'; return; }
        delete S.rejects[e.pid];
        const holder = Object.entries(S.players).find(([id, pl]) => id !== e.pid && pl.name.toLowerCase() === entry.name.toLowerCase());
        if (holder) {   // a placeholder the organiser added, or the same person on a new device: take over the spot
          S.players[e.pid] = { ...holder[1], placeholder: false, avatar: cleanAvatar(e.avatar) || holder[1].avatar }; delete S.players[holder[0]];
          for (const qa of Object.values(answers)) if (qa[holder[0]]) { qa[e.pid] = qa[holder[0]]; delete qa[holder[0]]; }
          feed(e.at, holder[1].placeholder ? `${entry.name} joined ${tName(S.players[e.pid].team)} 👋` : `${entry.name} is back 🔄`); return;
        }
        if (p) { if (S.phase === 'lobby') p.name = entry.name; if (cleanAvatar(e.avatar)) p.avatar = cleanAvatar(e.avatar); if (p.spect && !p.specByHost) { p.spect = false; feed(e.at, `${p.name} is playing again 🎮`); } return; }
        const count = Object.values(S.players).filter((x) => !x.placeholder).length;
        if (count >= S.maxPlayers) { S.rejects[e.pid] = `The game is full (${S.maxPlayers} players).`; return; }
        let t = entry.team && teamIds().includes(entry.team) ? entry.team : null;
        if (!t) {
          if (S.teamMode === 'auto' || (S.teamMode === 'choose' && !teamIds().includes(e.team))) t = smallest();
          else if (S.teamMode === 'choose') t = members(e.team).length < cap() ? e.team : smallest(e.team);
        }
        const late = S.phase !== 'lobby' && S.phase !== 'final';
        S.players[e.pid] = { name: entry.name, team: t, score: 0, streak: 0, best: 0, correct: 0, joinedAt: e.at, late, avatar: cleanAvatar(e.avatar) };
        feed(e.at, `${entry.name} joined${t ? ' ' + tName(t) : ''}${late ? ' mid-game' : ''} 👋`); return;
      }
      case 'team': {
        if (!p || S.teamMode !== 'choose' || S.phase !== 'lobby') return;
        const forced = rosterEntry(p.name); if (forced && forced.team) return;
        if (teamIds().includes(e.team) && members(e.team).length < cap()) p.team = e.team; return;
      }
      case 'ready': if (p && S.phase === 'lobby') S.ready[e.pid] = !!e.on; return;
      // watch instead of play: answers stop counting, points so far stay with the team
      case 'spec': {
        const id = e.byHost ? e.target : e.pid, pl = S.players[id]; if (!pl || pl.spect) return;
        pl.spect = true; pl.specByHost = !!e.byHost; delete S.ready[id]; feed(e.at, `${pl.name} is now watching 👁️`); return;
      }
      case 'admit': { const pl = S.players[e.target]; if (pl && pl.spect) { pl.spect = false; pl.specByHost = false; feed(e.at, `${pl.name} is back in the game ➕`); } return; }
      case 'vmute': if (e.on) S.vmuted[e.target] = true; else delete S.vmuted[e.target]; return;
      case 'vmuteAll': S.muteAll = !!e.on; if (!e.on) S.vmuted = {}; feed(e.at, e.on ? 'The organiser muted everyone 🔇' : 'Voice is open again 🎙️'); return;
      // team up: ask a teammate, they accept, and both land on the same team (lobby, choose-your-team games)
      case 'pair': {
        const to = S.players[e.to]; if (!p || !to || e.to === e.pid || S.phase !== 'lobby' || S.teamMode !== 'choose') return;
        if (p.team && p.team === to.team) return;
        S.pairs[e.pid] = e.to; return;
      }
      case 'pairNo': if (S.pairs[e.from] === e.pid) delete S.pairs[e.from]; return;
      case 'pairOk': {
        const from = S.players[e.from]; if (!p || !from || S.pairs[e.from] !== e.pid || S.phase !== 'lobby') return;
        delete S.pairs[e.from];
        const fixed = (pl) => { const r = rosterEntry(pl.name); return r && r.team; };
        const room = (t, extra) => members(t).length + extra <= cap();
        let t = null;
        if (from.team && !fixed(p) && room(from.team, 1)) { p.team = from.team; t = from.team; }
        else if (p.team && !fixed(from) && room(p.team, 1)) { from.team = p.team; t = p.team; }
        else if (!fixed(p) && !fixed(from)) { t = teamIds().find((id) => members(id).filter(([pid]) => pid !== e.pid && pid !== e.from).length + 2 <= cap()) || null; if (t) { p.team = t; from.team = t; } }
        feed(e.at, t ? `${from.name} and ${p.name} teamed up in ${tName(t)} 🤝` : `No team has room for ${from.name} and ${p.name} together`);
        return;
      }
      case 'ans': {
        if (!p || !p.team || p.spect) return;
        (answers[e.qid] = answers[e.qid] || {});
        if (!answers[e.qid][e.pid]) answers[e.qid][e.pid] = { a: String(e.a == null ? '' : e.a).slice(0, 80), at: e.at, recv: e.recv || e.at, risk: !!e.risk };
        return;
      }
      // organiser events (signed by the organiser's key, checked before they reach the log)
      case 'add': {
        const name = String(e.name || '').trim().slice(0, 40); if (!name || Object.values(S.players).some((x) => x.name.toLowerCase() === name.toLowerCase())) return;
        const team = teamIds().includes(e.team) ? e.team : smallest();
        if (S.roster.length && !rosterEntry(name)) S.roster.push({ name, team: null });
        const pts = Math.max(0, Math.min(100000, Math.round(Number(e.pts) || 0)));
        S.players[e.newPid] = { name, team, placeholder: true, score: pts, start: pts, streak: 0, best: 0, correct: 0, joinedAt: e.at, late: S.phase !== 'lobby' };
        feed(e.at, `${name} added to ${tName(team)}${pts ? ` with ${pts} points` : ''} ➕`); return;
      }
      case 'addTeam': {
        if (S.teams.length >= MAX_TEAMS || teamIds().includes(e.team)) return;
        const pts = Math.max(0, Math.min(100000, Math.round(Number(e.pts) || 0)));
        S.teams.push({ id: e.team, name: String(e.name || 'Team ' + e.team).slice(0, 30), start: pts }); S.bonus[e.team] = (S.bonus[e.team] || 0) + pts;
        feed(e.at, `New team: ${e.name}${pts ? ` (starts on ${pts})` : ''} 🚩`); return;
      }
      case 'move': if (S.players[e.target]) { S.players[e.target].team = teamIds().includes(e.team) ? e.team : null; feed(e.at, `${S.players[e.target].name} moved to ${tName(e.team)}`); } return;
      case 'kick': if (!S.kicked.includes(e.target)) S.kicked.push(e.target);
        if (S.players[e.target]) { feed(e.at, `${S.players[e.target].name} was removed by the organiser`); S.kickedNames[e.target] = S.players[e.target].name.toLowerCase(); delete S.players[e.target]; delete S.ready[e.target]; } return;
      case 'unkick': S.kicked = S.kicked.filter((x) => x !== e.target); delete S.kickedNames[e.target]; return;
      case 'shuffleTeams': for (const [pid, t] of Object.entries(e.assign || {})) if (S.players[pid] && teamIds().includes(t)) S.players[pid].team = t; feed(e.at, 'Teams shuffled 🔀'); return;
      case 'start': feed(e.at, 'Game started! 🚀'); return;
      case 'end': feed(e.at, 'The organiser ended the game 🏁'); return;
      case 'shuffleQs': feed(e.at, 'Upcoming questions shuffled 🔀'); return;
      default:
    }
  };

  // grade a question at its deadline
  const grade = (i, seg) => {
    const q = script.qs[i], key = script.key && script.key[q.id];
    if (!key) return null;
    const qa = answers[q.id] || {}; const dur = q.secs * 1000;
    const qStart = seg.start, qEnd = seg.end, correct = [], pts = {}, detail = {}, picks = {};
    for (const [pid, p] of Object.entries(S.players)) {
      if (!p.team || p.spect) continue;
      const a = qa[pid];
      const valid = a && a.at <= qEnd + LATE_GRACE && a.at >= qStart - 1000;
      if (valid) picks[a.a] = (picks[a.a] || 0) + 1;
      if (valid && Number(a.a) === key.index) {
        p.streak = (p.streak || 0) + 1; p.best = Math.max(p.best || 0, p.streak); p.correct = (p.correct || 0) + 1;
        const at = Math.max(qStart, Math.min(a.at, qStart + dur));
        const speed = Math.round(50 * Math.max(0, Math.min(1, (qStart + dur - at) / dur)));
        const sm = streakMult(p.streak), rm = a.risk && q.risk ? 2 : 1;
        pts[pid] = Math.round((100 + speed) * q.mult * sm * rm); p.score += pts[pid];
        detail[pid] = { speed, mult: q.mult, sm, streak: p.streak, risk: rm === 2 };
        correct.push(pid);
      } else {
        if (valid && a.risk && q.risk) { const loss = Math.min(RISK_LOSS, p.score); pts[pid] = -loss; p.score -= loss; detail[pid] = { risk: true, lost: loss }; }
        if ((p.streak || 0) >= 3) feed(qEnd, `${p.name}'s ${p.streak}-answer streak ended 💔`);
        if (valid || !p.placeholder) p.streak = 0;
      }
    }
    const answeredIds = Object.keys(qa).filter((id) => S.players[id] && S.players[id].team && !S.players[id].spect);
    const bonus = {};
    for (const t of teamIds()) {
      const ans = answeredIds.filter((id) => S.players[id].team === t);
      if (ans.length >= 2 && ans.every((id) => correct.includes(id)) && ans.length === members(t).filter(([, p]) => !p.placeholder && !p.spect).length) { bonus[t] = 50 * q.mult; S.bonus[t] = (S.bonus[t] || 0) + 50 * q.mult; }
    }
    const playing = Math.max(1, Object.values(S.players).filter((p) => p.team && !p.placeholder && !p.spect).length), ratio = correct.length / playing;
    const fastest = correct.slice().sort((x, y) => qa[x].at - qa[y].at)[0] || null;
    const hot = correct.filter((id) => (S.players[id].streak || 0) >= 3).map((id) => ({ pid: id, streak: S.players[id].streak }));
    const risky = Object.entries(qa).filter(([, a]) => a.risk && q.risk).map(([id]) => id);
    const rs = S.roundStats[q.round] || { asked: 0, correct: 0, answers: 0 };
    rs.asked++; rs.correct += correct.length; rs.answers += answeredIds.length; S.roundStats[q.round] = rs;
    S.history.push({ n: i + 1, round: q.round, show: key.show, correct: correct.length });
    return { show: key.show, why: key.why || '', credit: key.credit || '', correct, pts, detail, bonus, picks, index: key.index, fastest, hot, risky,
      react: pickBy(ratio >= 1 ? REACT.all : ratio >= 0.6 ? REACT.most : ratio > 0 ? REACT.some : REACT.none, script.gid + i) };
  };

  // replay: events and question deadlines in time order
  const bounds = tl ? tl.segs.filter((s) => s.k === 'q' && s.end <= now) : [];
  let bi = 0; let lastReveal = null; let lastRevealI = -1;
  const flushTo = (t) => { while (bi < bounds.length && bounds[bi].end <= t) { const b = bounds[bi++]; lastReveal = grade(b.i, b); lastRevealI = b.i; } };
  for (const e of log) {
    if (e.at > now) break;
    if (tl) { flushTo(e.at); S.phase = e.at >= tl.startAt ? 'live' : 'lobby'; }
    apply(e);
  }
  if (tl) flushTo(now);
  for (const [pid] of Object.entries(S.players)) S.players[pid].score = S.players[pid].score || 0;

  // where are we now?
  S.startAt = tl ? tl.startAt : null;
  if (!tl || now < tl.startAt) { S.phase = 'lobby'; }
  else if (now >= tl.finalAt || !tl.segs.length) { S.phase = 'final'; S.i = script.qs.length; S.finalAt = tl.finalAt; }
  else {
    const seg = tl.segs.find((s) => now >= s.start && now < s.end) || tl.segs[tl.segs.length - 1];
    const q = script.qs[seg.i], t = themeOf(q.round), r = S.plan.find((x) => x.id === q.round) || { start: 0, count: 1 };
    S.segEnd = seg.end; S.segId = seg.id;
    if (seg.k === 'intro') {
      const k = S.plan.findIndex((x) => x.id === q.round);
      S.phase = 'intro'; S.i = seg.i - 1;
      S.intro = { id: t.id, name: t.name, icon: t.icon, kind: t.kind, blurb: t.blurb, secs: q.secs, mult: t.mult, risk: !!t.risk, n: k + 1, of: S.plan.length, count: r.count, label: script.label };
    } else {
      S.phase = seg.k === 'q' ? 'question' : 'reveal'; S.i = seg.i;
      S.q = { qid: q.id, i: seg.i, n: seg.i + 1, total: script.qs.length, round: q.round, roundName: t.name, roundShort: t.short, icon: t.icon, mult: q.mult, risk: !!q.risk, kind: q.kind, secs: q.secs,
        inRound: seg.i - r.start + 1, roundCount: r.count, qStart: seg.k === 'q' ? seg.start : null, ...q.pub };
      const qa = answers[q.id] || {};
      for (const pid of Object.keys(qa)) if (S.players[pid]) { S.answered[pid] = true; if (qa[pid].risk) S.risked[pid] = true; }
      if (seg.k === 'rev') S.reveal = lastRevealI === seg.i ? lastReveal : null;
    }
  }
  const sc = {}; for (const t of teamIds()) sc[t] = S.bonus[t] || 0;
  for (const p of Object.values(S.players)) if (p.team && sc[p.team] != null) sc[p.team] += p.score;
  S.scores = sc;
  S.tl = tl ? { startAt: tl.startAt, finalAt: tl.finalAt } : null;
  S._answers = answers;
  return S;
}

// What a player's screen may see: no answers for the current question before the reveal, no answer log.
export function publicView(S) {
  const { _answers, ...v } = S; // eslint-disable-line no-unused-vars
  return v;
}

// Which questions have been shown by `now` (for the organiser's played history).
export function shownIds(script, log, now) {
  const tl = timeline(script, log); if (!tl) return [];
  const out = new Set(); for (const s of tl.segs) if (s.k === 'q' && s.start <= now) out.add(script.qs[s.i].id);
  return [...out];
}
// The next moment something changes on its own (used to schedule redraws / backend alarms).
export function nextBoundary(script, log, now) {
  const tl = timeline(script, log); if (!tl) return null;
  for (const s of tl.segs) if (s.end > now) return s.end;
  return null;
}
