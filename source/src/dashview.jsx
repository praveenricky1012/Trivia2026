// Office Dash room: the organiser's live race board, and each player's game with ghosts of the others.
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { DashGame, DASH_VIEW, levelWidth } from './dash.js';
import { DevilGame, DEVIL_VIEW, levelWidth as devilWidth } from './devil.js';
import { DASH_LEVELS, dashPoints, DEVIL_LEVELS, devilPoints } from './boards.js';
import { store, first, confetti, emojiBurst, pickOne, Conn, WITTY, SoundToggle, FullscreenButton, isFull, setFull, upgradeFull, KickButton, ManagePlayers, InviteBox, ReadyToggle, ReadyMark, poolList, forcedOf, CornerCode } from './ui.jsx';
import { RunItBack, useRunItBack } from './rematch.jsx';
import { CrowdPanel } from './crowdui.jsx';
import { CommsDock, useComms } from './commsui.jsx';
import { LiveGames } from './boardui.jsx';
import { Removed } from './games.jsx';

// the two races share this screen; each brings its own engine, levels, scoring, sounds and how-to
const RACES = {
  dash: { title: '🏃 Office Dash', Engine: DashGame, view: DASH_VIEW, defs: DASH_LEVELS, width: levelWidth, pack: 'dash', tempo: 150, runner: '🏃', emotes: ['😂', '😱', '🔥', '👏', '🐞', '🙏'],
    points: dashPoints, fin: (lv, ms, coins, stomps) => ({ level: lv, ms, coins, stomps }), cta: 'Start the race ▶', verb: 'Race too',
    howto: ['🏃 Run with <b>◀ ▶</b> (or arrow keys / A D)', '⬆️ <b>JUMP</b> (Space / ↑ / W). Hold for a higher jump', '🐞 Jump on Monday bugs to fix them', '☕ Grab chai, bump tiffin boxes for more', '🥟 Samosa = double jump for that level', '🚧 Red deadline tape and pits send you back to the last checkpoint', '🏁 Reach the WEEKEND flag. Most levels cleared, then most points, wins!', '⭐ Points: 500 per level + speed bonus (up to 1000) + 10 per chai + 25 per bug fixed'] },
  devil: { title: '😈 Devil’s Door', Engine: DevilGame, view: DEVIL_VIEW, defs: DEVIL_LEVELS, width: devilWidth, pack: 'devil', tempo: 132, runner: '😈', emotes: ['😂', '💀', '😱', '😈', '👏', '🙏'],
    points: devilPoints, fin: (lv, ms, x) => ({ level: lv, ms, deaths: (x && x.deaths) || 0 }), cta: 'Open the doors ▶', verb: 'Play too',
    howto: ['🚪 Reach the door. That’s it. That’s the whole game…', '😈 …except every level has a trick: floors that fall, spikes that pop up, doors that run away', '🏃 Move with <b>◀ ▶</b> (arrow keys / A D), jump with <b>JUMP</b> (Space / ↑ / W)', '💀 Die? You’re back in a blink. Learn the trick and try again', '🏆 Most levels cleared wins, then most points (300 + speed bonus − 15 per death)'] },
};
import { AvatarPicker, AvatarFace, savedAvatar } from './avatar.jsx';
import { sfx, startMusic, stopMusic } from './sfx.js';

// Size the canvas to its box: logical height stays 224 (14 tiles); the view widens on wide screens; crisp on HiDPI screens.
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
function fitCanvas(canvas, gm) {
  const wrap = canvas && canvas.closest('.dashwrap'); if (!wrap) return;
  const fs = isFull(wrap);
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
function RaceBoard({ S, ghosts, me, cfg }) {
  const widths = useMemo(() => S.levels.map((id) => cfg.width(id)), [S.levels, cfg]);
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
            <span className="rn">{p.name}{p.pid === me ? ' (you)' : ''}<small>⭐ {r.points || 0} pts{S.game === 'devil' ? ` · 💀 ${(r.deaths || 0) + (g && g.lv === r.done.length && !done ? g.k || 0 : 0)}` : ''}</small></span>
            <span className="rtrack"><i style={{ width: overall * 100 + '%', background: p.color }} />{S.levels.map((_, i) => <b key={i} style={{ left: ((i + 1) / S.levels.length) * 100 + '%' }} />)}<em style={{ left: overall * 100 + '%' }}>{cfg.runner}</em></span>
            <span className="rt">{done ? `🏁 ${fmt(r.total)}` : `L${Math.min(r.done.length + 1, S.levels.length)} ${r.total ? '· ' + fmt(r.total) : ''}`}</span>
          </li>
        );
      })}
    </ol>
  );
}
export const DashView = (props) => <RaceView kind="dash" {...props} />;
export const DevilView = (props) => <RaceView kind="devil" {...props} />;
function RaceView({ kind, room, pid, host, status, link, onExit, onClose, onPost, watchStart }) {
  const cfg = RACES[kind];
  const comms = useComms(room.net, pid);
  useTick(room);
  const S = room.view();
  const ghosts = useGhosts(room, pid);
  const [name, setName] = useState(store.get('tm-name', '') || '');
  const [avatar, setAvatar] = useState(savedAvatar);
  const canvasRef = useRef(null), game = useRef(null), wrapRef = useRef(null);
  const narrow = typeof innerWidth === 'number' && innerWidth < 700;
  const me = S && S.players.find((p) => p.pid === pid);
  const r = S && me ? S.results[pid] : null;
  const playing = S && me && (S.phase === 'countdown' || S.phase === 'racing') && r.done.length < S.levels.length;
  // spectating: anyone without a running game (visitors, spectators, finished racers, the organiser) can watch live
  const [watchOn, setWatchOn] = useState(!host), [watchPid, setWatchPid] = useState(null), [lobbyWatch, setLobbyWatch] = useState(!!watchStart);
  const specLive = !!S && !playing && S.phase === 'racing' && watchOn;
  const specCanvas = useRef(null), specGame = useRef(null);
  const runners = S ? S.players.filter((p) => S.results[p.pid] && S.results[p.pid].done.length < S.levels.length) : [];
  const target = () => {
    const live = Object.values(ghosts.current).filter((g) => Date.now() - g.at < 2500);
    const pick = (watchPid && live.find((g) => g.pid === watchPid)) || live.filter((g) => S.players.some((p) => p.pid === g.pid)).sort((a, b) => b.lv - a.lv || b.x - a.x)[0];
    if (!pick) return null; const p = S.players.find((x) => x.pid === pick.pid); const res = S.results[pick.pid];
    return { ...pick, name: p ? first(p.name) : 'Runner', total: (res ? res.deaths : 0) + (pick.k || 0) };
  };
  const targetRef = useRef(target); targetRef.current = target;
  useEffect(() => {
    if (!specLive || !specCanvas.current) return undefined;
    const gm = new cfg.Engine(specCanvas.current, {
      viewW: narrow ? cfg.view.narrow : cfg.view.w, scale: 2, levels: S.levels, color: '#fff', name: '', clock: () => room.now(), points: cfg.points,
      watch: () => targetRef.current(),
      ghosts: () => Object.values(ghosts.current).filter((g) => Date.now() - g.at < 2000).map((g) => { const p = S.players.find((x) => x.pid === g.pid); return p ? { ...g, name: first(p.name), color: p.color, avatar: p.avatar } : null; }).filter(Boolean),
    });
    specGame.current = gm; const fit = () => fitCanvas(specCanvas.current, gm); fit(); addEventListener('resize', fit);
    return () => { removeEventListener('resize', fit); gm.destroy(); specGame.current = null; };
  }, [specLive]); // eslint-disable-line react-hooks/exhaustive-deps
  // create the game when the race begins, start the clock at the synced start time
  useEffect(() => {
    if (!playing || game.current || !canvasRef.current) return undefined;
    const gm = new cfg.Engine(canvasRef.current, {
      viewW: narrow ? cfg.view.narrow : cfg.view.w, scale: 2, levels: S.levels, color: me.color, name: first(me.name), avatar: me.avatar, clock: () => room.now(), points: cfg.points,
      onLevelDone: (...a) => room.act('fin', cfg.fin(...a)),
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
  useEffect(() => { if (racingNow) { sfx(cfg.pack, 'go'); startMusic(cfg.tempo); } else stopMusic(); }, [racingNow]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopMusic(), []);
  // phones: the race fills the screen as it starts (true full screen follows the first touch where the browser allows it)
  useEffect(() => { if (playing && coarse() && wrapRef.current) setFull(wrapRef.current, true, { real: false }); }, [playing]);
  // late arrivals let in by the organiser start their clock when they join, not at the race start
  useEffect(() => { if (game.current && S && S.phase === 'racing' && game.current.paused) game.current.start(Math.max(S.startAt, (S.late || {})[pid] || 0)); }, [S && S.phase, playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!playing && game.current) { game.current.destroy(); game.current = null; } }, [playing]);
  useEffect(() => { if (game.current && /[?&]debug=1/.test(location.search)) window.__dash = game.current; if (kind === 'devil') window.__devil = game.current; });
  useEffect(() => () => { if (game.current) game.current.destroy(); game.current = null; }, []);
  useEffect(() => { if (S && S.phase === 'over' && S.winner) { confetti(null, 220); if (S.winner === pid) { sfx(cfg.pack, 'finish'); emojiBurst(['🏆', '🥳', '👑', '🎉'], null); } else if (S.players.some((p) => p.pid === pid)) sfx('trivia', 'lose'); } }, [S && S.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = S && S.phase === 'countdown' ? Math.max(1, Math.ceil((S.startAt - room.now()) / 1000)) : null;
  useEffect(() => { if (count != null) sfx(cfg.pack, 'count'); }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  useRunItBack(room, S, pid);
  if (!S) return null;
  if (!host && (S.kicked || []).includes(pid)) return <Removed onExit={onExit} />;
  const left = S.deadline ? Math.max(0, Math.ceil((S.deadline - room.now()) / 1000)) : null;
  const winner = S.winner && S.players.find((p) => p.pid === S.winner);
  const join = () => { store.set('tm-name', name.trim()); sfx('ui', 'pop'); room.act('join', { name: name.trim(), avatar }); };
  return (
    <div className="board-room dash-room">
      <div className="hbar"><div className="hid"><b className="htitle">{cfg.title}</b> <span className="pillcode">Room {S.room}</span> <Conn st={status} />{host && <span className="hostpill">Organiser</span>}</div>
        <div className="hctl">
          <SoundToggle music />
          {left != null && <span className={'turnclock' + (left <= 30 ? ' hurry' : '')}>⏱️ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} left</span>}
          {host && <ManagePlayers players={S.players.map((p) => ({ pid: p.pid, name: p.name, avatar: p.avatar, online: room.online(p.pid) }))} watching={poolList(S.spect)} waiting={poolList(S.waiting)} kicked={S.kicked} kickedNames={S.kickedNames} vmuted={S.vmuted} muteAll={S.muteAll} act={(t, d) => room.hostEvent(t, d)} admitNote={S.startAt ? 'Late arrivals start from level 1 with their own clock.' : null} />}
          {host && S.phase === 'racing' && <button className={'b sm' + (watchOn ? ' on' : '')} aria-pressed={watchOn} onClick={() => setWatchOn(!watchOn)}>📺 Watch live</button>}
          {!host && me && S.phase !== 'over' && r && r.done.length < S.levels.length && <button className="b sm" onClick={() => room.act('spec')} title="Stop racing and watch">👁️ Spectate</button>}
          {host && S.phase === 'racing' && <button className="b sm red" onClick={() => room.hostEvent('end')}>End race</button>}
          {host && onClose ? <button className="b sm" onClick={onClose}>Close room</button> : <button className="b sm" onClick={onExit}>Leave</button>}
        </div></div>
      <p className="gen"><span className="genpulse" aria-hidden="true" />Levels: <b>{S.levels.length > 5 ? `${S.levels.length} levels: ${cfg.defs[S.levels[0]].icon} ${cfg.defs[S.levels[0]].name} → … → ${cfg.defs[S.levels[S.levels.length - 1]].icon} ${cfg.defs[S.levels[S.levels.length - 1]].name}` : S.levels.map((i) => `${cfg.defs[i].icon} ${cfg.defs[i].name}`).join('  →  ')}</b> · {S.limitMs / 60000} min limit</p>
      <CrowdPanel room={room} S={S} pid={pid} host={host} />
      {host && S.phase !== 'lobby' && <CornerCode code={S.room} />}
      {S.phase === 'lobby' && (
        <div className="gamegrid">
          <div className="panel dashintro">
            <h3>How to play</h3>
            <ul className="howto">{cfg.howto.map((h) => <li key={h} dangerouslySetInnerHTML={{ __html: h }} />)}</ul>
            {host && <InviteBox link={link} code={S.room} onPost={onPost} players={(S.players || []).map((p) => ({ pid: p.pid, name: p.name, avatar: p.avatar, team: p.team }))} />}
          </div>
          <div className="side"><div className="panel">
            <h3>Racers ({S.players.length}/16)</h3>
            <ul className="gplayers">{S.players.map((p) => <li key={p.pid}><AvatarFace avatar={p.avatar} name={p.name} size={30} ring={p.color} /><span className="pnm">{p.name}{p.pid === pid ? ' (you)' : ''}</span><ReadyMark on={!!(S.ready || {})[p.pid]} />{host && <KickButton name={p.name} onKick={() => room.hostEvent('kick', { target: p.pid })} />}</li>)}{!S.players.length && <li className="small">Nobody yet…</li>}</ul>
            {me && <ReadyToggle on={!!(S.ready || {})[pid]} onChange={(v) => room.act('ready', { on: v })} />}
            {!me && (lobbyWatch || (S.spect || {})[pid]) && <div className="watchbar"><span>👁️ Watching</span>{(S.spect || {})[pid] && (S.spect || {})[pid].byHost ? <small>The organiser made you a spectator</small> : <button type="button" className="b sm go" onClick={() => { setLobbyWatch(false); if ((S.spect || {})[pid]) join(); }}>Join instead</button>}</div>}
            {!me && !lobbyWatch && !(S.spect || {})[pid] && <form className="joinrow" onSubmit={(e) => { e.preventDefault(); if (name.trim()) join(); }}><input className="in" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" /><button className={'b' + (host ? '' : ' go')} disabled={!name.trim()}>{host ? cfg.verb : 'Join'}</button></form>}
            {!me && !lobbyWatch && !(S.spect || {})[pid] && name.trim() && <AvatarPicker value={avatar} onChange={setAvatar} name={name} />}
            {!me && !host && !lobbyWatch && !(S.spect || {})[pid] && <button type="button" className="b sm watchbtn" onClick={() => setLobbyWatch(true)}>👁️ Just watch</button>}
            {host ? (<><p className="small">{Object.values(S.ready || {}).filter(Boolean).length} of {S.players.length} ready</p><button className="b big go full" disabled={!S.players.length} onClick={() => room.hostEvent('start')}>{cfg.cta}</button></>)
              : <p className="small">{me ? "You're in! 🎉 Waiting for the organiser to start the race…" : 'Enter your name to join.'}</p>}
          </div><ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i}>{e.text}</li>)}</ul></div>
        </div>
      )}
      {S.phase !== 'lobby' && (
        <div className={'gamegrid' + (playing ? ' playing' : '')}>
          {playing ? (
            <div className="boardwrap dashwrap" ref={wrapRef} onPointerDownCapture={() => { if (coarse()) upgradeFull(); }}>
              <div className="dashstage"><canvas ref={canvasRef} width={(narrow ? cfg.view.narrow : cfg.view.w) * 2} height={cfg.view.h * 2} className={'dashcanvas ' + kind} aria-label={cfg.title + ' game'} tabIndex={0} />
                {count != null && <div className="countdown" key={count}>{count}</div>}
                <div className="dashfs"><SoundToggle music /><FullscreenButton target={wrapRef} label="Full screen" landscape /></div></div>
              <Pad game={game} />
              {narrow && <p className="small center">Tip: tap ⛶ Full screen and turn your phone sideways 📱↔️</p>}
            </div>
          ) : specLive ? (
            <div className="boardwrap dashwrap specwrap">
              {me && r && r.done.length === S.levels.length && <div className="watchbar mine"><span>🏁 You finished! ⭐ {r.points} pts · {fmt(r.total)}{kind === 'devil' ? ` · 💀 ${r.deaths}` : ''}</span><small>Now watching the others live 👀</small></div>}
              <div className="dashstage"><canvas ref={specCanvas} width={(narrow ? cfg.view.narrow : cfg.view.w) * 2} height={cfg.view.h * 2} className={'dashcanvas ' + kind} aria-label={`Spectating ${cfg.title}`} /></div>
              <div className="watchpick" role="group" aria-label="Who to watch"><span>👁️ Watch:</span>
                <button type="button" className={'b sm' + (!watchPid ? ' on' : '')} aria-pressed={!watchPid} onClick={() => setWatchPid(null)}>🏆 Leader</button>
                {runners.map((p) => <button key={p.pid} type="button" className={'b sm' + (watchPid === p.pid ? ' on' : '')} aria-pressed={watchPid === p.pid} onClick={() => setWatchPid(p.pid)}>{first(p.name)}{kind === 'devil' ? ` 💀${S.results[p.pid].deaths + ((ghosts.current[p.pid] && ghosts.current[p.pid].lv === S.results[p.pid].done.length && ghosts.current[p.pid].k) || 0)}` : ''}</button>)}
                {host && <button type="button" className="b sm" onClick={() => setWatchOn(false)}>Hide</button>}
              </div>
              {!me && !host && !(S.waiting || {})[pid] && !((S.spect || {})[pid] && (S.spect || {})[pid].byHost) && <button type="button" className="b sm go" onClick={() => { const nm = name.trim() || 'Player'; store.set('tm-name', nm); room.act('join', { name: nm, avatar }); }}>✋ Ask to join the race</button>}
              {(S.waiting || {})[pid] && <p className="small">Asked to join · waiting for the organiser</p>}
            </div>
          ) : (
            <div className="panel dashresult">
              {S.phase === 'over' ? (<>
                <p className="kick">Final result</p>
                <h2>{winner ? `🏆 ${winner.name} wins the race!` : 'Race over'}</h2>
                {me && <p className={'verdict ' + (S.winner === pid ? 'win' : 'lose')}>{pickOne(S.winner === pid ? WITTY.win : WITTY.lose, pid + S.gid)}</p>}
                {host ? <RunItBack room={room} /> : <><p className="small">If the organiser runs it back, you join the new game by yourself.</p><LiveGames except={S.room} /></>}
              </>) : me ? (<><h2>You finished! 🎉</h2><p className="small">⭐ {r.points} points · {fmt(r.total)} · {kind === 'devil' ? `💀 ${r.deaths}` : `☕ ${r.coins}`}. Watch the others finish…</p></>)
                : <><h2>Live race 🏁</h2><p className="small">{host ? 'Your racers are on their way. The board updates live.' : 'The race is on!'}</p></>}
              {count != null && <div className="countdown big" key={count}>{count}</div>}
            </div>
          )}
          <div className="side">
            <div className="panel"><h3>Live race board</h3><RaceBoard S={S} ghosts={ghosts} me={pid} cfg={cfg} /></div>
            {me && <div className="emotes" role="group" aria-label="Send a reaction">{cfg.emotes.map((e) => <button key={e} type="button" onClick={() => room.act('emote', { emoji: e })} aria-label={'Send ' + e}>{e}</button>)}</div>}
            <ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i} className={'k-' + (e.kind || '')}>{e.text}</li>)}</ul>
          </div>
        </div>
      )}
      {comms && <CommsDock comms={comms} me={host && !me ? { name: 'Organiser', host: true } : me ? { name: me.name, avatar: me.avatar, host } : { name: (name.trim() || 'Spectator') + ' 👁️', avatar }} people={[...S.players, ...poolList(S.spect)]} kicked={S.kicked || []} forced={forcedOf(S, 'host-' + S.room)} />}
    </div>
  );
}
