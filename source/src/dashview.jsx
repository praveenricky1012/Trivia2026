// Office Dash room: the organiser's live race board, and each player's game with ghosts of the others.
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { DashGame, DASH_VIEW, levelWidth } from './dash.js';
import { DASH_LEVELS, dashPoints } from './boards.js';
import { store, first, confetti, emojiBurst, pickOne, Conn, WITTY, SoundToggle, FullscreenButton } from './ui.jsx';
import { AvatarPicker, AvatarFace, savedAvatar } from './avatar.jsx';
import { sfx, startMusic, stopMusic } from './sfx.js';

// Size the canvas to its box: logical height stays 224 (14 tiles); the view widens on wide screens; crisp on HiDPI screens.
function fitCanvas(canvas, gm) {
  const wrap = canvas && canvas.closest('.dashwrap'); if (!wrap) return;
  const fs = document.fullscreenElement === wrap;
  const cs = getComputedStyle(wrap), w = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const pad = wrap.querySelector('.pad'), padH = pad ? pad.offsetHeight + 14 : 0;
  let h = fs ? innerHeight - padH - 20 : Math.min(w * DASH_VIEW.h / DASH_VIEW.w, innerHeight * 0.72);
  if ((w / h) * DASH_VIEW.h < 280) h = (w * DASH_VIEW.h) / 280;   // never narrower than 280 logical px
  const vw = Math.min(760, Math.round((w / h) * DASH_VIEW.h)), cssW = Math.round((vw * h) / DASH_VIEW.h);
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  canvas.style.width = cssW + 'px'; canvas.style.height = Math.round(h) + 'px';
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(h * dpr);
  if (gm) gm.resize(vw, canvas.height / DASH_VIEW.h);
}

const fmt = (ms) => (ms / 1000).toFixed(1) + 's';
function useTick(room, ms = 250) {
  const [, setV] = useState(0);
  useEffect(() => { const off = room.onChange(() => setV((x) => x + 1)); const t = setInterval(() => setV((x) => x + 1), ms); return () => { off(); clearInterval(t); }; }, [room, ms]);
}
// live positions of everyone (not stored in the game log: sent 4× a second, used for ghosts and the race board)
function useGhosts(room, pid) {
  const ref = useRef({});
  useEffect(() => room.net.sub('a', (m) => { if (m && m.t === 'pos' && m.pid !== pid) ref.current[m.pid] = { ...m, at: Date.now() }; }), [room, pid]);
  return ref;
}
function Pad({ game }) {   // on-screen controls for phones (multi-touch)
  const bind = (key) => ({
    onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); if (game.current) game.current.input[key] = true; },
    onPointerUp: () => { if (game.current) game.current.input[key] = false; }, onPointerCancel: () => { if (game.current) game.current.input[key] = false; },
    onContextMenu: (e) => e.preventDefault(),
  });
  return (
    <div className="pad" aria-label="Game controls">
      <div className="padl"><button type="button" aria-label="Run left" {...bind('l')}>◀</button><button type="button" aria-label="Run right" {...bind('r')}>▶</button></div>
      <button type="button" className="padj" aria-label="Jump" {...bind('j')}>JUMP</button>
    </div>
  );
}
function RaceBoard({ S, ghosts, me }) {
  const widths = useMemo(() => S.levels.map((id) => levelWidth(id)), [S.levels]);
  return (
    <ol className="raceboard" aria-label="Live race">
      {S.rank.map((p, k) => {
        const r = S.results[p.pid], g = ghosts.current[p.pid], done = r.done.length === S.levels.length;
        const cur = Math.min(r.done.length, S.levels.length - 1), frac = done ? 1 : g && g.lv === r.done.length ? Math.min(0.99, g.x / widths[cur]) : 0;
        const overall = (r.done.length + (done ? 0 : frac)) / S.levels.length;
        return (
          <li key={p.pid} className={p.pid === me ? 'me' : ''}>
            <span className="rk">{S.phase === 'over' ? ['🥇', '🥈', '🥉'][k] || k + 1 : k + 1}</span>
            <AvatarFace avatar={p.avatar} name={p.name} size={28} ring={p.color} />
            <span className="rn">{p.name}{p.pid === me ? ' (you)' : ''}<small>⭐ {r.points || 0} pts</small></span>
            <span className="rtrack"><i style={{ width: overall * 100 + '%', background: p.color }} />{S.levels.map((_, i) => <b key={i} style={{ left: ((i + 1) / S.levels.length) * 100 + '%' }} />)}<em style={{ left: overall * 100 + '%' }}>🏃</em></span>
            <span className="rt">{done ? `🏁 ${fmt(r.total)}` : `L${Math.min(r.done.length + 1, S.levels.length)} ${r.total ? '· ' + fmt(r.total) : ''}`}</span>
          </li>
        );
      })}
    </ol>
  );
}
export function DashView({ room, pid, host, status, link, onExit, onClose }) {
  useTick(room);
  const S = room.view();
  const ghosts = useGhosts(room, pid);
  const [name, setName] = useState(store.get('tm-name', '') || '');
  const [avatar, setAvatar] = useState(savedAvatar);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef(null), game = useRef(null), wrapRef = useRef(null);
  const narrow = typeof innerWidth === 'number' && innerWidth < 700;
  const me = S && S.players.find((p) => p.pid === pid);
  const r = S && me ? S.results[pid] : null;
  const playing = S && me && (S.phase === 'countdown' || S.phase === 'racing') && r.done.length < S.levels.length;
  // create the game when the race begins, start the clock at the synced start time
  useEffect(() => {
    if (!playing || game.current || !canvasRef.current) return undefined;
    const gm = new DashGame(canvasRef.current, {
      viewW: narrow ? DASH_VIEW.narrow : DASH_VIEW.w, scale: 2, levels: S.levels, color: me.color, name: first(me.name), avatar: me.avatar, clock: () => room.now(), points: dashPoints,
      onLevelDone: (lv, ms, coins, stomps) => room.act('fin', { level: lv, ms, coins, stomps }),
      onAllDone: () => { confetti(wrapRef.current, 200); emojiBurst(['🏁', '🎉', '🏆', '😎'], wrapRef.current); },
      onPos: (pos) => room.net.pub('a', { id: Math.random().toString(36).slice(2, 12), t: 'pos', pid, ...pos }),
      ghosts: () => Object.values(ghosts.current).filter((g) => Date.now() - g.at < 2000).map((g) => { const p = S.players.find((x) => x.pid === g.pid); return p ? { ...g, name: first(p.name), color: p.color, avatar: p.avatar } : null; }).filter(Boolean),
    });
    game.current = gm; fitCanvas(canvasRef.current, gm);
    return undefined;
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps
  // keep the canvas fitted on resize, rotation and full screen
  useEffect(() => {
    if (!playing) return undefined;
    const fit = () => fitCanvas(canvasRef.current, game.current); fit();
    addEventListener('resize', fit); document.addEventListener('fullscreenchange', fit);
    return () => { removeEventListener('resize', fit); document.removeEventListener('fullscreenchange', fit); };
  }, [playing]);
  // music while racing; countdown beeps
  const racingNow = playing && S.phase === 'racing';
  useEffect(() => { if (racingNow) { sfx('dash', 'go'); startMusic(150); } else stopMusic(); }, [racingNow]);
  useEffect(() => () => stopMusic(), []);
  useEffect(() => { if (game.current && S && S.phase === 'racing' && game.current.paused) game.current.start(S.startAt); }, [S && S.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!playing && game.current) { game.current.destroy(); game.current = null; } }, [playing]);
  useEffect(() => { if (game.current && /[?&]debug=1/.test(location.search)) window.__dash = game.current; });
  useEffect(() => () => { if (game.current) game.current.destroy(); game.current = null; }, []);
  useEffect(() => { if (S && S.phase === 'over' && S.winner) { confetti(null, 220); if (S.winner === pid) { sfx('dash', 'finish'); emojiBurst(['🏆', '🥳', '👑', '🎉'], null); } else if (S.players.some((p) => p.pid === pid)) sfx('trivia', 'lose'); } }, [S && S.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = S && S.phase === 'countdown' ? Math.max(1, Math.ceil((S.startAt - room.now()) / 1000)) : null;
  useEffect(() => { if (count != null) sfx('dash', 'count'); }, [count]);
  if (!S) return null;
  const left = S.deadline ? Math.max(0, Math.ceil((S.deadline - room.now()) / 1000)) : null;
  const winner = S.winner && S.players.find((p) => p.pid === S.winner);
  const join = () => { store.set('tm-name', name.trim()); sfx('ui', 'pop'); room.act('join', { name: name.trim(), avatar }); };
  return (
    <div className="board-room dash-room">
      <div className="hbar"><div className="hid"><b className="htitle">🏃 Office Dash</b> <span className="pillcode">Room {S.room}</span> <Conn st={status} />{host && <span className="hostpill">Organiser</span>}</div>
        <div className="hctl">
          <SoundToggle music />
          {left != null && <span className={'turnclock' + (left <= 30 ? ' hurry' : '')}>⏱️ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} left</span>}
          {host && S.phase === 'lobby' && <button className="b sm" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* no clipboard */ } }}>{copied ? 'Link copied!' : 'Copy invite link'}</button>}
          {host && S.phase === 'racing' && <button className="b sm red" onClick={() => room.hostEvent('end')}>End race</button>}
          {host && onClose ? <button className="b sm" onClick={onClose}>Close room</button> : <button className="b sm" onClick={onExit}>Leave</button>}
        </div></div>
      <p className="gen"><span className="genpulse" aria-hidden="true" />Levels: <b>{S.levels.map((i) => `${DASH_LEVELS[i].icon} ${DASH_LEVELS[i].name}`).join('  →  ')}</b> · {S.limitMs / 60000} min limit</p>
      {S.phase === 'lobby' && (
        <div className="gamegrid">
          <div className="panel dashintro">
            <h3>How to play</h3>
            <ul className="howto"><li>🏃 Run with <b>◀ ▶</b> (or arrow keys / A D)</li><li>⬆️ <b>JUMP</b> (Space / ↑ / W). Hold for a higher jump</li><li>🐞 Jump on Monday bugs to fix them</li><li>☕ Grab chai, bump tiffin boxes for more</li><li>🥟 Samosa = double jump for that level</li><li>🚧 Red deadline tape and pits send you back to the last checkpoint</li><li>🏁 Reach the WEEKEND flag. Most levels cleared, then most points, wins!</li><li>⭐ Points: 500 per level + speed bonus (up to 1000) + 10 per chai + 25 per bug fixed</li></ul>
          </div>
          <div className="side"><div className="panel">
            <h3>Racers ({S.players.length}/16)</h3>
            <ul className="gplayers">{S.players.map((p) => <li key={p.pid}><AvatarFace avatar={p.avatar} name={p.name} size={30} ring={p.color} /><span className="pnm">{p.name}{p.pid === pid ? ' (you)' : ''}</span></li>)}{!S.players.length && <li className="small">Nobody yet…</li>}</ul>
            {!me && <form className="joinrow" onSubmit={(e) => { e.preventDefault(); if (name.trim()) join(); }}><input className="in" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" /><button className={'b' + (host ? '' : ' go')} disabled={!name.trim()}>{host ? 'Race too' : 'Join'}</button></form>}
            {!me && name.trim() && <AvatarPicker value={avatar} onChange={setAvatar} name={name} />}
            {host ? (<><p className="small">Players open the game and type room code <b className="code">{S.room}</b>.</p><button className="b big go full" disabled={!S.players.length} onClick={() => room.hostEvent('start')}>Start the race ▶</button></>)
              : <p className="small">{me ? "You're in! 🎉 Waiting for the organiser to start the race…" : 'Enter your name to join.'}</p>}
          </div><ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i}>{e.text}</li>)}</ul></div>
        </div>
      )}
      {S.phase !== 'lobby' && (
        <div className={'gamegrid' + (playing ? ' playing' : '')}>
          {playing ? (
            <div className="boardwrap dashwrap" ref={wrapRef}>
              <div className="dashstage"><canvas ref={canvasRef} width={(narrow ? DASH_VIEW.narrow : DASH_VIEW.w) * 2} height={DASH_VIEW.h * 2} className="dashcanvas" aria-label="Office Dash game" tabIndex={0} />
                {count != null && <div className="countdown" key={count}>{count}</div>}
                <div className="dashfs"><SoundToggle music /><FullscreenButton target={wrapRef} label="Full screen" /></div></div>
              <Pad game={game} />
              {narrow && <p className="small center">Tip: tap ⛶ Full screen and turn your phone sideways 📱↔️</p>}
            </div>
          ) : (
            <div className="panel dashresult">
              {S.phase === 'over' ? (<>
                <p className="kick">Final result</p>
                <h2>{winner ? `🏆 ${winner.name} wins the race!` : 'Race over'}</h2>
                {me && <p className={'verdict ' + (S.winner === pid ? 'win' : 'lose')}>{pickOne(S.winner === pid ? WITTY.win : WITTY.lose, pid + S.gid)}</p>}
              </>) : me ? (<><h2>You finished! 🎉</h2><p className="small">⭐ {r.points} points · {fmt(r.total)} · ☕ {r.coins}. Watch the others cross the line…</p></>)
                : <><h2>Live race 🏁</h2><p className="small">{host ? 'Your racers are on their way. The board updates live.' : 'The race is on!'}</p></>}
              {count != null && <div className="countdown big" key={count}>{count}</div>}
            </div>
          )}
          <div className="side">
            <div className="panel"><h3>Live race board</h3><RaceBoard S={S} ghosts={ghosts} me={pid} /></div>
            {me && <div className="emotes" role="group" aria-label="Send a reaction">{['😂', '😱', '🔥', '👏', '🐞', '🙏'].map((e) => <button key={e} type="button" onClick={() => room.act('emote', { emoji: e })} aria-label={'Send ' + e}>{e}</button>)}</div>}
            <ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i} className={'k-' + (e.kind || '')}>{e.text}</li>)}</ul>
          </div>
        </div>
      )}
    </div>
  );
}
