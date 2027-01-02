// The Daily Challenge: ten questions a day, the same for everyone, one go each, scored and timed by the server.
// Streaks (days in a row) and a weekly board (Monday to Sunday) keep people coming back.
import React, { useEffect, useRef, useState } from 'react';
import { serverInfo } from './net.js';
import { myPid, myKey, store, confetti, useMusic } from './ui.jsx';
import { sfx } from './sfx.js';
import { useSiteStatus } from './sitestatus.js';

/* global __PREVIEW__ */
async function call(path, body) {
  const srv = serverInfo(); if (!srv) return { ok: false, data: { error: 'No game server.' } };
  try {
    const r = await fetch(srv.http + '/api/daily' + path, body ? { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'omit', cache: 'no-store' });
    let data = {}; try { data = await r.json(); } catch { /* not json */ }
    return { ok: r.ok, status: r.status, data };
  } catch { return { ok: false, data: { error: "Couldn't reach the game server. Check your connection." } }; }
}
export const dailyInfo = () => call('/info?pid=' + encodeURIComponent(myPid()));
const fmtS = (ms) => (ms / 1000).toFixed(1) + ' s';

function Board({ info, me }) {
  if (!info || !info.board) return null;
  return (
    <div className="dboard">
      <h2 className="h3">Today’s board <small>{info.played} played</small></h2>
      {!info.board.length ? <p className="small">No scores yet. Be the first!</p> : (
        <ol>{info.board.map((r, k) => <li key={k} className={me && r.name === me.name && r.score === me.score ? 'me' : ''}><b>{['🥇', '🥈', '🥉'][k] || k + 1}</b><span>{r.name}</span><small>{r.right}/10 · {fmtS(r.ms)}</small><em>{r.score}</em></li>)}</ol>)}
    </div>
  );
}

const days = (n) => n + (n === 1 ? ' day' : ' days');
const md = (d) => { const [, m, dd] = String(d || '').split('-').map(Number); return m ? dd + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] : ''; };

// this week's totals, Monday to Sunday
function WeekBoard({ week }) {
  if (!week || !week.board) return null;
  return (
    <div className="dweek">
      <h2 className="h3">This week’s board <small>{md(week.from)} – {md(week.to)} · {week.players} played</small></h2>
      {!week.board.length ? <p className="small">No scores this week yet.</p> : (
        <ol>{week.board.map((r, k) => <li key={k} className={r.me ? 'me' : ''}><b>{['🥇', '🥈', '🥉'][k] || k + 1}</b><span>{r.name}</span><small>{days(r.days)} · {r.right} right</small><em>{r.score}</em></li>)}</ol>)}
    </div>
  );
}
// days in a row with a finished challenge
function Streak({ n, best, live }) {
  if (!n) return null;
  return <p className="dstreak" role="status"><span aria-hidden="true">🔥</span> {days(n)} in a row{live ? ': play today to keep it going' : ''}{best > n ? ` · best ${days(best)}` : ''}</p>;
}

// home page card
export function DailyCard({ go }) {
  const [info, setInfo] = useState(null);
  const paused = useSiteStatus().off.includes('daily');
  useEffect(() => { if (__PREVIEW__) return undefined; let on = true; dailyInfo().then((r) => { if (on && r.ok) setInfo(r.data); }); return () => { on = false; }; }, []);
  const done = info && info.mine && info.mine.done, st = info && info.streak;
  return (
    <section className="card dailycard" aria-label="Daily Challenge">
      <div className="dcart" aria-hidden="true">🗓️</div>
      <div className="dcbody">
        <span className="mood">Every day</span>
        <h3>Daily Challenge</h3>
        <p className="small">Ten new questions every day, never repeated, the same for everyone. One go, 15 seconds each, faster answers score more.{info ? ` ${info.played} played today.` : ''}</p>
        {st && st.n > 0 && <Streak n={st.n} live={!st.today} />}
      </div>
      {paused ? <p className="pausedtag">⏸ Paused by the organiser</p>
        : <button type="button" className={'b ' + (done ? '' : 'go')} onClick={() => go('daily')} disabled={__PREVIEW__}>{done ? `Your score: ${info.mine.score} · see the board` : 'Play today’s challenge'}</button>}
    </section>
  );
}

export function DailyView({ onExit }) {
  useMusic('quiz');
  const [info, setInfo] = useState(null), [stage, setStage] = useState('intro'), [err, setErr] = useState('');
  const [name, setName] = useState(() => store.get('tm-name', '') || ''), [q, setQ] = useState(null), [res, setRes] = useState(null), [fin, setFin] = useState(null);
  const [score, setScore] = useState(0), [busy, setBusy] = useState(false), [left, setLeft] = useState(15);
  const deadline = useRef(0), me = useRef({ pid: myPid(), pk: myKey() });
  const load = async () => { const r = await dailyInfo(); if (r.ok) { setInfo(r.data); if (r.data.mine && r.data.mine.done) setStage('done'); } else setErr(r.data.error || 'Could not load the challenge.'); };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (stage !== 'q' || !q) return undefined;
    const t = setInterval(() => { const s = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)); setLeft(s); if (s <= 0) clearInterval(t); }, 200);
    return () => clearInterval(t);
  }, [stage, q]);
  const show = (d) => { setQ(d.q); setScore(d.score || 0); deadline.current = Date.now() + d.q.secs * 1000 - Math.max(0, (d.now || 0) - (d.servedAt || 0)); setLeft(d.q.secs); setRes(null); setStage('q'); };
  const start = async (e) => {
    e && e.preventDefault(); setErr(''); setBusy(true); store.set('tm-name', name.trim());
    const r = await call('/start', { ...me.current, name: name.trim() }); setBusy(false);
    if (!r.ok) { setErr(r.data.error || 'Could not start.'); if (r.data.done) load(); return; }
    sfx('ui', 'pop'); show(r.data);
  };
  const answer = async (a) => {
    if (busy || res) return; setBusy(true);
    const r = await call('/answer', { ...me.current, i: q.i, a }); setBusy(false);
    if (!r.ok) { setErr(r.data.error || 'That answer did not count.'); return; }
    setRes({ ...r.data, pick: a }); setScore(r.data.score);
    sfx('ui', r.data.correct ? 'pop' : 'click');
    if (r.data.final) { setTimeout(() => { setFin(r.data.final); setStage('final'); if (r.data.final.rank <= 3) confetti(null, 200); }, 1800); return; }
    setTimeout(async () => { const n = await call('/next', me.current); if (n.ok) show(n.data); else setErr(n.data.error || 'Could not load the next question.'); }, 1800);
  };
  return (
    <div className="pcard daily">
      <div className="dhead"><p className="kick">Daily Challenge · {info ? info.day : '…'}</p><button type="button" className="link" onClick={onExit}>Back home</button></div>
      {err && <p className="err" role="alert">{err}</p>}
      {stage === 'intro' && (<>
        <h1 className="h2">Ten questions. One go. Today’s board. 🗓️</h1>
        <p className="small">Everyone gets the same questions today. You have 15 seconds for each; a right answer scores 100, plus up to 50 for speed. The server keeps the time and the answers, so it’s fair for everyone.</p>
        <form className="dstart" onSubmit={start}>
          <input className="in" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Your name for the board" aria-label="Your name for the board" autoComplete="nickname" />
          <button className="b big go" disabled={busy || name.trim().length < 2}>{busy ? 'Starting…' : 'Start ▶'}</button>
        </form>
        <Board info={info} />
        <WeekBoard week={info && info.week} />
      </>)}
      {stage === 'q' && q && (
        <div className="dq">
          <div className="dqtop"><span className="pillcode">{q.i + 1} / {q.of}</span><span className="small">{q.category}</span><b className="dscore">{score} pts</b></div>
          <div className={'dtimer' + (left <= 5 ? ' low' : '')} aria-live="off"><i style={{ width: (100 * left) / q.secs + '%' }} /><span>{left} s</span></div>
          {q.emoji && <p className="emoji big">{q.emoji}</p>}
          <h1 className="qtitle">{q.prompt}</h1>
          <div className="opts" role="group" aria-label="Answers">{q.options.map((o, k) => {
            const cls = res ? (k === res.answer ? ' right' : k === res.pick ? ' wrong' : ' dim') : '';
            return <button key={k} type="button" className={'opt o' + k + cls} disabled={!!res || busy} onClick={() => answer(k)}><span className="ol">{'ABCD'[k]}</span>{o}</button>;
          })}</div>
          {res && <p className={'verdict ' + (res.correct ? 'win' : 'lose')} role="status">{res.correct ? `Right! +${res.pts}` : res.late ? 'Too slow, no points.' : 'Not this time.'}{res.fact ? ` ${res.fact}` : ''}</p>}
        </div>)}
      {stage === 'final' && fin && (<>
        <h1 className="h2">{fin.rank <= 3 ? ['🥇', '🥈', '🥉'][fin.rank - 1] : '🎉'} {fin.score} points</h1>
        <p>You got <b>{fin.right} of {fin.of}</b> right in {fmtS(fin.ms)}. You’re <b>#{fin.rank}</b> of {fin.played} today.</p>
        <Streak n={fin.streak} best={fin.best} />
        <Board info={fin} me={{ name: name.trim(), score: fin.score }} />
        <WeekBoard week={fin.week} />
        <p className="small">A new set of questions, never used before, opens at midnight (India time).</p>
      </>)}
      {stage === 'done' && info && info.mine && (<>
        <h1 className="h2">You’ve played today ✅</h1>
        <p>Your score: <b>{info.mine.score}</b> ({info.mine.right}/10){info.mine.rank ? <> · <b>#{info.mine.rank}</b> today</> : null}. Come back tomorrow for a new set.</p>
        {info.streak && <Streak n={info.streak.n} best={info.streak.best} />}
        <Board info={info} me={info.mine} />
        <WeekBoard week={info.week} />
      </>)}
    </div>
  );
}
