// The dashboard announcement board on screen: players see the organiser's posts live and join with one tap;
// the organiser posts notes and room codes (from the dashboard or from inside a room) and removes old posts.
import React, { useEffect, useMemo, useState } from 'react';
import { AnnounceBoard, cleanCode, validCode } from './board.js';
import { sfx } from './sfx.js';

/* global __PREVIEW__ */
export function useBoard(token, enabled = true) {
  const board = useMemo(() => (enabled && !__PREVIEW__ ? new AnnounceBoard().start(token) : null), [token, enabled]);
  const [, set] = useState(0);
  useEffect(() => { if (!board) return undefined; const off = board.on(() => set((n) => n + 1)); return () => { off(); board.stop(); }; }, [board]);
  return board;
}
const ago = (at) => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const ICON = { trivia: '🧠', emoji: '😜', ludo: '🎲', snakes: '🐍', dash: '🏃', devil: '😈', tank: '💥', turbo: '🏎️' };

// players: the live list on the home page
export function BoardFeed({ board, onJoin, onWatch }) {
  const posts = board ? board.visible() : [];
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  if (!board) return null;
  return (
    <section className="card annboard" aria-label="Announcements from the organiser" aria-live="polite">
      <h3><i className="dot" aria-hidden="true" />Live now</h3>
      {!board.ready && <p className="small">Checking for announcements…</p>}
      {board.ready && !posts.length && <p className="small">No announcements right now. When the organiser opens a room, it shows up here, ready to join or watch.</p>}
      {posts.some((p) => p.code) && <p className="small">Can't play right now, or the game is full? Tap 👁️ Watch to see it live.</p>}
      <ul className="posts">{posts.map((p) => (
        <li key={p.id} className="post">
          <span className="pi" aria-hidden="true">{ICON[p.game] || '📣'}</span>
          <div className="pb">{p.text && <p>{p.text}</p>}<small>{ago(p.at)}</small></div>
          {p.code && <span className="postbtns"><button type="button" className="b go codebtn" onClick={() => { sfx('ui', 'pop'); onJoin(p.code); }} aria-label={`Join room ${p.code}`}>Join <b>{p.code}</b> ▶</button>
            {onWatch && <button type="button" className="b sm watchcode" onClick={() => { sfx('ui', 'click'); onWatch(p.code); }} aria-label={`Watch room ${p.code} live`}>👁️ Watch</button>}</span>}
        </li>))}</ul>
    </section>
  );
}

// organiser: write to the board
export function BoardEditor({ board }) {
  const [text, setText] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  if (!board) return null;
  const posts = board.visible();
  const post = async (e) => {
    e.preventDefault(); setErr('');
    if (code && !validCode(code)) { setErr('Room codes are 4 to 12 letters, numbers or dashes.'); return; }
    setBusy(true); try { await board.post({ text: text.trim(), code: code || null }); setText(''); setCode(''); sfx('ui', 'pop'); } catch { setErr("Couldn't post. Check your connection."); } setBusy(false);
  };
  return (
    <section className="card annboard edit" aria-label="Dashboard announcements">
      <h3>📣 Announcements on the home page</h3>
      <p className="small">Everyone who opens the site sees these live. Add a room code and players join with one tap.</p>
      <form className="annform" onSubmit={post}>
        <input className="in" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="e.g. Friday quiz starts at 5 pm! 🎉" aria-label="Announcement" />
        <input className="in code" value={code} maxLength={12} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="ROOM CODE" aria-label="Room code to join (optional)" />
        <button className="b go" disabled={busy || (!text.trim() && !code)}>{busy ? 'Posting…' : 'Post'}</button>
      </form>
      {err && <p className="err" role="alert">{err}</p>}
      {posts.length > 0 && <ul className="posts">{posts.map((p) => (
        <li key={p.id} className="post"><span className="pi" aria-hidden="true">{ICON[p.game] || '📣'}</span>
          <div className="pb">{p.text && <p>{p.text}</p>}<small>{p.code ? `Room ${p.code} · ` : ''}{ago(p.at)}</small></div>
          <button type="button" className="b sm" onClick={() => board.remove(p.id)} aria-label="Delete this post">Delete</button></li>))}</ul>}
      {posts.length > 1 && <button type="button" className="link" onClick={() => board.clear()}>Clear all posts</button>}
    </section>
  );
}

// when your own match is over: the other rooms that are live right now, to watch with one tap
export function LiveGames({ except }) {
  const board = useBoard(null);
  if (!board) return null;
  const posts = board.visible().filter((p) => p.code && p.code !== except);
  if (!posts.length) return null;
  return (
    <section className="card annboard livegames" aria-label="Watch other live games">
      <h3>👀 Watch other live games</h3>
      <ul className="posts">{posts.map((p) => (
        <li key={p.id} className="post"><span className="pi" aria-hidden="true">{ICON[p.game] || '🎮'}</span>
          <div className="pb"><p>{p.text || `Room ${p.code}`}</p><small>Room {p.code}</small></div>
          <a className="b sm go" href={'#watch-' + p.code} onClick={() => sfx('ui', 'pop')} aria-label={`Watch room ${p.code}`}>👁️ Watch</a></li>))}</ul>
    </section>
  );
}
