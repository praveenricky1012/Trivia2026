// Shared screen pieces for Raxy-Gaming.PK.
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { DIFFS, RISK_LOSS, getBank, online } from './questions.js';
import { FETCH_ROUNDS, fetchNewQuestions } from './online.js';
import { TEAM_IDS } from './core.js';
import { AvatarFace } from './avatar.jsx';
import { audio, sfx, pushMusic } from './sfx.js';
import qrcode from 'qrcode-generator';

export const APP = 'Raxy-Gaming.PK';
// the brand mark: a saffron tile, a bold R and a mint spark (same drawing as the app icon)
export function Logo({ size = 40 }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <rect width="100" height="100" rx="24" fill="#FF9F1C" />
      <path fill="#0B0D12" fillRule="evenodd" d="M27 22H58C71 22 78 30 78 39C78 47 72.5 53 64.5 54.5L76 78H60L50 56.5H42V78H27ZM42 34.5V44.5H56.5C60.5 44.5 63 42.5 63 39.5C63 36.5 60.5 34.5 56.5 34.5Z" />
      <circle cx="82" cy="20" r="6" fill="#2EE6C5" />
    </svg>
  );
}
export const DEFAULT_ROSTER = ['Anjum Banu', 'Bharat Kumar', 'Bharath Selvarajan', 'Indira Chivukula', 'Kondapalakala Praveen', 'Mahesh Venkatayya Jala',
  'Mirza Burhanuddin', 'Parshapogu Vijay Paul', 'Rachakonda Gnaneswar', 'Rindu Kondaparthy', 'Sandhya Akkinapalli', 'Saptarshi Roy',
  'Sayantan Sarkar (SAM)', 'Subba Tejasree Gunda', 'Yendru Raj Kumar', 'Zainab Fatima'];
export const FUN_NAMES = ['Chai Champions', 'Samosa Squad', 'Deadline Dodgers', 'Ctrl Alt Elite', 'Biryani Brigade', 'Excel-lent Ones', 'Masala Mavericks',
  'Meeting Mutineers', 'Pani Puri Pirates', 'Vada Pav Vikings', 'Tadka Titans', 'Jalebi Jugglers'];
export const ALL_DIFFS = DIFFS.map((d) => d.id);
export const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* off */ } } };
export const myPid = () => { let p = store.get('tm-pid'); if (!p || !/^[A-Za-z0-9][A-Za-z0-9_-]{3,39}$/.test(p)) { p = 'p' + randKey(9).replace(/[^A-Za-z0-9]/g, 'x'); store.set('tm-pid', p); } return p; };
// This device's private player key: never shown, sent only to the game server, which ties the player id to it
// so nobody else can play as you. Players need no account.
function randKey(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export const myKey = () => { let k = store.get('tm-pk'); if (!k || !/^[A-Za-z0-9_-]{22,64}$/.test(k)) { k = randKey(24); store.set('tm-pk', k); } return k; };
export const initials = (n) => String(n).replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
export const first = (n) => String(n).split(/\s+/)[0];
export const teamOf = (s, id) => (s.teams || []).find((t) => t.id === id) || { id, name: 'Team ' + id };
export const diffName = (d) => (DIFFS.find((x) => x.id === d) || { name: '' }).name;
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export async function sha256hex(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join(''); }
export async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { try { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; } } }

/* ---------- confetti ---------- */
export const fx = { canvas: null };
export function confetti(from, count = 160) {
  const canvas = fx.canvas; if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr; const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const r = from && from.getBoundingClientRect ? from.getBoundingClientRect() : { left: W / 2 - 40, top: H * 0.3, width: 80, height: 0 };
  const ox = r.left + r.width / 2, oy = r.top + Math.min(r.height, 120) * 0.3, cols = ['#ffc83d', '#3ad1ff', '#ff5c8a', '#7cf29c', '#ffffff', '#b69cff'];
  const ps = Array.from({ length: count }, () => { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 6 + Math.random() * 10;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, h: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[(Math.random() * cols.length) | 0], round: Math.random() < 0.3 }; });
  const t0 = performance.now();
  const step = (t) => { const age = t - t0; ctx.clearRect(0, 0, W, H);
    for (const p of ps) { p.vy += 0.3; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - age / 2600); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.h / 2, 0, 7); ctx.fill(); } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * 0.6); ctx.restore(); }
    if (age < 2700) requestAnimationFrame(step); else ctx.clearRect(0, 0, W, H); };
  requestAnimationFrame(step);
}

/* ---------- small pieces ---------- */
export function Av({ name, team, online: on = true, size = 36, done, avatar }) {
  if (avatar) return <span className={`av hasimg t${team || 'x'}${on ? '' : ' off'}${done ? ' done' : ''}`} style={{ width: size, height: size }} title={name}><AvatarFace avatar={avatar} name={name} size={size - 4} /></span>;
  return <span className={`av t${team || 'x'}${on ? '' : ' off'}${done ? ' done' : ''}`} style={{ width: size, height: size, fontSize: size * 0.36 }} title={name}>{initials(name)}</span>;
}
export function Scoreboard({ s, big }) {
  const teams = s.teams || []; const sc = (t) => (s.scores || {})[t.id] || 0;
  const max = Math.max(1, ...teams.map(sc)); const top = teams.slice().sort((a, b) => sc(b) - sc(a));
  const lead = top.length > 1 && sc(top[0]) > sc(top[1]) ? top[0].id : null;
  return (
    <div className={'sb' + (big ? ' big' : '')} role="group" aria-label="Team scores">
      {teams.map((t) => (
        <div key={t.id} className={'sbt t' + t.id + (lead === t.id ? ' lead' : '')}>
          <span className="sbn">{lead === t.id && <span aria-label="leading">👑 </span>}{t.name}</span>
          <b className="sbs">{sc(t)}</b>
          <span className="sbbar"><i style={{ width: (sc(t) / max) * 100 + '%' }} /></span>
        </div>
      ))}
    </div>
  );
}
export function useClockTick(ms = 200) { const [, setT] = useState(0); useEffect(() => { const t = setInterval(() => setT((x) => x + 1), ms); return () => clearInterval(t); }, [ms]); }
export function Countdown({ endAt, clock, secs, mult = 1 }) {
  useClockTick(150);
  const left = Math.max(0, (endAt || 0) - (clock ? clock() : Date.now())), frac = secs ? Math.min(1, left / (secs * 1000)) : 0, s = Math.ceil(left / 1000), C = 2 * Math.PI * 19;
  return (
    <div className={'timerrow' + (s <= 5 ? ' hurry' : '')} role="timer" aria-label={`${s} seconds left`}>
      <div className="ring"><svg viewBox="0 0 44 44" aria-hidden="true"><circle className="trk" cx="22" cy="22" r="19" /><circle className="val" cx="22" cy="22" r="19" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - frac) }} /></svg><b>{s}</b></div>
      <div className="tinfo"><span className="bonusnow">Speed bonus +{Math.round(50 * frac) * mult}</span><div className="tbar"><i style={{ width: frac * 100 + '%' }} /></div></div>
    </div>
  );
}
export function NextIn({ endAt, clock, label }) {
  useClockTick(250);
  const s = Math.max(0, Math.ceil(((endAt || 0) - clock()) / 1000));
  return <span className="nextin" aria-live="off">{label} in {s}s</span>;
}
export function Conn({ st }) {
  if (!st) return null;
  return <span className={'conn' + (st.up ? '' : ' bad')} title="Live connection">{st.up ? `● Live (${st.up}/${st.total})` : '● Connecting…'}</span>;
}
export function Answered({ s }) {
  return (
    <div className="answered">
      {(s.teams || []).map((t) => {
        const mem = Object.entries(s.players).filter(([, p]) => p.team === t.id);
        return (
          <div key={t.id} className={'ansteam t' + t.id}>
            <small>{t.name}{s.phase === 'question' ? ` · ${mem.filter(([id]) => s.answered[id]).length}/${mem.filter(([, p]) => p.online).length} answered` : ''}</small>
            <div className="avs">{mem.length ? mem.map(([id, p]) => <Av key={id} name={p.name} team={t.id} online={p.online} size={28} done={!!s.answered[id]} />) : <em>No one yet</em>}</div>
          </div>
        );
      })}
    </div>
  );
}
export function RoundProgress({ s, compact }) {
  const plan = s.plan || []; if (!plan.length) return null;
  const cur = s.q ? s.q.i : s.phase === 'intro' ? s.i + 1 : s.total;
  return (
    <div className={'rprog' + (compact ? ' compact' : '')} aria-label="Game progress">
      {plan.map((r) => {
        const done = cur >= r.start + r.count && !(s.q && s.q.i === r.start + r.count - 1 && s.phase === 'question'), now = cur >= r.start && cur < r.start + r.count;
        return (
          <div key={r.id} className={'rseg' + (done ? ' done' : '') + (now ? ' now' : '')} title={r.name}>
            <span className="rlbl">{r.icon}{compact ? '' : ' ' + (r.short || r.name)}</span>
            <div className="dots">{Array.from({ length: r.count }, (_, k) => { const idx = r.start + k; return <i key={k} className={idx < cur || (idx === cur && s.phase === 'reveal') ? 'on' : idx === cur ? 'cur' : ''} />; })}</div>
          </div>
        );
      })}
    </div>
  );
}
export function Leaderboard({ s, limit = 5, me }) {
  const rows = Object.entries(s.players).filter(([, p]) => p.team).sort((x, y) => y[1].score - x[1].score).slice(0, limit);
  if (!rows.length) return null;
  return (
    <div className="lb"><h3>Live leaderboard</h3><ol>{rows.map(([id, p], k) => (
      <li key={id} className={id === me ? 'me' : ''}><span className="rk">{k + 1}</span><Av avatar={p.avatar} name={p.name} team={p.team} online={p.online || p.placeholder} size={26} /><span className="nm2">{first(p.name)}{p.late && <em className="newtag">new</em>}</span>
        {(p.streak || 0) >= 2 && <span className="fire" title={`${p.streak} correct in a row`}>🔥{p.streak}</span>}<b>{p.score}</b></li>
    ))}</ol></div>
  );
}
export function RoundIntro({ intro }) {
  return (
    <div className={'intro r-' + intro.id} key={intro.id}>
      <p className="kick">Round {intro.n} of {intro.of} · {intro.kind}</p>
      <div className="ibig" aria-hidden="true">{intro.icon}</div>
      <h2>{intro.name}</h2>
      <p className="iblurb">{intro.blurb}</p>
      <div className="ichips"><span>{plural(intro.count, 'question')}</span><span>{intro.secs}s each</span>{intro.mult > 1 && <span className="hot">×{intro.mult} points</span>}
        {intro.risk ? <span className="hot">🎲 Double = ×2 if right, −{RISK_LOSS} if wrong</span> : <span>🔥 streaks multiply points</span>}</div>
    </div>
  );
}
export function QMeta({ q }) {
  return (
    <p className="qmeta">
      <span className="kick">{q.icon} {q.roundShort || q.roundName} · {q.inRound}/{q.roundCount}</span>
      {q.difficulty && <span className={'dchip d-' + q.difficulty}>{diffName(q.difficulty)}</span>}
      {q.category && <span className="cat">{q.category}</span>}
      {q.mult > 1 && <span className="multb">×{q.mult}</span>}
    </p>
  );
}
export function QBody({ q, onPick, picked, reveal, disabled }) {
  return (
    <div className="qbody">
      {q.big && <div className="emoji" aria-label="Emoji clue">{q.big}</div>}
      {q.letters && <div className="tiles" aria-label={'Letters ' + q.letters.split('').join(' ')}>{q.letters.split('').map((c, i) => <span key={i}>{c}</span>)}</div>}
      {q.tf && <p className="tfask">Fact or fiction?</p>}
      {q.options && (
        <div className={'opts' + (q.tf ? ' tf' : '')}>
          {q.options.map((o, i) => {
            const isRight = reveal && reveal.index === i, isPicked = picked === i;
            const cnt = reveal && reveal.picks ? reveal.picks[i] || 0 : null;
            return (
              <button key={i} type="button" className={'opt o' + i + (isPicked ? ' picked' : '') + (isRight ? ' right' : '') + (reveal && isPicked && !isRight ? ' wrong' : '') + (reveal && !isRight ? ' dim' : '')}
                disabled={disabled || !onPick} onClick={() => onPick && onPick(i)}>
                <span className="ol" aria-hidden="true">{q.tf ? (o === 'Fact' ? '✓' : '✕') : 'ABCD'[i]}</span><span className="ot">{o}</span>{cnt != null && <span className="oc" aria-label={`${cnt} picked this`}>{cnt}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
export function Fact({ text, credit }) {
  if (text) return <p className="fact"><span aria-hidden="true">💡</span><span><b>Did you know?</b> {text}</span></p>;
  return credit ? <p className="credit">{credit}</p> : null;
}
export function Feed({ s }) { return <ul className="feed" aria-label="Activity">{(s.feed || []).slice(0, 6).map((f, i) => <li key={f.at + '-' + i}>{f.text}</li>)}</ul>; }
export function winnerOf(s) {
  const teams = (s.teams || []).slice().sort((a, b) => (s.scores[b.id] || 0) - (s.scores[a.id] || 0));
  if (teams.length < 2) return teams[0] || null;
  return (s.scores[teams[0].id] || 0) > (s.scores[teams[1].id] || 0) ? teams[0] : null;
}
export function Podium({ s }) {
  const ranked = Object.entries(s.players).filter(([, p]) => p.team).sort((x, y) => y[1].score - x[1].score);
  const win = winnerOf(s);
  const streaker = ranked.slice().sort((x, y) => (y[1].best || 0) - (x[1].best || 0))[0];
  return (
    <div className="final">
      <p className="kick">Final result</p>
      <h2 className={win ? 't' + win.id : ''}>{win ? `${win.name} win!` : 'It\'s a tie!'}</h2>
      <Scoreboard s={s} big />
      <h3>Top players</h3>
      <ol className="mvp">{ranked.slice(0, 3).map(([id, p], k) => <li key={id}><span className="medal">{['🥇', '🥈', '🥉'][k]}</span><Av avatar={p.avatar} name={p.name} team={p.team} size={32} /><b>{p.name}</b><span>{p.score} pts</span></li>)}</ol>
      {streaker && (streaker[1].best || 0) >= 2 && <p className="award">🔥 Longest streak: <b>{streaker[1].name}</b>, {streaker[1].best} in a row</p>}
      {(s.plan || []).length > 0 && (
        <div className="rstats">{s.plan.map((r) => { const st = (s.roundStats || {})[r.id] || { correct: 0, answers: 0 }; const pct = st.answers ? Math.round((st.correct / st.answers) * 100) : 0;
          return <div key={r.id}><span>{r.icon} {r.short || r.name}</span><div className="tbar"><i style={{ width: pct + '%' }} /></div><b>{pct}%</b></div>; })}<p className="small">Correct answers per round</p></div>
      )}
    </div>
  );
}
export function DiffPicker({ value, onChange, label = 'Difficulty' }) {
  const toggle = (id) => { const next = value.includes(id) ? value.filter((x) => x !== id) : [...value, id]; if (next.length) onChange(ALL_DIFFS.filter((d) => next.includes(d))); };
  return (
    <div className="diffs" role="group" aria-label={label}>
      {DIFFS.map((d) => <button key={d.id} type="button" className={'dbtn d-' + d.id + (value.includes(d.id) ? ' on' : '')} aria-pressed={value.includes(d.id)} onClick={() => toggle(d.id)}>{d.name}</button>)}
    </div>
  );
}

/* ---------- organiser tools: fetch online, add player/team, shuffle ---------- */
export function FetchPanel({ initialDiffs, onAdded }) {
  const [round, setRound] = useState('weird'); const [diffs, setDiffs] = useState(initialDiffs && initialDiffs.length ? initialDiffs : ALL_DIFFS);
  const [amount, setAmount] = useState(10); const [busy, setBusy] = useState(false); const [res, setRes] = useState(null); const [err, setErr] = useState('');
  const [stored, setStored] = useState(() => online.get().length); const [confirmClear, setConfirmClear] = useState(false);
  const go = async () => {
    setBusy(true); setErr(''); setRes(null);
    try { const r = await fetchNewQuestions({ roundId: round, diffs, amount, bank: getBank() }); setStored(online.add(r.added)); setRes(r); if (onAdded) onAdded(r.added.length); }
    catch (e) { setErr(e && e.message ? e.message : 'Something went wrong. Try again.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="panel" data-testid="fetchpanel">
      <h3>🌐 Fetch new questions online</h3>
      <p className="small">Pulls fresh questions from The Trivia API and Open Trivia DB. Anything already in your bank, or too close to it, is skipped. New questions are saved in this browser.</p>
      <div className="frow">
        <label><span className="lbl">For round</span><select className="in" value={round} onChange={(e) => setRound(e.target.value)} aria-label="Round to fetch questions for">{FETCH_ROUNDS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <label><span className="lbl">How many</span><select className="in" value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label="How many questions to fetch">{[5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      </div>
      <span className="lbl">Difficulty</span><DiffPicker value={diffs} onChange={setDiffs} label="Difficulty to fetch" />
      <div className="row"><button type="button" className="b go" onClick={go} disabled={busy}>{busy ? 'Fetching…' : 'Fetch New Questions Online'}</button>
        <span className="small">{stored ? `${stored} fetched questions saved` : ''}</span></div>
      {res && <p className="okmsg" role="status">Fetched {res.fetched} · <b>{res.added.length} new added</b>{res.duplicates ? ` · ${res.duplicates} duplicates skipped` : ''}{res.skipped ? ` · ${res.skipped} unsuitable skipped` : ''}</p>}
      {err && <p className="err" role="alert">{err}</p>}
      {stored > 0 && (confirmClear
        ? <p className="small">Remove all {stored} fetched questions from this browser? <button type="button" className="b sm red" onClick={() => { online.clear(); setStored(0); setConfirmClear(false); if (onAdded) onAdded(0); }}>Remove</button> <button type="button" className="b sm" onClick={() => setConfirmClear(false)}>Cancel</button></p>
        : <button type="button" className="link" onClick={() => setConfirmClear(true)}>Remove fetched questions</button>)}
    </div>
  );
}
export function AddPanel({ ctl, s }) {
  const smallest = () => (s.teams || []).slice().sort((a, b) => Object.values(s.players).filter((p) => p.team === a.id).length - Object.values(s.players).filter((p) => p.team === b.id).length)[0];
  const [name, setName] = useState(''); const [team, setTeam] = useState(() => (smallest() || {}).id); const [pts, setPts] = useState(0);
  const [tname, setTname] = useState(''); const [tpts, setTpts] = useState(0); const [msg, setMsg] = useState(null);
  const addP = async (e) => { e.preventDefault(); const err = await ctl.addPlayer(name, team, pts); setMsg(err ? { err } : { ok: `${name.trim()} added to ${teamOf(s, team).name}${Number(pts) ? ` with ${pts} points` : ''}. They can join from their phone by picking their name.` }); if (!err) { setName(''); } };
  const addT = async (e) => { e.preventDefault(); const err = await ctl.addTeam(tname, tpts); setMsg(err ? { err } : { ok: `Team "${tname.trim() || 'new team'}" added.` }); if (!err) setTname(''); };
  return (
    <div className="panel" data-testid="addpanel">
      <h3>➕ Add a player or team {s.phase !== 'lobby' && <span className="livepill">live</span>}</h3>
      <p className="small">Works mid-game too: the timer and current question keep going, and the new player shows on the leaderboard straight away.</p>
      <form className="addform" onSubmit={addP}>
        <label><span className="lbl">Player name</span><input className="in" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ravi Kumar" aria-label="New player name" /></label>
        <label><span className="lbl">Team</span><select className="in" value={team || ''} onChange={(e) => setTeam(e.target.value)} aria-label="Team for new player">{(s.teams || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label><span className="lbl">Starting points</span><input className="in" type="number" min="0" step="50" value={pts} onChange={(e) => setPts(e.target.value)} aria-label="Starting points for new player" /></label>
        <button className="b go" disabled={!name.trim()}>Add player</button>
      </form>
      <form className="addform" onSubmit={addT}>
        <label><span className="lbl">New team name</span><input className="in" value={tname} onChange={(e) => setTname(e.target.value)} placeholder={FUN_NAMES.find((n) => !(s.teams || []).some((t) => t.name === n)) || 'Team name'} aria-label="New team name" /></label>
        <label><span className="lbl">Starting points</span><input className="in" type="number" min="0" step="50" value={tpts} onChange={(e) => setTpts(e.target.value)} aria-label="Starting points for new team" /></label>
        <button className="b" disabled={(s.teams || []).length >= TEAM_IDS.length}>Add team</button>
      </form>
      {msg && <p className={msg.err ? 'err' : 'okmsg'} role="status">{msg.err || msg.ok}</p>}
    </div>
  );
}
export function HostTools({ ctl, s, onBank }) {
  const [open, setOpen] = useState(null); const [flash, setFlash] = useState('');
  const shuffle = async () => { const ok = await ctl.shuffleQuestions(); setFlash(ok ? (s.phase === 'lobby' ? 'New random question queue drawn' : 'Upcoming questions shuffled') : 'Nothing left to shuffle'); setTimeout(() => setFlash(''), 2500); };
  const canShuffle = s.phase === 'lobby' || ((s.phase === 'question' || s.phase === 'reveal' || s.phase === 'intro') && s.i + 1 < s.total);
  return (
    <div className="tools" aria-label="Organiser controls">
      <div className="toolbtns">
        <button type="button" className="b" onClick={shuffle} disabled={!canShuffle}>🔀 Shuffle Questions</button>
        <button type="button" className={'b' + (open === 'fetch' ? ' on' : '')} aria-expanded={open === 'fetch'} onClick={() => setOpen(open === 'fetch' ? null : 'fetch')}>🌐 Fetch New Questions Online</button>
        <button type="button" className={'b' + (open === 'add' ? ' on' : '')} aria-expanded={open === 'add'} onClick={() => setOpen(open === 'add' ? null : 'add')}>➕ Add Player / Team</button>
        {flash && <span className="okmsg inline" role="status">{flash}</span>}
      </div>
      {open === 'fetch' && <FetchPanel initialDiffs={s.diffs} onAdded={() => { ctl.bankChanged(); onBank && onBank(); }} />}
      {open === 'add' && <AddPanel ctl={ctl} s={s} />}
    </div>
  );
}
export function QueueBox({ s }) {
  const q = s.queue; if (!q) return null;
  return (
    <div className="queue" data-testid="queue">
      <h3>Question queue <span>{plural(q.total, 'question')}, none played before</span></h3>
      <ul>{q.rounds.map((r) => <li key={r.id} className={r.count < r.want ? 'short' : ''}><span>{r.icon} {r.name}</span><b>{r.count}{r.count < r.want ? ` of ${r.want}` : ''}</b></li>)}</ul>
      {q.short.length > 0 && <p className="warn">Not enough unplayed questions for every round. Fetch new questions online, choose more difficulties, or reset the history in setup.</p>}
      <p className="small">{q.india != null ? `${q.india} India-related · ${q.global} global` : ''}</p>
    </div>
  );
}

/* ---------- personality: reactions for right / wrong / win / lose ---------- */
export const WITTY = {
  right: ['Nailed it! 🎯', 'Genius alert! 🧠', "Chef's kiss 👌", 'Too good! 🔥', 'Boom! 💥', 'Shabaash! 🏏', 'Big brain move 🤓', 'Kya baat hai! 🤩'],
  wrong: ['Oops! 🙈', 'So close… 🤏', "Next one's yours 💪", 'Even Google blinked 😅', 'Arre yaar! 🤦', 'Plot twist! 🌀', "That's a learning, not a loss 📚"],
  slow: ['Too slow! Chai break? ☕', 'The clock won this one ⏰', 'Buffering… 🐢'],
  win: ['Party time! 🥳', 'Champions! 🏆', 'Treat pe treat! 🍕', 'Legends only 👑'],
  lose: ["We still love you 💛", 'Rematch? 😤', 'Moral victory! 🏅', 'Next time, for sure 💪'],
};
export const pickOne = (arr, seed) => arr[Math.abs([...String(seed)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % arr.length];

export function Generating({ s }) {
  if (!s || !s.label) return null;
  return <p className="gen" data-testid="generating"><span className="genpulse" aria-hidden="true" />Generating: <b>{s.label}</b>{s.mode === 'emoji' ? ' · 😜 Emoji Quiz' : ''}</p>;
}
export function AwayNote({ s }) {
  if (!s || s.hostOnline !== false || s.phase === 'lobby') return null;
  return <p className="away" role="status">🛰️ The organiser is away. The quiz keeps running by itself.</p>;
}
// floating emoji burst for big moments
export function emojiBurst(emojis, from) {
  if (typeof document === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = from && from.getBoundingClientRect ? from.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  for (let i = 0; i < 14; i++) {
    const el = document.createElement('span'); el.className = 'burst'; el.textContent = emojis[i % emojis.length];
    el.style.left = r.left + r.width / 2 + 'px'; el.style.top = r.top + Math.min(r.height, 160) / 2 + 'px';
    el.style.setProperty('--dx', (Math.random() * 2 - 1) * 180 + 'px'); el.style.setProperty('--dy', -(80 + Math.random() * 220) + 'px'); el.style.setProperty('--r', (Math.random() * 2 - 1) * 60 + 'deg');
    el.style.animationDelay = Math.random() * 120 + 'ms';
    document.body.appendChild(el); setTimeout(() => el.remove(), 1700);
  }
}

/* ---------- themes: the look of the whole site, picked per device ---------- */
// Each theme is a set of colour variables in template.html under :root[data-theme=…]; Raxy Classic is the original look.
export const SITE_THEMES = [
  { id: 'classic', name: 'Raxy Classic', note: 'Obsidian, saffron and mint', bg: '#0B0D12', sw: ['#FF9F1C', '#2EE6C5', '#FF4D8D', '#7C8CFF'] },
  { id: 'retro', name: 'Retro Arcade', note: '8-bit pixels and chunky buttons', bg: '#14143A', sw: ['#FFD23F', '#3DDC84', '#FF3B6B', '#4CC9F0'] },
  { id: 'neon', name: 'Neon Party', note: 'Glowing pink and cyan', bg: '#0A0014', sw: ['#00F0FF', '#39FF14', '#FF2E97', '#B026FF'] },
  { id: 'day', name: 'Daylight', note: 'Light and bright for sunny rooms', bg: '#F5F6FA', sw: ['#A35200', '#08705D', '#C2185B', '#4652D6'] },
];
const THEME_KEY = 'raxy-theme';
export const savedTheme = () => { try { const t = localStorage.getItem(THEME_KEY); return SITE_THEMES.some((x) => x.id === t) ? t : 'classic'; } catch { return 'classic'; } };
export function applyTheme(id) {
  const t = SITE_THEMES.find((x) => x.id === id) || SITE_THEMES[0], root = document.documentElement;
  if (t.id === 'classic') delete root.dataset.theme; else root.dataset.theme = t.id;
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.setAttribute('content', t.bg);
  return t.id;
}
export function ThemePicker() {
  const [open, setOpen] = useState(false), [cur, setCur] = useState(savedTheme), ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); const b = ref.current && ref.current.querySelector('.themebtn'); if (b) b.focus(); } };
    addEventListener('pointerdown', away, true); addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', esc); };
  }, [open]);
  const pick = (id) => { setCur(applyTheme(id)); try { localStorage.setItem(THEME_KEY, id); } catch { /* off */ } sfx('ui', 'sparkle'); };
  return (
    <span className="themepick" ref={ref}>
      <button type="button" className="ib snd themebtn" aria-haspopup="true" aria-expanded={open} aria-label="Change theme" title="Theme" onClick={() => { sfx('ui', 'click'); setOpen(!open); }}>🎨</button>
      {open && <div className="thmenu" role="radiogroup" aria-label="Site theme">
        {SITE_THEMES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={cur === t.id} className={'thopt' + (cur === t.id ? ' on' : '')} data-theme-id={t.id} onClick={() => pick(t.id)}>
          <span className="thsw" style={{ background: t.bg }} aria-hidden="true">{t.sw.map((c) => <i key={c} style={{ background: c }} />)}</span>
          <span className="thtx"><b>{t.name}</b><small>{t.note}</small></span>
        </button>)}
      </div>}
    </span>
  );
}

/* ---------- music: a screen asks for its song while it is showing ---------- */
export function useMusic(id, on = true, level = 1) { useEffect(() => (on && id ? pushMusic(id, level) : undefined), [id, on, level]); }

/* ---------- sound + full screen controls ---------- */
export function SoundToggle({ music }) {
  const [st, setSt] = useState(audio.settings);
  useEffect(() => audio.onChange((x) => setSt({ ...x })), []);
  return (
    <span className="sndbtns">
      <button type="button" className="ib snd" aria-pressed={st.sfx} aria-label={st.sfx ? 'Mute sound effects' : 'Turn sound effects on'} title="Sound effects" onClick={() => audio.set({ sfx: !st.sfx })}>{st.sfx ? '🔊' : '🔇'}</button>
      {music && <button type="button" className="ib snd" aria-pressed={st.music} aria-label={st.music ? 'Mute music' : 'Turn music on'} title="Music" onClick={() => audio.set({ music: !st.music })}>{st.music ? '🎵' : <s>🎵</s>}</button>}
    </span>
  );
}
// Full screen that works everywhere: the game area fills the window (CSS .fullview), and where the browser allows it
// (Android, computers) the whole page also goes truly full screen, hiding the browser bars. iPhones and the installed
// iPhone app have no full-screen API, so they get the fill-the-window view alone. The talk bar and dialogs stay usable.
let realEntered = false;
const canReal = () => typeof document !== 'undefined' && !!document.fullscreenEnabled && !(window.matchMedia && matchMedia('(display-mode: fullscreen)').matches);
export const isFull = (el) => !!el && (el.classList.contains('fullview') || document.fullscreenElement === el);
const nudge = () => { window.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('mct-full')); setTimeout(() => window.dispatchEvent(new Event('resize')), 300); };
export function setFull(el, on, { real = true, landscape = false } = {}) {
  if (!el) return;
  el.classList.toggle('fullview', on); document.documentElement.classList.toggle('fullview-on', on || !!document.querySelector('.fullview'));
  if (on && real && canReal() && !document.fullscreenElement) {
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => { realEntered = true; if (landscape) screen.orientation.lock('landscape').catch(() => {}); }).catch(() => {});
  }
  if (!on && document.fullscreenElement && realEntered) { realEntered = false; document.exitFullscreen().catch(() => {}); }
  nudge();
}
// a game that filled the screen by itself on a phone asks for the real thing on the player's first touch
export function upgradeFull() { if (canReal() && !document.fullscreenElement && document.querySelector('.fullview')) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => { realEntered = true; nudge(); }).catch(() => {}); }
if (typeof document !== 'undefined') document.addEventListener('fullscreenchange', () => {
  // Esc / back gesture leaves true full screen: leave the filled view too, if it came with it
  if (!document.fullscreenElement && realEntered) { realEntered = false; document.querySelectorAll('.fullview').forEach((e) => e.classList.remove('fullview')); document.documentElement.classList.remove('fullview-on'); nudge(); }
});
// height left for the canvas inside a full-screen game area, after the controls and bars laid out around it
export function fullCanvasH(wrap, canvas) {
  const cs = getComputedStyle(wrap); let h = wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const flow = (el) => { const s = getComputedStyle(el); return s.display !== 'none' && s.position !== 'absolute' && s.position !== 'fixed'; };
  const stage = canvas.parentElement;
  for (const el of wrap.children) if (el !== stage && flow(el)) h -= el.offsetHeight;
  if (stage !== wrap) for (const el of stage.children) if (el !== canvas && flow(el)) h -= el.offsetHeight;
  return Math.max(160, h);
}
export function FullscreenButton({ target, label = 'Full screen', landscape = false }) {
  const [, setV] = useState(0);
  useEffect(() => {
    const on = () => setV((x) => x + 1); addEventListener('mct-full', on); document.addEventListener('fullscreenchange', on);
    const el = target && target.current;
    return () => { removeEventListener('mct-full', on); document.removeEventListener('fullscreenchange', on);
      // the game area went away (race over, left the room): never leave the page locked
      setTimeout(() => { if (el && !el.isConnected) el.classList.remove('fullview'); if (!document.querySelector('.fullview')) { document.documentElement.classList.remove('fullview-on'); if (document.fullscreenElement && realEntered) { realEntered = false; document.exitFullscreen().catch(() => {}); } } }, 0); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const fs = isFull(target && target.current);
  return <button type="button" className="b sm fsbtn" onClick={() => setFull(target.current, !fs, { landscape })} aria-pressed={fs}>{fs ? '✕ Exit full screen' : '⛶ ' + label}</button>;
}

/* ---------- organiser moderation, invites and ready checks (shared by every game) ---------- */
// Remove-player button with a one-click confirmation dialog
export function KickButton({ name, onKick, label }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => { if (!ask) return undefined; const key = (e) => { if (e.key === 'Escape') setAsk(false); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, [ask]);
  return (<>
    <button type="button" className={label ? 'b sm red' : 'ib kickbtn'} title={`Remove ${name}`} aria-label={`Remove ${name}`} onClick={() => setAsk(true)}>{label || '✕'}</button>
    {ask && (
      <div className="modalback" role="presentation" onClick={() => setAsk(false)}>
        <div className="modal" role="dialog" aria-modal="true" aria-label={`Remove ${name}?`} onClick={(e) => e.stopPropagation()}>
          <h3>Remove {name}?</h3>
          <p className="small">They leave the game and the voice chat right away, and can't rejoin this room unless you allow them back. Everyone else keeps playing.</p>
          <div className="row"><button type="button" className="b" onClick={() => setAsk(false)} autoFocus>Cancel</button><button type="button" className="b red" onClick={() => { setAsk(false); onKick(); }}>Remove</button></div>
        </div>
      </div>
    )}
  </>);
}
// "Players" panel for the organiser during any game: remove anyone, or let a removed player back in
// The organiser's Players panel, the same in every game: mute or unmute anyone's voice (or everyone's), move a
// player to the spectators, let spectators and late arrivals into the game, remove anyone, and allow them back.
// act(type, data) sends the signed organiser event.
const title = (n) => String(n || '').replace(/(^|\s)\S/g, (c) => c.toUpperCase());
export function ManagePlayers({ players, watching = [], waiting = [], kicked = [], kickedNames = {}, vmuted = {}, muteAll = false, act, onKick, onAllow, admitNote }) {
  const [open, setOpen] = useState(false);
  const send = act || ((t, d) => (t === 'kick' ? onKick(d.target) : t === 'unkick' ? onAllow(d.target) : null));
  const removed = kicked.filter((id) => kickedNames[id]);
  const muted = (id) => muteAll || !!vmuted[id];
  const badge = waiting.length ? ` · ${waiting.length} waiting` : '';
  useEffect(() => { if (!open) return undefined; const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal[aria-label$="?"]')) setOpen(false); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, [open]);
  return (<>
    <button type="button" className={'b sm' + (waiting.length ? ' attn' : '')} onClick={() => setOpen(true)} aria-haspopup="dialog">👥 Players ({players.length}){badge}</button>
    {open && (
      <div className="modalback" role="presentation" onClick={() => setOpen(false)}>
        <div className="modal wide" role="dialog" aria-modal="true" aria-label="Players in this room" onClick={(e) => e.stopPropagation()}>
          <header className="mhead"><h3>Players in this room</h3>
            {act && <button type="button" className={'b sm' + (muteAll ? ' red' : '')} onClick={() => send('vmuteAll', { on: !muteAll })} aria-pressed={muteAll}>{muteAll ? '🎙️ Unmute all' : '🔇 Mute all'}</button>}
            <button type="button" className="ib" onClick={() => setOpen(false)} aria-label="Close">✕</button></header>
          {waiting.length > 0 && (<><h4>Asking to join ({waiting.length})</h4><ul className="mlist">{waiting.map((p) => (
            <li key={p.pid}><Av avatar={p.avatar} name={p.name} size={32} /><span className="pn">{p.name}<small> · wants to play</small></span>
              <button type="button" className="b sm go" onClick={() => send('admit', { target: p.pid })}>Let in</button>
              <button type="button" className="b sm" onClick={() => send('spec', { target: p.pid })} title="Let them watch">👁️ Watch</button>
              <KickButton name={p.name} onKick={() => send('kick', { target: p.pid })} label="Remove" /></li>))}</ul>{admitNote && <p className="small">{admitNote}</p>}</>)}
          {players.length ? <ul className="mlist">{players.map((p) => (
            <li key={p.pid}><Av avatar={p.avatar} name={p.name} online={p.online !== false} size={32} /><span className="pn">{p.name}{p.extra ? <small> · {p.extra}</small> : null}</span>
              {act && <button type="button" className={'b sm vm' + (muted(p.pid) ? ' on' : '')} disabled={muteAll} aria-pressed={muted(p.pid)} aria-label={`${muted(p.pid) ? 'Unmute' : 'Mute'} ${p.name}`} title={muteAll ? 'Everyone is muted' : muted(p.pid) ? 'Unmute' : 'Mute their voice'} onClick={() => send('vmute', { target: p.pid, on: !vmuted[p.pid] })}>{muted(p.pid) ? '🔇' : '🎙️'}</button>}
              {act && <button type="button" className="b sm" onClick={() => send('spec', { target: p.pid })} aria-label={`Make ${p.name} a spectator`} title="Move to spectators">👁️</button>}
              <KickButton name={p.name} onKick={() => send('kick', { target: p.pid })} label="Remove" /></li>
          ))}</ul> : <p className="small">Nobody is playing yet.</p>}
          {watching.length > 0 && (<><h4>Watching ({watching.length})</h4><ul className="mlist">{watching.map((p) => (
            <li key={p.pid}><Av avatar={p.avatar} name={p.name} size={32} /><span className="pn">{p.name}<small> · spectator</small></span>
              {act && <button type="button" className={'b sm vm' + (muted(p.pid) ? ' on' : '')} disabled={muteAll} aria-pressed={muted(p.pid)} aria-label={`${muted(p.pid) ? 'Unmute' : 'Mute'} ${p.name}`} onClick={() => send('vmute', { target: p.pid, on: !vmuted[p.pid] })}>{muted(p.pid) ? '🔇' : '🎙️'}</button>}
              <button type="button" className="b sm go" onClick={() => send('admit', { target: p.pid })}>Let play</button>
              <KickButton name={p.name} onKick={() => send('kick', { target: p.pid })} label="Remove" /></li>))}</ul></>)}
          {removed.length > 0 && (<><h4>Removed</h4><ul className="mlist">{removed.map((id) => <li key={id}><span className="pn">{title(kickedNames[id])}</span><button type="button" className="b sm" onClick={() => send('unkick', { target: id })}>Allow back</button></li>)}</ul></>)}
        </div>
      </div>
    )}
  </>);
}
// from a game's state: who is watching / waiting, as lists for the Players panel
export const poolList = (pool) => Object.entries(pool || {}).map(([pid, p]) => ({ pid, name: p.name, avatar: p.avatar }));
// voice: who the organiser muted (for the talk bar)
export const forcedOf = (S, hostPid) => ({ set: Object.keys((S && S.vmuted) || {}), all: !!(S && S.muteAll), exempt: [hostPid] });
// invite: copy link + QR code to scan with a phone camera
// a room code split into easy chunks for reading aloud and across a room: FRIDAY-99 → FRIDAY 99, MMAHSA → MMA HSA
export const codeChunks = (code) => (String(code).includes('-') ? String(code).split('-').filter(Boolean) : String(code).match(/.{1,3}/g) || []);
// the TV / projector view: huge chunked code, a big QR and the players arriving live
export function BigScreen({ link, code, players = [], onClose }) {
  const ref = useRef(null);
  const svg = useMemo(() => { try { const q = qrcode(0, 'M'); q.addData(link); q.make(); return q.createSvgTag({ cellSize: 8, margin: 1, scalable: true }); } catch { return ''; } }, [link]);
  useEffect(() => {
    const el = ref.current; if (el) el.focus();
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', key);
    try { if (el && el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {}); } catch { /* not allowed here */ }
    return () => { removeEventListener('keydown', key); try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch { /* fine */ } };
  }, [onClose]);
  let host = ''; try { host = new URL(link).host; } catch { /* keep blank */ }
  const shown = players.slice(0, 24);
  return (
    <div className="bigscreen" role="dialog" aria-modal="true" aria-label={`Join room ${code} on the big screen`} tabIndex={-1} ref={ref}>
      <div className="bshead"><span className="bsbrand"><Logo size={44} /><span>Raxy<b>-Gaming</b><i>.PK</i></span></span>
        <button type="button" className="b bsclose" onClick={onClose} aria-label="Close the big screen view">✕ Close</button></div>
      <div className="bsmain">
        <div className="bsjoin">
          <p className="bsstep"><span>1</span> Open <b>{host}</b> on your phone</p>
          <p className="bsstep"><span>2</span> Enter the room code</p>
          <div className="bscode" aria-label={`Room code ${code.split('').join(' ')}`}>{codeChunks(code).map((c, i) => <span key={i} className="bschunk">{c.split('').map((ch, j) => <b key={j}>{ch}</b>)}</span>)}</div>
          <p className="bsor">or scan the code with your camera →</p>
        </div>
        {svg && <div className="bsqr" role="img" aria-label={`QR code to join room ${code}`} dangerouslySetInnerHTML={{ __html: svg }} />}
      </div>
      <div className="bsplayers" aria-live="polite">
        <p className="bscount"><i className="dot" aria-hidden="true" />{players.length ? `${players.length} joined` : 'Waiting for the first player…'}</p>
        <ul>{shown.map((p) => <li key={p.pid || p.name}><Av name={p.name} avatar={p.avatar} team={p.team} size={52} /><span>{p.name}</span></li>)}
          {players.length > shown.length && <li className="more">+{players.length - shown.length}</li>}</ul>
      </div>
    </div>
  );
}
// during play the organiser's screen keeps the code in a corner, so latecomers can still join or watch
export function CornerCode({ code }) {
  return <div className="cornercode" aria-label={`Room code ${code}`}><small>Join</small><b>{code}</b></div>;
}
export function InviteBox({ link, code, onPost, players }) {
  const [posted, setPosted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [big, setBig] = useState(false);
  const svg = useMemo(() => { try { const q = qrcode(0, 'M'); q.addData(link); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch { return ''; } }, [link]);
  const copy = async () => { if (await copyText(link)) { setCopied(true); setTimeout(() => setCopied(false), 2000); } };
  const share = async () => { try { await navigator.share({ title: 'Join my game', text: `Room ${code}`, url: link }); } catch { copy(); } };
  const closeBig = useCallback(() => setBig(false), []);
  return (
    <div className="invite">
      {svg && <div className="qr" role="img" aria-label={`QR code to join room ${code}`} dangerouslySetInnerHTML={{ __html: svg }} />}
      <div className="invx">
        <p className="kick">Invite players</p>
        <p className="code big">{code}</p>
        <div className="row"><button type="button" className="b" onClick={copy}>{copied ? 'Copied!' : 'Copy link'}</button>{typeof navigator !== 'undefined' && navigator.share && <button type="button" className="b" onClick={share}>Share</button>}
          <button type="button" className="b bigbtn" onClick={() => { sfx('ui', 'pop'); setBig(true); }}>📺 Big screen</button>
          {onPost && <button type="button" className="b go" disabled={posted} onClick={async () => { if (await onPost()) setPosted(true); }}>{posted ? '📣 Posted' : '📣 Post to dashboard'}</button>}</div>
        <p className="small">Scan the code with a phone camera, or open the link and enter the room code. On a TV or projector, use 📺 Big screen.</p>
      </div>
      {big && <BigScreen link={link} code={code} players={players || []} onClose={closeBig} />}
    </div>
  );
}
export function ReadyToggle({ on, onChange }) {
  return <button type="button" className={'b readybtn' + (on ? ' on' : '')} aria-pressed={on} onClick={() => { sfx('ui', on ? 'click' : 'pop'); onChange(!on); }}>{on ? '✅ I’m ready' : 'Tap when you’re ready'}</button>;
}
export const ReadyMark = ({ on }) => (on ? <span className="readymark" title="Ready">✅</span> : <span className="readymark wait" title="Not ready yet">⏳</span>);
