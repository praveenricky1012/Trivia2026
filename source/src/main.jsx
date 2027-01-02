import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { LocalBus, LocalNet, newRoomCode, openNet } from './net.js';
import { LiveRoom } from './live.js';
import { HostController } from './host.js';
import { TEAM_IDS } from './core.js';
import { THEMES, DEFAULT_PLAN, MAX_PER_ROUND, TIME_CHOICES, secsFor, MIX_PRESETS, DEFAULT_MIX, mixLabel, getBank, history as playHistory, freshStats, buildGame, online, retired, PLAYED_KEY } from './questions.js';
import { fetchNewQuestions } from './online.js';
import { bankSync } from './serverbank.js';
import {
  APP, DEFAULT_ROSTER, FUN_NAMES, ALL_DIFFS, store, myPid, myKey, first, teamOf, copyText, fx, confetti,
  Av, Scoreboard, Countdown, NextIn, Conn, Answered, RoundProgress, Leaderboard, RoundIntro, QMeta, QBody, Fact, Feed, Podium, DiffPicker,
  FetchPanel, HostTools, QueueBox, WITTY, pickOne, Generating, AwayNote, emojiBurst, winnerOf, SoundToggle, FullscreenButton,
  KickButton, ManagePlayers, InviteBox, ReadyToggle, ReadyMark, forcedOf, Logo, CornerCode, ThemePicker, applyTheme, savedTheme, useMusic,
} from './ui.jsx';
import { useBoard, BoardFeed, LiveGames } from './boardui.jsx';
import { InfoPage, InfoHub, SiteFooter, INFO_RE, INFO_PAGES } from './info.jsx';
import { InboxChip } from './inboxui.jsx';
import { InstallApp, registerApp } from './installapp.jsx';
import { cleanCode, validCode, funCode, CODE_RE } from './board.js';
import { AvatarPicker, savedAvatar } from './avatar.jsx';
import { CommsDock, useComms } from './commsui.jsx';
import { sfx, brandChime } from './sfx.js';
import { LobbyChat } from './lobbychat.jsx';
import { CrowdPanel } from './crowdui.jsx';
import { DailyCard, DailyView } from './daily.jsx';
import { BoardView, anyReducer, ALL_PLAYER_TYPES, GAME_TYPES, DASH_TYPES, DEVIL_TYPES, TANK_TYPES, TURBO_TYPES, autoSkip, boardScript } from './games.jsx';
import { TurboView, CarArt } from './turboview.jsx';
import { TRACKS } from './turbomaps.js';
import { TankView } from './tankview.jsx';
import { ARENAS } from './tankmaps.js';
import { DashView, DevilView } from './dashview.jsx';
import { DEVIL_LEVELS } from './boards.js';
import { DASH_LEVELS } from './boards.js';
import { login as orgLogin, resume as orgResume, logout as orgLogout, api as orgApi, isOrganiser, signedInWith, organiserDevice } from './auth.js';
import { useSiteStatus } from './sitestatus.js';
import { AdminArea } from './adminui.jsx';
import { GAME_NAMES } from '../server/account.js';

/* global __PREVIEW__, __PUBLIC_URL__ */

// view of the room for this device, refreshed on every change and 4× a second (the schedule moves on its own)
function useRoomView(room, ms = 250) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!room) return undefined;
    const off = room.onChange(() => setV((x) => x + 1)); const t = setInterval(() => setV((x) => x + 1), ms);
    return () => { off(); clearInterval(t); };
  }, [room, ms]);
  return useMemo(() => {
    if (!room) return null; const s = room.view(); if (!s) return room.closed ? { phase: 'closed' } : null;
    for (const [pid, p] of Object.entries(s.players)) p.online = !p.placeholder && room.online(pid);
    s.hostOnline = room.hostOnline(); s.closed = room.closed;
    return s;
  }, [room, v]); // eslint-disable-line react-hooks/exhaustive-deps
}

/* ---------- organiser screen ---------- */
function HostScreen({ ctl, room, s, link, status, demo, onClose, fresh, onBank, onPost }) {
  const comms = useComms(room.net, room.pid);
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const cardRef = useRef(null), hostRef = useRef(null);
  const q = s.q, r = s.reveal, clock = () => room.now();
  useMusic('quiz');
  const joined = Object.values(s.players || {}).filter((p) => !p.placeholder && !p.spect).length, seen = useRef(joined);
  useEffect(() => { if (joined > seen.current) sfx('ui', 'dingdong'); seen.current = joined; }, [joined]);   // a doorbell when someone joins
  useEffect(() => { if (q) sfx('trivia', 'question'); }, [q && q.i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (r) sfx('trivia', r.correct.length ? 'correct' : 'wrong'); }, [!!r, q && q.i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.phase === 'intro') sfx('trivia', 'round'); }, [s.phase === 'intro' && s.intro && s.intro.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const players = Object.entries(s.players);
  const waiting = players.filter(([, p]) => !p.team);
  const notJoined = s.roster.filter((rr) => !players.find(([, p]) => p.name.toLowerCase() === rr.name.toLowerCase()));
  const ready = players.filter(([, p]) => p.team && p.online).length >= 2 && s.queue && s.queue.total > 0;
  const copy = async () => { if (await copyText(link)) { setCopied(true); setTimeout(() => setCopied(false), 2000); } };
  useEffect(() => { if (r && r.correct.length && !demo) confetti(cardRef.current, 90); }, [r && q && q.i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.phase === 'final') { ctl.reconcile(); sfx('trivia', 'win'); const w = winnerOf(s); if (w) { confetti(null, 220); emojiBurst(['🏆', '🥳', '🎉', '👑'], null); } } }, [s.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="host" ref={hostRef}>
      <div className="hbar">
        <div className="hid"><b className="htitle">{s.title}</b> <span className="pillcode">Room {s.room}</span> {demo ? <span className="conn">● Demo with bots</span> : <Conn st={status} />}{fresh && <span className="freshchip" data-testid="freshchip" title="Unplayed questions left in the bank">🧠 {fresh}</span>}</div>
        <div className="hctl">
          <ManagePlayers players={players.filter(([, p]) => !p.spect).map(([id, p]) => ({ pid: id, name: p.name, avatar: p.avatar, online: p.online || p.placeholder, extra: p.team ? teamOf(s, p.team).name : 'no team' }))}
            watching={players.filter(([, p]) => p.spect).map(([id, p]) => ({ pid: id, name: p.name, avatar: p.avatar }))} kicked={s.kicked} kickedNames={s.kickedNames} vmuted={s.vmuted} muteAll={s.muteAll} act={(t, d) => room.hostEvent(t, d)} />
          <FullscreenButton target={hostRef} />
          {s.phase !== 'lobby' && s.phase !== 'final' && (confirmEnd ? <><button className="b sm red" onClick={() => { setConfirmEnd(false); ctl.end(); }}>End now</button><button className="b sm" onClick={() => setConfirmEnd(false)}>Keep playing</button></> : <button className="b sm" onClick={() => setConfirmEnd(true)}>End game</button>)}
        </div>
      </div>
      <Generating s={s} />
      {!demo && <CrowdPanel room={room} S={s} pid={room.pid} host />}
      {s.phase !== 'final' && <HostTools ctl={ctl} s={s} onBank={onBank} />}
      {s.phase !== 'lobby' && s.phase !== 'final' && <p className="livenote">⏱️ The quiz runs on its own schedule. You can switch tabs or close this one: it keeps going for everyone, and results appear automatically.</p>}

      {!demo && s.phase !== 'lobby' && s.phase !== 'final' && <CornerCode code={s.room} />}
      {s.phase === 'lobby' && (
        <div className="lobby">
          {!demo && (
            <div className="joinbox">
              <InviteBox link={link} code={s.room} onPost={onPost} players={players.filter(([, p]) => !p.spect && !p.placeholder && p.online).map(([id, p]) => ({ pid: id, name: p.name, avatar: p.avatar, team: p.team }))} />
              <p className="kick">Players join here</p>
              <div className="joinrow"><input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Join link" /><button className="b" onClick={copy}>{copied ? 'Copied!' : 'Copy link'}</button></div>
              <p className="small">Or open the game link and enter room code <b className="code">{s.room}</b></p>
            </div>
          )}
          <div className="lobbygrid">
            <div>
              <div className="teams">
                {s.teams.map((t) => {
                  const mem = players.filter(([, p]) => p.team === t.id);
                  return (
                    <div key={t.id} className={'team t' + t.id}>
                      <h3><span>{t.name}</span> <span className="cnt">{mem.length}</span></h3>
                      {mem.length ? <ul>{mem.map(([id, p]) => (
                        <li key={id} className={p.spect ? 'watching' : ''}><Av avatar={p.avatar} name={p.name} team={t.id} online={p.online || p.placeholder} size={30} /><span className="pn">{p.name}{p.spect ? <em> 👁️ watching</em> : p.placeholder ? <em> (added, not joined yet)</em> : !p.online && <em> (offline)</em>}</span>{!p.placeholder && <ReadyMark on={!!(s.ready || {})[id]} />}
                          <select className="mv" aria-label={`Move ${p.name} to another team`} value={t.id} onChange={(e) => ctl.move(id, e.target.value)}>{s.teams.map((tt) => <option key={tt.id} value={tt.id}>{tt.name}</option>)}</select>
                          <KickButton name={p.name} onKick={() => ctl.kick(id)} /></li>
                      ))}</ul> : <p className="empty">Waiting for players…</p>}
                    </div>
                  );
                })}
              </div>
              {waiting.length > 0 && (
                <div className="waiting"><h3>Waiting for a team</h3><ul>{waiting.map(([id, p]) => (
                  <li key={id}><Av avatar={p.avatar} name={p.name} size={30} /><span className="pn">{p.name}</span>{s.teams.map((t) => <button key={t.id} className={'b sm tb' + t.id} onClick={() => ctl.move(id, t.id)}>{t.name}</button>)}</li>
                ))}</ul></div>
              )}
            </div>
            <QueueBox s={s} />
          </div>
          <div className="lobbyfoot">
            <p className="small">{players.length} of {s.maxPlayers} joined · {Object.values(s.ready || {}).filter(Boolean).length} ready{notJoined.length ? ` · not here yet: ${notJoined.slice(0, 6).map((n) => first(n.name)).join(', ')}${notJoined.length > 6 ? ` +${notJoined.length - 6}` : ''}` : ''}</p>
            <div className="row">
              <button className="b" onClick={() => ctl.shuffleTeams()} disabled={players.length < 2}>Shuffle teams</button>
              <button className="b big go" onClick={() => ctl.start()} disabled={!ready}>Start the game ▶</button>
            </div>
            {!ready && <p className="small">{s.queue && !s.queue.total ? 'No unplayed questions for this setup. Fetch new questions online, or use "Reset & load fresh questions" in setup.' : 'Needs at least 2 online players in teams.'}</p>}
          </div>
          <Feed s={s} />
        </div>
      )}

      {s.phase === 'intro' && s.intro && (
        <div className="stagegrid">
          <div className="qcard"><RoundProgress s={s} /><RoundIntro intro={s.intro} /><div className="row"><NextIn endAt={s.segEnd} clock={clock} label="First question" /><button className="b" onClick={() => ctl.next()}>Skip intro ▶</button></div></div>
          <div className="side"><Scoreboard s={s} /><Leaderboard s={s} /></div>
        </div>
      )}

      {(s.phase === 'question' || s.phase === 'reveal') && q && (
        <div className="stagegrid">
          <div className={'qcard' + (q.risk ? ' risk' : '')} ref={cardRef} key={q.i}>
            <RoundProgress s={s} />
            <QMeta q={q} />
            <h2 className="qtext">{q.prompt}</h2>
            <QBody q={q} reveal={r} />
            {s.phase === 'question' && <Countdown endAt={s.segEnd} clock={clock} secs={q.secs} mult={q.mult} />}
            {s.phase === 'question' && <div className="row"><span className="small">{Object.keys(s.answered).length} answered{q.risk ? ` · 🎲 ${Object.keys(s.risked || {}).length} going double` : ''}</span><button className="b" onClick={() => ctl.next()}>Reveal now</button></div>}
            {s.phase === 'reveal' && !r && <p className="small">Revealing…</p>}
            {r && (
              <div className="reveal">
                <p className="answer">Answer: <b>{r.show}</b></p>
                <p className="react">{r.react}</p>
                <Fact text={r.why} credit={r.credit} />
                <p className="small">{r.correct.length ? `${r.correct.length} got it: ${r.correct.map((id) => first((s.players[id] || {}).name || '?')).join(', ')}` : 'Nobody got it! 🙈'}{r.fastest && s.players[r.fastest] ? ` · fastest: ${first(s.players[r.fastest].name)} ⚡` : ''}</p>
                {q.risk && r.risky && r.risky.length > 0 && <p className="hotline">🎲 {r.risky.map((id) => `${first((s.players[id] || {}).name || '?')} ${r.pts[id] > 0 ? '+' + r.pts[id] : r.pts[id] || 0}`).join('   ')}</p>}
                {r.hot && r.hot.length > 0 && <p className="hotline">{r.hot.map((h) => `🔥 ${first((s.players[h.pid] || {}).name || '?')} ×${h.streak}`).join('   ')}</p>}
                {Object.entries(r.bonus || {}).map(([t, v]) => <p key={t} className={'bonus t' + t}>+{v} team spirit bonus for {teamOf(s, t).name}: everyone got it! 🤝</p>)}
                <div className="row"><NextIn endAt={s.segEnd} clock={clock} label={q.n === q.total ? 'Results' : 'Next question'} /><button className="b big go" onClick={() => ctl.next()}>{q.n === q.total ? 'See the results ▶' : 'Next now ▶'}</button></div>
              </div>
            )}
          </div>
          <div className="side">
            <Scoreboard s={s} />
            <Leaderboard s={s} limit={6} />
            {s.phase === 'question' && <Answered s={s} />}
            <Feed s={s} />
          </div>
        </div>
      )}

      {s.phase === 'final' && (
        <div className="finalwrap">
          <Podium s={s} />
          <div className="row center">
            <button className="b big go" onClick={() => ctl.playAgain()}>Play again (new questions)</button>
            {onClose && <button className="b" onClick={onClose}>Close room</button>}
          </div>
        </div>
      )}
      {comms && <CommsDock comms={comms} me={{ name: 'Organiser', host: true }} people={players.map(([id, p]) => ({ pid: id, name: p.name, avatar: p.avatar }))} kicked={s.kicked || []} forced={forcedOf(s, room.pid)} />}
    </div>
  );
}

/* ---------- player screen ---------- */
function PlayerScreen(props) {   // the game screen, plus the talk bar once you've joined (or while watching)
  const { room, pid } = props;
  const s = useRoomView(room), comms = useComms(room.net, pid);
  useMusic('quiz');
  const [watch, setWatch] = useState(props.watchStart ? { name: store.get('tm-name', '') || 'Spectator' } : null);   // { name } while watching without a place in the game
  const me = s && s.players && s.players[pid];
  const people = s ? Object.entries(s.players || {}).map(([id, p]) => ({ pid: id, name: p.name, avatar: p.avatar })) : [];
  const talker = me ? { name: me.name, avatar: me.avatar } : watch ? { name: watch.name + ' 👁️' } : null;
  return (<>
    <PlayerGame {...props} watch={watch} setWatch={setWatch} />
    {comms && talker && !props.demo && s && s.players && <CommsDock comms={comms} me={talker} people={people} kicked={s.kicked || []} forced={forcedOf(s, 'host-' + s.room)} />}
  </>);
}
// a read-only view of the quiz for spectators: everything players see, without answering
function WatchView({ s, room, banner }) {
  const clock = () => room.now(), q = s.q, r = s.reveal;
  return (
    <div className="pcard watchcard">
      <div className="watchbar"><span>👁️ Spectating</span>{banner}</div>
      <CrowdPanel room={room} S={s} pid={room.pid} />
      {s.phase === 'lobby' && (<><h2>Waiting for the organiser to start ⏳</h2>
        <div className="pteams">{(s.teams || []).map((t) => <div key={t.id} className={'pteam t' + t.id}><h3>{t.name}</h3><div className="avs">{Object.entries(s.players).filter(([, p]) => p.team === t.id && !p.spect).map(([id, p]) => <span key={id} className="chip"><Av avatar={p.avatar} name={p.name} team={t.id} online={p.online} size={24} />{first(p.name)}</span>)}</div></div>)}</div></>)}
      {s.phase === 'intro' && s.intro && <><RoundProgress s={s} compact /><RoundIntro intro={s.intro} /></>}
      {(s.phase === 'question' || s.phase === 'reveal') && q && (<>
        <RoundProgress s={s} compact /><QMeta q={q} /><h2 className="qtitle">{q.prompt}</h2>
        <QBody q={q} reveal={r} disabled onPick={null} />
        {s.phase === 'question' && <Countdown endAt={s.segEnd} clock={clock} secs={q.secs} mult={q.mult} />}
        {s.phase === 'question' && <Answered s={s} />}
        {r && <div className="reveal"><p className="answer">Answer: <b>{r.show}</b></p><p className="react">{r.react}</p></div>}
      </>)}
      {s.phase === 'final' ? <><Podium s={s} /><LiveGames except={s.room} /></> : <><Scoreboard s={s} /><Leaderboard s={s} limit={6} /></>}
    </div>
  );
}
function PlayerGame({ room, pid, status, demo, suggest, watch, setWatch = () => {} }) {
  const s = useRoomView(room);
  const [name, setName] = useState(store.get('tm-name', '') || suggest || '');
  const [avatar, setAvatar] = useState(savedAvatar);
  const [filter, setFilter] = useState('');
  const [team, setTeam] = useState(null);
  const [picked, setPicked] = useState(null); const [sentFor, setSentFor] = useState(-1);
  const [risk, setRisk] = useState(false);
  const [waitLong, setWaitLong] = useState(false);
  const [shake, setShake] = useState(false);
  const [askSpec, setAskSpec] = useState(false);
  const cardRef = useRef(null), keyPick = useRef(null);
  useEffect(() => {   // keyboard: 1-4 or A-D answers (the touch screen works as before)
    const on = (e) => { if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '') || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); const i = '1234'.includes(k) ? Number(k) - 1 : 'abcd'.indexOf(k); if (i >= 0 && keyPick.current) { e.preventDefault(); keyPick.current(i); } };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on);
  }, []);

  useEffect(() => { const t = setTimeout(() => setWaitLong(true), 9000); return () => clearTimeout(t); }, []);
  const me = s && s.players && s.players[pid];
  const qi = s && s.q ? s.q.i : -1;
  const r = s && s.reveal;
  useEffect(() => { setPicked(null); setRisk(false); if (qi >= 0) sfx('trivia', 'question'); }, [qi]);
  const secsLeft = s && s.phase === 'question' && s.segEnd ? Math.ceil((s.segEnd - room.now()) / 1000) : null;
  useEffect(() => { if (secsLeft != null && secsLeft <= 5 && secsLeft > 0) sfx('trivia', 'tick'); }, [secsLeft]);
  useEffect(() => { if (s && s.phase === 'intro') sfx('trivia', 'round'); }, [s && s.phase === 'intro' && s.intro && s.intro.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!r || !me || !me.team) return undefined;
    if (r.correct.includes(pid)) { sfx('trivia', 'correct'); confetti(cardRef.current, 150); emojiBurst(['🎉', '🔥', '⭐', '🙌'], cardRef.current); return undefined; }
    sfx('trivia', 'wrong'); setShake(true); const t = setTimeout(() => setShake(false), 650); return () => clearTimeout(t);
  }, [r && qi]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s && s.phase === 'final' && me && me.team) { const w = winnerOf(s); if (w && w.id === me.team) { sfx('trivia', 'win'); confetti(null, 220); emojiBurst(['🏆', '🥳', '👑', '🎉'], null); } else sfx('trivia', 'lose'); } }, [s && s.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return <div className="pcard center"><p className="kick">Connecting…</p><h2>Finding the game 🔍</h2>{!demo && <Conn st={status} />}{waitLong && <p className="small">Still waiting. Check the room code, and make sure the organiser has opened the room.</p>}</div>;
  if (s.closed || s.phase === 'closed') return <div className="pcard center"><h2>The organiser closed this game 👋</h2><p className="small">Thanks for playing!</p></div>;
  if ((s.kicked || []).includes(pid)) return <div className="pcard center removed"><p className="big">🚪</p><h2>You were removed by the host</h2><p className="small">You can't rejoin this room unless the organiser lets you back in.</p></div>;
  const clock = () => room.now();

  if (!me && watch) return <WatchView s={s} room={room} banner={<button type="button" className="b sm go" onClick={() => setWatch(null)}>Join the game</button>} />;
  if (me && me.spect) return <WatchView s={s} room={room} banner={me.specByHost ? <small>The organiser made you a spectator. They can let you back in.</small> : <button type="button" className="b sm go" onClick={() => room.join(me.name, me.team, me.avatar)}>Play again</button>} />;
  if (!me) {
    const roster = s.roster.length ? s.roster : null;
    const taken = new Set(Object.values(s.players).filter((p) => p.online).map((p) => p.name.toLowerCase()));
    const reserved = Object.values(s.players).find((p) => p.placeholder && p.name === name);
    const list = roster ? roster.filter((x) => x.name.toLowerCase().includes(filter.toLowerCase())) : [];
    const entry = roster && roster.find((x) => x.name === name);
    const needTeam = s.teamMode === 'choose' && !(entry && entry.team) && !reserved;
    const counts = Object.fromEntries((s.teams || []).map((t) => [t.id, Object.values(s.players).filter((p) => p.team === t.id).length]));
    const join = () => { store.set('tm-name', name); sfx('ui', 'pop'); room.join(name, team, avatar); };
    const live = s.phase !== 'lobby' && s.phase !== 'final';
    return (
      <div className="pcard">
        <p className="kick">{s.title} · Room {s.room}{live ? ' · game in progress' : ''}</p>
        <Generating s={s} />
        <h2>Who are you? 👀</h2>
        {live && <p className="small">The game has already started. Join now and you'll play from the next question.</p>}
        {roster ? (<>
          {roster.length > 8 && <input className="in" placeholder="Search your name" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Search your name" />}
          <div className="names">{list.map((x) => {
            const isTaken = taken.has(x.name.toLowerCase());
            return <button key={x.name} type="button" className={'nm' + (name === x.name ? ' on' : '')} disabled={isTaken} onClick={() => setName(x.name)}><Av name={x.name} team={x.team} size={28} /><span>{x.name}</span>{isTaken && <em>playing</em>}</button>;
          })}</div>
        </>) : <input className="in" placeholder="Your name" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-label="Your name" />}
        {name && needTeam && (<>
          <h3>Pick your team</h3>
          <div className="teampick">{(s.teams || []).map((t) => <button key={t.id} type="button" className={'tp t' + t.id + (team === t.id ? ' on' : '')} onClick={() => setTeam(t.id)}><b>{t.name}</b><span>{counts[t.id]} joined</span></button>)}</div>
        </>)}
        {name && reserved && <p className="small">The organiser added you to <b>{teamOf(s, reserved.team).name}</b>{reserved.score ? ` with ${reserved.score} points` : ''}.</p>}
        {name && !reserved && entry && entry.team && <p className="small">The organiser put you in <b>{teamOf(s, entry.team).name}</b>.</p>}
        {name && <AvatarPicker value={avatar} onChange={setAvatar} name={name} />}
        <button className="b big go full" disabled={!name || (needTeam && !team)} onClick={join}>Join the game</button>
        <button type="button" className="b full watchbtn" onClick={() => { sfx('ui', 'click'); setWatch({ name: name || 'Spectator' }); }}>👁️ Just watch</button>
        {s.rejects && s.rejects[pid] && <p className="err">{s.rejects[pid]}</p>}
      </div>
    );
  }

  const myTeam = me.team ? teamOf(s, me.team) : null;
  const header = (<>
    <div className={'phead t' + (me.team || 'x')}><Av name={me.name} team={me.team} size={34} />
      <div><b>{first(me.name)}</b><small>{myTeam ? myTeam.name : 'Waiting for a team'} · {me.score} pts{(me.streak || 0) >= 2 ? ` · 🔥${me.streak}` : ''}</small></div>{!demo && <Conn st={status} />}
      {!demo && s.phase !== 'final' && <button type="button" className="ib specbtn" title="Watch instead of playing" aria-label="Watch instead of playing" onClick={() => setAskSpec(true)}>👁️</button>}</div>
    {askSpec && <div className="askspec" role="alertdialog" aria-label="Watch instead of playing?"><span>Watch instead of playing? Your points stay with your team.</span><button type="button" className="b sm go" onClick={() => { setAskSpec(false); room.act('spec'); }}>Watch</button><button type="button" className="b sm" onClick={() => setAskSpec(false)}>Keep playing</button></div>}
  </>);

  if (s.phase === 'lobby') {
    const others = (s.teams || []).filter((t) => t.id !== me.team);
    return (
      <div className="pcard">
        {header}
        <h2>You're in! 🎉</h2>
        <Generating s={s} />
        <p className="small">{myTeam ? `Team: ${myTeam.name}.` : 'The organiser will put you in a team.'} Waiting for the organiser to start… ⏳</p>
        <ReadyToggle on={!!(s.ready || {})[pid]} onChange={(v) => room.act('ready', { on: v })} />
        {s.teamMode === 'choose' && me.team && others.length > 0 && <div className="row"><span className="small">Switch team:</span>{others.map((t) => <button key={t.id} className={'b sm tb' + t.id} onClick={() => room.chooseTeam(t.id)}>{t.name}</button>)}</div>}
        {s.teamMode === 'choose' && <TeamUp s={s} pid={pid} room={room} />}
        <div className="pteams">{(s.teams || []).map((t) => (
          <div key={t.id} className={'pteam t' + t.id}><h3>{t.name}</h3><div className="avs">{Object.entries(s.players).filter(([, p]) => p.team === t.id).map(([id, p]) => <span key={id} className="chip"><Av avatar={p.avatar} name={p.name} team={t.id} online={p.online} size={24} />{first(p.name)}</span>)}</div></div>
        ))}</div>
        <Feed s={s} />
      </div>
    );
  }
  if (s.phase === 'final') {
    const w = winnerOf(s); const won = w && w.id === me.team;
    return <div className="pcard">{header}<p className={'verdict ' + (won ? 'win' : 'lose')}>{pickOne(won ? WITTY.win : WITTY.lose, pid + s.gid)}</p><Podium s={s} /><p className="small center">You scored <b>{me.score}</b> points · {me.correct || 0} correct · best streak {me.best || 0}</p>{!demo && <LiveGames except={s.room} />}</div>;
  }
  if (s.phase === 'intro' && s.intro) return <div className="pcard">{header}<AwayNote s={s} /><RoundProgress s={s} compact /><RoundIntro intro={s.intro} /><Scoreboard s={s} /></div>;

  const q = s.q; if (!q) return <div className="pcard center">{header}<h2>Get ready… ⏳</h2></div>;
  const iAnswered = !!s.answered[pid] || sentFor === q.i;
  const submit = (val) => { if (iAnswered || !me.team) return; setSentFor(q.i); sfx('trivia', 'lock'); room.answer(q.qid, val, q.risk && risk); };
  keyPick.current = s.phase === 'question' && q.options && !iAnswered && me.team ? (i) => { if (i < q.options.length) { setPicked(i); submit(i); } } : null;
  const gotIt = r && r.correct.includes(pid), d = r && r.detail && r.detail[pid];
  const myPts = r && r.pts ? r.pts[pid] : null;
  return (
    <div className={'pcard' + (shake ? ' shake' : '') + (q.risk ? ' risk' : '')} ref={cardRef}>
      {header}
      <AwayNote s={s} />
      <RoundProgress s={s} compact />
      <QMeta q={q} />
      <h2 className="qtitle">{q.prompt}</h2>
      {q.risk && s.phase === 'question' && !iAnswered && (
        <button type="button" className={'riskbtn' + (risk ? ' on' : '')} aria-pressed={risk} onClick={() => setRisk(!risk)}>
          <span>🎲</span><span><b>{risk ? 'Going double!' : 'Go double or nothing?'}</b><small>{risk ? '×2 points if right, −100 if wrong. Tap to play safe.' : 'Tap before you answer. Right = ×2, wrong = −100'}</small></span>
        </button>
      )}
      <QBody q={q} picked={picked} reveal={r} disabled={iAnswered || s.phase !== 'question' || !me.team} onPick={s.phase === 'question' ? (i) => { setPicked(i); submit(i); } : null} />
      {s.phase === 'question' && <Countdown endAt={s.segEnd} clock={clock} secs={q.secs} mult={q.mult} />}
      {s.phase === 'question' && !iAnswered && q.options && !demo && <p className="small center keyhint">⌨️ On a computer, press <kbd>1</kbd>–<kbd>{q.options.length}</kbd> or <kbd>A</kbd>–<kbd>{'ABCD'[q.options.length - 1]}</kbd> · on a phone, just tap</p>}
      {s.phase === 'question' && iAnswered && <p className="locked">Locked in{q.risk && (s.risked || {})[pid] ? ' (double or nothing!)' : ''}! 🔒 Waiting for the others…</p>}
      {s.phase === 'question' && !me.team && <p className="small">You'll play from the next question once you're in a team.</p>}
      {s.phase === 'reveal' && !r && <p className="small center">Revealing… 🥁</p>}
      {r && (
        <div className={'pres ' + (gotIt ? 'ok' : 'no')}>
          <b className="big">{gotIt ? `+${myPts} points!` : myPts < 0 ? `${myPts} points` : iAnswered ? 'Not this time' : 'Too slow!'}</b>
          <p className="witty">{pickOne(gotIt ? WITTY.right : iAnswered ? WITTY.wrong : WITTY.slow, pid + q.qid)}</p>
          {gotIt && d && <p className="calc">100 + {d.speed} speed{d.mult > 1 ? ` · ×${d.mult} round` : ''}{d.sm > 1 ? ` · ×${d.sm} streak` : ''}{d.risk ? ' · ×2 double!' : ''}</p>}
          {!gotIt && d && d.risk && <p className="calc">Double or nothing didn't pay off this time.</p>}
          {gotIt && d && d.streak >= 2 && <p className="streak">🔥 {d.streak} in a row!{d.streak === 2 ? ' One more for ×1.5' : d.streak === 4 ? ' One more for ×2' : ''}</p>}
          <p>Answer: <b>{r.show}</b></p>
          <p className="react">{r.react}</p>
          {r.bonus && r.bonus[me.team] && <p className={'bonus t' + me.team}>+{r.bonus[me.team]} team spirit bonus! 🤝</p>}
        </div>
      )}
      {r && <Fact text={r.why} credit={r.credit} />}
      <Scoreboard s={s} />
      {s.phase === 'question' && <Answered s={s} />}
      {r && <Leaderboard s={s} limit={5} me={pid} />}
    </div>
  );
}

// ask someone to be on your team; they accept and you both land on the same team
function TeamUp({ s, pid, room }) {
  const me = s.players[pid]; const [to, setTo] = useState('');
  const asked = (s.pairs || {})[pid];
  const incoming = Object.entries(s.pairs || {}).filter(([from, target]) => target === pid && s.players[from]).map(([from]) => from);
  const options = Object.entries(s.players).filter(([id, p]) => id !== pid && !p.placeholder && !p.spect && p.team !== me.team);
  return (
    <div className="teamup">
      {incoming.map((from) => <div key={from} className="pairreq" role="alert"><span>🤝 <b>{first(s.players[from].name)}</b> wants to team up with you</span>
        <button type="button" className="b sm go" onClick={() => room.act('pairOk', { from })}>Accept</button><button type="button" className="b sm" onClick={() => room.act('pairNo', { from })}>No thanks</button></div>)}
      {asked && s.players[asked] ? <p className="small">⏳ Waiting for {first(s.players[asked].name)} to accept…</p> : options.length > 0 && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (to) { room.act('pair', { to }); setTo(''); sfx('ui', 'pop'); } }}>
          <label className="small" htmlFor="pairto">🤝 Team up with</label>
          <select id="pairto" className="in sm" value={to} onChange={(e) => setTo(e.target.value)}><option value="">choose a player…</option>{options.map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}</select>
          <button className="b sm" disabled={!to}>Ask</button>
        </form>)}
    </div>
  );
}

/* ---------- organiser setup ---------- */
function MixPicker({ value, onChange }) {
  const preset = MIX_PRESETS.find((p) => p.mix === value);
  const [custom, setCustom] = useState(!preset);
  return (
    <div className="mix">
      <div className="mixbtns" role="group" aria-label="Question focus">
        {MIX_PRESETS.map((p) => <button key={p.id} type="button" className={'dbtn' + (!custom && value === p.mix ? ' on mixon' : '')} aria-pressed={!custom && value === p.mix} onClick={() => { setCustom(false); onChange(p.mix); }}>{p.id === 'india' ? '🇮🇳 ' : p.id === 'global' ? '🌍 ' : '⚖️ '}{p.label}</button>)}
        <button type="button" className={'dbtn' + (custom ? ' on mixon' : '')} aria-pressed={custom} onClick={() => setCustom(true)}>🎚️ Custom mix</button>
      </div>
      {custom && (
        <label className="slider"><span>🇮🇳 India <b>{value}%</b></span>
          <input type="range" min="0" max="100" step="10" value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Percentage of India-related questions" />
          <span><b>{100 - value}%</b> Global 🌍</span></label>
      )}
      <div className="mixbar" aria-hidden="true"><i style={{ width: value + '%' }} /></div>
    </div>
  );
}
function TimePick({ t, value, onChange }) {   // time limit per question for one round
  return (
    <span className="timepick" role="group" aria-label={`Time limit for ${t.name}`}>
      {TIME_CHOICES.map((n) => <button key={n} type="button" className={'tpk' + (value === n ? ' on' : '')} aria-pressed={value === n} onClick={() => onChange(n)}>{n}s</button>)}
    </span>
  );
}
function HostSetup({ onOpen, demo, presetMode }) {
  const saved = store.get('mct-setup', null);
  const key = demo ? PLAYED_KEY + '-demo' : PLAYED_KEY;
  const [ver, setVer] = useState(0);
  const bank = useMemo(() => getBank(), [ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mode, setMode] = useState(presetMode || saved?.mode || 'trivia');
  const [diffs, setDiffs] = useState(saved?.diffs?.length ? saved.diffs : ALL_DIFFS);
  const [mix, setMix] = useState(saved?.mix != null ? saved.mix : DEFAULT_MIX);
  const played = useMemo(() => playHistory.get(key), [key, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = useMemo(() => freshStats(bank, played, diffs), [bank, played, diffs]);
  const [confirmReset, setConfirmReset] = useState(false); const [resetting, setResetting] = useState(false); const [resetMsg, setResetMsg] = useState('');
  const [showFetch, setShowFetch] = useState(false);
  const [title, setTitle] = useState(saved?.title || APP);
  const [teams, setTeams] = useState(saved?.teams?.length >= 2 ? saved.teams.map((t) => t.name) : [FUN_NAMES[0], FUN_NAMES[1]]);
  const [roster, setRoster] = useState(saved?.roster || DEFAULT_ROSTER.map((name) => ({ name, team: null })));
  const [newName, setNewName] = useState('');
  const [maxPlayers, setMax] = useState(saved?.maxPlayers || 16);
  const [teamMode, setTeamMode] = useState(saved?.teamMode || 'choose');
  const [plan, setPlan] = useState(() => { const p = { ...DEFAULT_PLAN }; if (saved?.plan) for (const t of THEMES) if (saved.plan[t.id] != null) p[t.id] = saved.plan[t.id]; return p; });
  const [emojiCount, setEmojiCount] = useState(saved?.emojiCount || 15);
  const [secs, setSecs] = useState(() => Object.fromEntries(THEMES.map((t) => [t.id, secsFor(t, saved?.secs)])));
  const [revealSecs, setRevealSecs] = useState(saved?.revealSecs || 8);
  const usePlan = useMemo(() => (mode === 'emoji' ? { emoji: emojiCount } : plan), [mode, emojiCount, plan]);
  const total = THEMES.reduce((n, t) => n + (usePlan[t.id] || 0), 0);
  const preview = useMemo(() => buildGame(bank, usePlan, played, diffs, mix, secs), [bank, usePlan, played, diffs, mix, secs]);
  const ids = TEAM_IDS.slice(0, teams.length);
  const setTeamFor = (i, t) => setRoster((r) => r.map((x, k) => (k === i ? { ...x, team: t } : x)));
  const add = () => { const n = newName.trim(); if (!n || roster.find((r) => r.name.toLowerCase() === n.toLowerCase())) return; setRoster([...roster, { name: n, team: null }]); setNewName(''); };
  const open = () => {
    const tlist = teams.map((n, i) => ({ id: TEAM_IDS[i], name: n.trim() || 'Team ' + TEAM_IDS[i] }));
    const cfg = { title: title.trim() || APP, teams: tlist, roster: roster.map((r) => ({ ...r, team: r.team && ids.includes(r.team) ? r.team : null })), maxPlayers: Math.max(2, Number(maxPlayers) || 2), teamMode, plan: usePlan, diffs, mix, mode, revealSecs, secs };
    store.set('mct-setup', { ...cfg, plan, emojiCount }); onOpen(cfg);
  };
  // "Reset & load fresh questions": played questions are deleted for good (never served again), then brand-new ones are fetched
  const hardReset = async () => {
    setResetting(true); setResetMsg('');
    const gone = playHistory.get(key);
    retired.add(gone); online.remove(gone); playHistory.reset(key);
    bankSync.retire([...gone]);
    let added = 0; const errs = [];
    for (const r of ['weird', 'decode', 'rapid', 'factfiction']) {
      try { const res = await fetchNewQuestions({ roundId: r, diffs, amount: 10, bank: getBank() }); online.add(res.added); bankSync.addOnline(res.added); added += res.added.length; } catch (e) { errs.push(e.message); }
    }
    setVer((v) => v + 1); setResetting(false); setConfirmReset(false);
    setResetMsg(`${gone.size} played questions deleted for good · ${added} brand-new questions loaded${errs.length ? ' (some question services were unreachable, try Fetch again later)' : ''}.`);
  };
  const randomNames = () => { const pool = FUN_NAMES.slice().sort(() => Math.random() - 0.5); setTeams(teams.map((_, i) => pool[i])); };
  return (
    <div className="setup">
      <h2>Set up the game</h2>
      <section>
        <span className="lbl">What are we playing?</span>
        <div className="modes" role="group" aria-label="Game type">
          <button type="button" className={'modecard' + (mode === 'trivia' ? ' on' : '')} aria-pressed={mode === 'trivia'} onClick={() => setMode('trivia')}><span className="mi">🧠</span><b>Trivia rounds</b><small>Mix of 8 round types</small></button>
          <button type="button" className={'modecard' + (mode === 'emoji' ? ' on' : '')} aria-pressed={mode === 'emoji'} onClick={() => setMode('emoji')}><span className="mi">😜</span><b>Emoji Quiz</b><small>Guess movies, words, phrases and places</small></button>
        </div>
      </section>
      <section><label className="lbl" htmlFor="gt">Game title</label><input id="gt" className="in" value={title} onChange={(e) => setTitle(e.target.value)} /></section>
      <section>
        <span className="lbl">Question focus</span>
        <MixPicker value={mix} onChange={setMix} />
        <span className="lbl" style={{ marginTop: 12 }}>Difficulty</span>
        <DiffPicker value={diffs} onChange={setDiffs} />
        <Generating s={{ label: mixLabel(mix, diffs), mode }} />
      </section>
      <section>
        <div className="lblrow"><span className="lbl">Teams ({teams.length})</span><button type="button" className="link" onClick={randomNames}>Random funny names</button></div>
        <div className="teamins">{teams.map((n, i) => (
          <div key={i} className={'teamin t' + TEAM_IDS[i]}><span className="tdot" aria-hidden="true" /><input className="in" aria-label={`Team ${TEAM_IDS[i]} name`} value={n} onChange={(e) => setTeams(teams.map((x, k) => (k === i ? e.target.value : x)))} />
            {teams.length > 2 && <button type="button" className="ib" aria-label={`Remove team ${n}`} onClick={() => setTeams(teams.filter((_, k) => k !== i))}>✕</button>}</div>
        ))}</div>
        {teams.length < TEAM_IDS.length && <button type="button" className="b sm" onClick={() => setTeams([...teams, FUN_NAMES.find((x) => !teams.includes(x)) || 'Team ' + TEAM_IDS[teams.length]])}>+ Add a team</button>}
      </section>
      <section>
        {mode === 'emoji' ? (
          <div className="th on"><span className="ti" aria-hidden="true">😜</span><div className="thx"><b>Emoji Quiz</b><small>{stats.by.emoji.fresh} unplayed emoji puzzles · {secs.emoji}s each</small><TimePick t={THEMES.find((x) => x.id === 'emoji')} value={secs.emoji} onChange={(n) => setSecs({ ...secs, emoji: n })} /></div>
            <select className="in sm" aria-label="Questions in Emoji Quiz" value={emojiCount} onChange={(e) => setEmojiCount(Number(e.target.value))}>{[5, 10, 15, 20, 25, 30].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
        ) : (<>
          <div className="lblrow"><span className="lbl">Rounds ({total} questions)</span><span className="small">Up to {MAX_PER_ROUND} per round</span></div>
          <div className="themes">{THEMES.map((t) => {
            const sh = preview.short.find((x) => x.id === t.id);
            return (
              <div key={t.id} className={'th' + (plan[t.id] ? ' on' : '') + (sh ? ' short' : '')}>
                <span className="ti" aria-hidden="true">{t.icon}</span>
                <div className="thx"><b>{t.name}</b><small><span className="kind">{t.kind}</span> · {t.blurb} · {stats.by[t.id].fresh} unplayed{sh ? ` · only ${sh.got} available` : ''}</small>{plan[t.id] > 0 && <TimePick t={t} value={secs[t.id]} onChange={(n) => setSecs({ ...secs, [t.id]: n })} />}</div>
                <select className="in sm" aria-label={`Questions in ${t.name}`} value={plan[t.id] || 0} onChange={(e) => setPlan({ ...plan, [t.id]: Number(e.target.value) })}>{Array.from({ length: MAX_PER_ROUND + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}</select>
              </div>
            );
          })}</div>
        </>)}
        <div className="bankinfo" data-testid="bankinfo">
          <span>🧠 <b>{stats.fresh}</b> unplayed questions left of <b>{stats.total}</b> (🇮🇳 {stats.reg.india} · 🌍 {stats.reg.global}){bank.onlineCount ? ` · ${bank.onlineCount} fetched online` : ''}{bank.retiredCount ? ` · ${bank.retiredCount} deleted after resets` : ''}</span>
          {!demo && bankSync.refreshed && <span className="small refreshnote">🌙 New questions arrive every night: last night added <b>{bankSync.refreshed.added}</b> ({new Date(bankSync.refreshed.at).toLocaleDateString()}). Questions never repeat.</span>}
          <span className="bankbtns">
            <button type="button" className="link" onClick={() => setShowFetch(!showFetch)} aria-expanded={showFetch}>Fetch New Questions Online</button>
            {!demo && <ImportQuestions onDone={() => setVer((v) => v + 1)} />}
            {!confirmReset && <button type="button" className="link" onClick={() => setConfirmReset(true)} disabled={played.size === 0 || resetting}>Reset &amp; load fresh questions</button>}
          </span>
        </div>
        {confirmReset && (
          <div className="panel warnpanel" role="alertdialog" aria-label="Confirm reset">
            <p><b>Delete {played.size} played questions for good?</b> They will be removed from this device's question store and never served again. Then brand-new questions are fetched online.</p>
            <div className="row"><button type="button" className="b red" onClick={hardReset} disabled={resetting}>{resetting ? 'Resetting & fetching…' : 'Yes, delete and load fresh ones'}</button><button type="button" className="b" onClick={() => setConfirmReset(false)} disabled={resetting}>Cancel</button></div>
          </div>
        )}
        {resetMsg && <p className="okmsg" role="status">{resetMsg}</p>}
        {showFetch && <FetchPanel initialDiffs={diffs} onAdded={() => setVer((v) => v + 1)} />}
        <p className="small">No question is ever repeated, in this game or later ones{demo ? ' (the demo keeps its own history)' : ''}.</p>
        {preview.short.length > 0 && <p className="warn">This plan needs {total} questions but only {preview.qs.length} unplayed ones match. Fetch more, change the mix or difficulty, or reset.</p>}
        <label className="lbl" htmlFor="rv" style={{ marginTop: 12 }}>Answer shown for</label>
        <select id="rv" className="in" style={{ maxWidth: 220 }} value={revealSecs} onChange={(e) => setRevealSecs(Number(e.target.value))}>{[5, 8, 12, 15].map((n) => <option key={n} value={n}>{n} seconds, then the next question</option>)}</select>
      </section>
      <section>
        <div className="lblrow"><span className="lbl">Players ({roster.length})</span><span><button type="button" className="link" onClick={() => setRoster(DEFAULT_ROSTER.map((name) => ({ name, team: null })))}>Reset to my team</button> · <button type="button" className="link" onClick={() => setRoster([])}>Clear (anyone can join)</button></span></div>
        <p className="small">Only these names can join. For each person, choose a team or leave it as "Any". You can add more people during the game too.</p>
        <ul className="rlist">{roster.map((r, i) => (
          <li key={r.name}><span className="pn">{r.name}</span>
            <span className="seg" role="group" aria-label={`Team for ${r.name}`}>{[[null, 'Any'], ...ids.map((id) => [id, id])].map(([v, l]) => <button key={l} type="button" className={(r.team === v ? 'on ' : '') + (v ? 't' + v : '')} onClick={() => setTeamFor(i, v)} title={v ? teams[ids.indexOf(v)] : 'Any team'}>{l}</button>)}</span>
            <button type="button" className="ib" aria-label={`Remove ${r.name}`} onClick={() => setRoster(roster.filter((_, k) => k !== i))}>✕</button></li>
        ))}</ul>
        {!roster.length && <p className="small">Empty list: anyone with the link can join with any name.</p>}
        <form className="joinrow" onSubmit={(e) => { e.preventDefault(); add(); }}><input className="in" placeholder="Add a player" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Add a player" /><button className="b" disabled={!newName.trim()}>Add</button></form>
      </section>
      <section className="two">
        <div><label className="lbl" htmlFor="mx">Max players</label><input id="mx" className="in" type="number" min="2" max="60" value={maxPlayers} onChange={(e) => setMax(e.target.value)} /></div>
        <div><span className="lbl">Teams are picked by</span>
          <select className="in" value={teamMode} onChange={(e) => setTeamMode(e.target.value)} aria-label="How teams are picked"><option value="choose">Players (balanced)</option><option value="auto">Automatic balance</option><option value="host">Me, the organiser</option></select></div>
      </section>
      <button className="b big go full" disabled={!total || !preview.qs.length} onClick={open}>{demo ? 'Start the demo lobby' : 'Open the lobby'} ▶</button>
      {total > 0 && !preview.qs.length && <p className="err">No unplayed questions match. Fetch new questions online, change the mix or difficulty, or reset.</p>}
    </div>
  );
}

/* ---------- real hosting ---------- */
const makeHooks = (key) => ({
  getBank: () => getBank(), getPlayed: () => playHistory.get(key), key,
  markPlayed: (ids) => { playHistory.addMany(ids, key); if (key === PLAYED_KEY) bankSync.played(ids); },
  unmarkPlayed: (ids) => { playHistory.remove(ids, key); if (key === PLAYED_KEY) bankSync.unplayed(ids); },
});
function useFresh(key, s) {
  const [v, setV] = useState(0);
  const st = useMemo(() => freshStats(getBank(), playHistory.get(key), s && s.diffs), [key, v, s && s.phase, s && s.queue && s.queue.at]); // eslint-disable-line react-hooks/exhaustive-deps
  return [`${st.fresh} unplayed of ${st.total}`, () => setV((x) => x + 1)];
}
const siteBase = () => (/^https?:$/.test(location.protocol) ? location.origin + location.pathname : __PUBLIC_URL__.replace(/#.*$/, ''));
const HOSTABLE = [
  { id: 'trivia', icon: '🧠', name: 'Trivia Quiz', blurb: 'Team rounds, India/Global mix, difficulty' },
  { id: 'emoji', icon: '😜', name: 'Emoji Quiz', blurb: 'Movies, words, phrases and places from emojis' },
  { id: 'ludo', icon: '🎲', name: 'Ludo', blurb: '2 to 6 players online' },
  { id: 'snakes', icon: '🐍', name: 'Snakes & Ladders', blurb: '2 to 6 players online' },
  { id: 'dash', icon: '🏃', name: 'Office Dash', blurb: 'Live platformer race, up to 16 players, 3 levels' },
  { id: 'devil', icon: '😈', name: 'Devil’s Door', blurb: 'Troll platformer race: 21 levels of traps, up to 16 players' },
  { id: 'tank', icon: '💥', name: 'Tank Fire', blurb: 'Team tank arena: up to 4 teams of 2, 8 arenas, 5 to 10 minutes' },
  { id: 'turbo', icon: '🏎️', name: 'Turbo Drift', blurb: 'Team racing + combat: drift, nitro, jumps and weapons, 6 tracks' },
];
function DashSetup({ onCreate, onBack }) {
  const [levels, setLevels] = useState([0, 1, 2]); const [limit, setLimit] = useState(6);
  const toggle = (i) => setLevels((l) => (l.includes(i) ? (l.length > 1 ? l.filter((x) => x !== i) : l) : [...l, i].sort()));
  return (
    <div className="setup"><p><button className="link" onClick={onBack}>← Back to dashboard</button></p>
      <h2>🏃 Office Dash race</h2>
      <p className="small">Everyone races the same levels at the same time on their own phone, and sees the others as ghosts. Most levels finished, then fastest total time, wins.</p>
      <section><span className="lbl">Levels</span><div className="modes">{DASH_LEVELS.map((l) => <button key={l.id} type="button" className={'modecard' + (levels.includes(l.id) ? ' on' : '')} aria-pressed={levels.includes(l.id)} onClick={() => toggle(l.id)}><span className="mi">{l.icon}</span><b>Level {l.id + 1}: {l.name}</b><small>{['Easy warm-up', 'Gaps and deadline tape', 'Rooftops, hardest'][l.id]}</small></button>)}</div></section>
      <section><label className="lbl" htmlFor="dl">Time limit</label><select id="dl" className="in" style={{ maxWidth: 220 }} value={limit} onChange={(e) => setLimit(Number(e.target.value))}>{[3, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n} minutes</option>)}</select></section>
      <button className="b big go full" onClick={() => onCreate({ levels, limitMin: limit })}>Create the race room ▶</button>
    </div>
  );
}
const DEVIL_SETS = [
  { key: 5, ids: [0, 1, 2, 3, 4], icon: '🙂', title: 'Levels 1 to 5', sub: 'Quick warm-up' },
  { key: 10, ids: [...Array(10).keys()], icon: '😬', title: 'Levels 1 to 10', sub: 'Getting nasty' },
  { key: 15, ids: [...Array(15).keys()], icon: '😈', title: 'Levels 1 to 15', sub: 'The classic gauntlet' },
  { key: 'new', ids: [15, 16, 17, 18, 19, 20], icon: '🆕', title: 'Devil’s Return', sub: '6 new levels: magnets, lasers, switches, fake flags, bridges, your shadow' },
  { key: 21, ids: [...Array(21).keys()], icon: '🔥', title: 'All 21 levels', sub: 'Everything. Good luck.' },
];
function DevilSetup({ onCreate, onBack }) {
  const [set, setSet] = useState(15); const [limit, setLimit] = useState(10);
  const chosen = DEVIL_SETS.find((x) => x.key === set) || DEVIL_SETS[2];
  return (
    <div className="setup"><p><button className="link" onClick={onBack}>← Back to dashboard</button></p>
      <h2>😈 Devil’s Door race</h2>
      <p className="small">Every level looks easy and hides one nasty trick. Everyone races the same levels at once and sees the others as ghosts. Most levels cleared wins, then most points (fewer deaths and faster times score more).</p>
      <section><span className="lbl">Which levels?</span><div className="modes">{DEVIL_SETS.map((x) => <button key={x.key} type="button" className={'modecard' + (set === x.key ? ' on' : '')} aria-pressed={set === x.key} onClick={() => setSet(x.key)}><span className="mi">{x.icon}</span><b>{x.title}</b><small>{x.sub}</small></button>)}</div>
        <ol className="levellist">{chosen.ids.map((id) => <li key={id} value={id + 1}>{DEVIL_LEVELS[id].icon} {DEVIL_LEVELS[id].name}</li>)}</ol></section>
      <section><label className="lbl" htmlFor="vl">Time limit</label><select id="vl" className="in" style={{ maxWidth: 220 }} value={limit} onChange={(e) => setLimit(Number(e.target.value))}>{[5, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n} minutes</option>)}</select></section>
      <button className="b big go full" onClick={() => onCreate({ levels: chosen.ids, limitMin: limit })}>Create the race room ▶</button>
    </div>
  );
}
function CodePick({ value, onChange }) {   // auto code, or the organiser's own (FRIDAY-99, TANKWAR…)
  const custom = value !== '';
  const bad = custom && !validCode(value);
  return (
    <section className="codepick" aria-label="Room code">
      <span className="lbl">Room code for the next room</span>
      <div className="row">
        <button type="button" className={'b sm' + (!custom ? ' on' : '')} aria-pressed={!custom} onClick={() => onChange('')}>🎲 Automatic</button>
        <input className="in code" value={value} maxLength={12} onChange={(e) => onChange(cleanCode(e.target.value))} placeholder="OR TYPE YOUR OWN" aria-label="Custom room code" aria-invalid={bad} />
        <button type="button" className="b sm" onClick={() => onChange(funCode())} title="Suggest a fun code">✨ Suggest</button>
      </div>
      <p className={'small' + (bad ? ' err' : '')}>{bad ? 'Use 4 to 12 letters, numbers or dashes (not at the start or end).' : custom ? `Your next room will be ${value}. If an old room with this code is still open, the new one replaces it.` : 'A random 6-character code is made for each room.'}</p>
    </section>
  );
}
function TankSetup({ onCreate, onBack }) {
  const [arena, setArena] = useState(0), [teams, setTeams] = useState(2), [limit, setLimit] = useState(6), [ff, setFf] = useState(false), [storm, setStorm] = useState(true);
  return (
    <div className="setup"><p><button className="link" onClick={onBack}>← Back to dashboard</button></p>
      <h2>💥 Tank Fire battle</h2>
      <p className="small">Teams of 2 drive tanks around an arena. Most kills when the clock runs out wins.</p>
      <section><span className="lbl">Arena</span><div className="modes">{ARENAS.map((a) => <button key={a.id} type="button" className={'modecard' + (arena === a.id ? ' on' : '')} aria-pressed={arena === a.id} onClick={() => setArena(a.id)}><span className="mi">{a.icon}</span><b>{a.name}</b><small>{a.blurb}</small></button>)}</div></section>
      <section><span className="lbl">Teams</span><div className="row">{[2, 3, 4].map((n) => <button key={n} type="button" className={'b' + (teams === n ? ' on' : '')} aria-pressed={teams === n} onClick={() => setTeams(n)}>{n} teams · up to {n * 2} players</button>)}</div></section>
      <section><label className="lbl" htmlFor="tl">Match length</label><select id="tl" className="in" style={{ maxWidth: 220 }} value={limit} onChange={(e) => setLimit(Number(e.target.value))}>{[5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n} minutes</option>)}</select></section>
      <section className="row"><label className="chk"><input type="checkbox" checked={storm} onChange={(e) => setStorm(e.target.checked)} /> 🌀 Shrinking storm in the second half</label>
        <label className="chk"><input type="checkbox" checked={ff} onChange={(e) => setFf(e.target.checked)} /> 🔥 Friendly fire (you can hit your teammate)</label></section>
      <button className="b big go full" onClick={() => onCreate({ arena, teams, limitMin: limit, ff, storm })}>Create the battle room ▶</button>
    </div>
  );
}
function TurboSetup({ onCreate, onBack }) {
  const [track, setTrack] = useState(0), [teams, setTeams] = useState(2), [laps, setLaps] = useState(5), [limit, setLimit] = useState(6), [weapons, setWeapons] = useState(true);
  return (
    <div className="setup"><p><button className="link" onClick={onBack}>← Back to dashboard</button></p>
      <h2>🏎️ Turbo Drift race</h2>
      <p className="small">Teams of 2 race top-down cars: drift for mini-turbos, jump ramps, grab weapons. Finishing places score for the team.</p>
      <section><span className="lbl">Track</span><div className="modes">{TRACKS.map((t) => <button key={t.id} type="button" className={'modecard' + (track === t.id ? ' on' : '')} aria-pressed={track === t.id} onClick={() => setTrack(t.id)}><span className="mi">{t.icon}</span><b>{t.name}</b><small>{t.blurb}</small></button>)}</div></section>
      <section><span className="lbl">Teams</span><div className="row">{[2, 3, 4].map((n) => <button key={n} type="button" className={'b' + (teams === n ? ' on' : '')} aria-pressed={teams === n} onClick={() => setTeams(n)}>{n} teams · up to {n * 2} drivers</button>)}</div></section>
      <section><span className="lbl">Laps</span><div className="row">{[3, 5, 8, 12].map((n) => <button key={n} type="button" className={'b' + (laps === n ? ' on' : '')} aria-pressed={laps === n} onClick={() => setLaps(n)}>{n} laps · ~{Math.round(n * 0.35 + 0.5)} min</button>)}</div></section>
      <section><label className="lbl" htmlFor="rl">Time limit</label><select id="rl" className="in" style={{ maxWidth: 220 }} value={limit} onChange={(e) => setLimit(Number(e.target.value))}>{[5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n} minutes</option>)}</select></section>
      <section className="row"><label className="chk"><input type="checkbox" checked={weapons} onChange={(e) => setWeapons(e.target.checked)} /> 🎁 Weapon boxes (missiles, traps, shields, nitro)</label></section>
      <div className="carcards mini">{['speed', 'drift', 'ram'].map((k) => <span key={k} className="carcard"><CarArt cls={k} /></span>)}</div>
      <button className="b big go full" onClick={() => onCreate({ track, teams, laps, limitMin: limit, weapons })}>Create the race room ▶</button>
    </div>
  );
}
function Dashboard({ onPick, resumable, onResume, onDropResume, code, setCode, onLogout, onAdmin }) {
  const st = useSiteStatus();
  return (
    <div className="setup dash">
      <div className="dashtop"><div><p className="kick">Organiser dashboard</p>
      <h1 className="h2">What are we hosting today? 🎤</h1></div>
      {!__PREVIEW__ && <button type="button" className="b adminbtn" onClick={() => onAdmin('overview')}>⚙️ Admin</button>}</div>
      {!__PREVIEW__ && <InboxChip onOpen={() => onAdmin('inbox')} />}
      {!__PREVIEW__ && signedInWith() === 'backup' && <p className="warn" role="status">You signed in with the <b>backup password</b>. <button type="button" className="link" onClick={() => onAdmin('security')}>Set a new organiser password</button> in Admin › Security.</p>}
      {!__PREVIEW__ && st.maintenance && <p className="warn" role="status">🛠️ <b>Maintenance mode is on.</b> Players see the maintenance notice; you can still do everything. <button type="button" className="link" onClick={() => onAdmin('site')}>Site controls</button></p>}
      {!__PREVIEW__ && <CodePick value={code} onChange={setCode} />}
      {resumable && <div className="resume"><p>Your {(HOSTABLE.find((h) => h.id === resumable.kind) || HOSTABLE[0]).name} room <b>{resumable.code}</b> may still be running. It kept going without you.</p><button className="b go" onClick={onResume}>Rejoin it</button><button className="b" onClick={onDropResume}>Forget it</button></div>}
      <div className="hostcards">
        {HOSTABLE.map((h) => <button key={h.id} type="button" className={'hostcard g-' + h.id} disabled={__PREVIEW__} onClick={() => onPick(h.id)}><span className="mi" aria-hidden="true">{h.icon}</span><b>{h.name}</b><small>{h.blurb}</small>{st.off.includes(h.id) && <span className="pausedtag">⏸ Paused for players</span>}</button>)}
        <button type="button" className="hostcard demo" onClick={() => onPick('demo')}><span className="mi" aria-hidden="true">▶️</span><b>Practice demo</b><small>Try the quiz with 9 bot players. Nothing is sent anywhere.</small></button>
      </div>
      {__PREVIEW__ && <p className="note">This preview can't host live rooms. The demo works here.</p>}
      <p className="small">Only you can create rooms: the game server accepts new rooms only from your signed-in session. {!__PREVIEW__ && <>Inbox, lobby chat, announcements, site controls, security and the activity log are in <button type="button" className="link" onClick={() => onAdmin('overview')}>⚙️ Admin</button>. </>}<button type="button" className="link" onClick={onLogout}>Log out</button></p>
    </div>
  );
}
function RealHost({ onExit }) {
  // the preview can't host live rooms: it opens straight to the dashboard for the practice demo
  const [unlocked, setUnlocked] = useState(__PREVIEW__); const [checking, setChecking] = useState(!__PREVIEW__); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState(null);
  const [live, setLive] = useState(null); const [status, setStatus] = useState(null);
  const hooks = useMemo(() => makeHooks(PLAYED_KEY), []);
  const [sess, setSess] = useState(() => store.get('mct-session', null));
  const [nextCode, setNextCode] = useState('');
  const board = useBoard(unlocked ? 'organiser' : null, unlocked);
  const NAMES = { trivia: 'Trivia Quiz', emoji: 'Emoji Quiz', ludo: 'Ludo', snakes: 'Snakes & Ladders', dash: 'Office Dash', devil: 'Devil’s Door', tank: 'Tank Fire', turbo: 'Turbo Drift' };
  const postRoom = (game, code) => async () => { if (!board) return false; try { await board.post({ text: `${NAMES[game] || 'A game'} is open. Tap to join! 🎉`, code, game }); return true; } catch { return false; } };
  const resumable = sess && sess.code && Date.now() - (sess.at || 0) < 12 * 3600 * 1000 ? sess : null;
  const s = useRoomView(live && live.kind !== 'board' ? live.room : null);
  const [freshTxt, bump] = useFresh(PLAYED_KEY, s);
  // a still-valid login cookie (same browser, within its time) skips the password screen
  useEffect(() => { if (__PREVIEW__) return undefined; let on = true; orgResume().then(async (ok) => { if (ok && on && (await bankSync.load())) { setUnlocked(true); bump(); } if (on) setChecking(false); }); return () => { on = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const login = async (e) => {
    e.preventDefault(); setBusy(true);
    const r = await orgLogin(pw.trim()); setPw('');
    if (!r.ok) { setBusy(false); setErr(r.error); return; }
    if (!(await bankSync.load())) { setBusy(false); setErr("Logged in, but the question bank didn't load. Reload the page."); return; }
    setBusy(false); setUnlocked(true); bump();
  };
  const logout = async () => { await orgLogout(); setUnlocked(false); setLive(null); setPick(null); setAdmin(null); };
  useEffect(() => {   // a sign of life every minute while the organiser screen is open: the account log's time spent
    if (!unlocked || __PREVIEW__) return undefined;
    const iv = setInterval(() => { if (!document.hidden) orgResume().then((ok) => { if (!ok) setUnlocked(false); }); }, 60000);
    return () => clearInterval(iv);
  }, [unlocked]);
  const [forgot, setForgot] = useState(null);
  const [admin, setAdmin] = useState(null);   // an Admin section, or null for the hosting dashboard
  const showForgot = async () => { const r = await orgApi('/api/hint'); setForgot(r.ok ? r.data : { backup: false, hint: null }); };
  const openRoom = async (kind, resume) => {
    const code = resume ? resume.code : validCode(nextCode) ? nextCode : newRoomCode();
    if (!resume) setNextCode('');
    const net = openNet(code).start(setStatus);   // the server knows the organiser by the login cookie
    const board = kind === 'ludo' || kind === 'snakes' || kind === 'dash' || kind === 'devil' || kind === 'tank' || kind === 'turbo';
    const room = new LiveRoom({ net, room: code, pid: 'host-' + code, role: 'host', ...(board ? { reducer: anyReducer, playerTypes: kind === 'dash' ? DASH_TYPES : kind === 'devil' ? DEVIL_TYPES : kind === 'tank' ? TANK_TYPES : kind === 'turbo' ? TURBO_TYPES : GAME_TYPES, autoAct: autoSkip } : {}) }).start();
    if (/[?&]debug=1/.test(location.search)) window.__mct = { room };
    return { code, net, room, board };
  };
  const launch = async (cfg, resume) => {
    const r = await openRoom(cfg.mode || 'trivia', resume);
    const ctl = new HostController(r.room, { ...cfg, room: r.code }, hooks);
    if (window.__mct) window.__mct.ctl = ctl;
    const ss = { code: r.code, cfg, kind: cfg.mode || 'trivia', at: Date.now() }; store.set('mct-session', ss); setSess(ss);
    setLive({ ...r, ctl, kind: 'trivia' });
    if (!resume) await ctl.openLobby();
    else setTimeout(() => { if (!r.room.script) ctl.openLobby(); }, 5000);
  };
  const launchBoard = async (game, resume, extra) => {
    const r = await openRoom(game, resume);
    const ss = { code: r.code, kind: game, at: Date.now() }; store.set('mct-session', ss); setSess(ss);
    setLive({ ...r, kind: 'board', game });
    if (!resume) await r.room.publishScript(boardScript(game, r.code, extra));
  };
  const close = () => {
    if (board && board.visible().some((p) => p.code === live.code)) board.publish(board.visible().filter((p) => p.code !== live.code)).catch(() => {});   // the room is gone: take its post down
    const lr = live; lr.room.clearRoom().finally(() => setTimeout(() => { lr.room.stop(); lr.net.close(false); }, 700)); store.set('mct-session', null); setSess(null); setLive(null); setPick(null);
  };
  const linkOf = (code) => siteBase() + '?room=' + encodeURIComponent(code);
  if (!unlocked && checking) return <div className="pcard login" aria-busy="true"><p className="kick">{APP}</p><h1 className="h2">Checking your login…</h1></div>;
  if (!unlocked) return (
    <form className="pcard login" onSubmit={login}>
      <p className="kick">{APP}</p>
      <h1 className="h2">Organiser login 🔐</h1>
      <label className="lbl" htmlFor="opw">Organiser password</label>
      <input id="opw" className="in" type="password" value={pw} autoFocus autoComplete="current-password" onChange={(e) => { setPw(e.target.value); setErr(''); }} />
      <button className="b big go full" disabled={!pw || busy}>{busy ? 'Unlocking…' : 'Unlock'}</button>
      {err && <p className="err" role="alert">{err}</p>}
      {!forgot ? <button type="button" className="link forgotlink" onClick={showForgot}>Forgot password?</button>
        : <div className="forgot" role="status">{forgot.backup ? <><p><b>Use your backup password</b> in the same box. Once you’re in, set a new organiser password under ⚙️ Admin → Security.</p>{forgot.hint && <p className="small">Hint: <b>{forgot.hint}</b></p>}</>
          : <p>No backup password has been set. Whoever manages the site’s deploy settings (GitHub) can set a new organiser password there.</p>}</div>}
      <button type="button" className="link" onClick={onExit}>Back</button>
    </form>
  );
  if (live && live.kind === 'board' && live.game === 'dash') return <DashView room={live.room} pid={live.room.pid} host status={status} link={linkOf(live.code)} onClose={close} onPost={postRoom('dash', live.code)} />;
  if (live && live.kind === 'board' && live.game === 'devil') return <DevilView room={live.room} pid={live.room.pid} host status={status} link={linkOf(live.code)} onClose={close} onPost={postRoom('devil', live.code)} />;
  if (live && live.kind === 'board' && live.game === 'turbo') return <TurboView room={live.room} pid={live.room.pid} host status={status} link={linkOf(live.code)} onClose={close} onPost={postRoom('turbo', live.code)} />;
  if (live && live.kind === 'board' && live.game === 'tank') return <TankView room={live.room} pid={live.room.pid} host status={status} link={linkOf(live.code)} onClose={close} onPost={postRoom('tank', live.code)} />;
  if (live && live.kind === 'board') return <BoardView room={live.room} pid={live.room.pid} host status={status} link={linkOf(live.code)} onClose={close} onPost={postRoom(live.game, live.code)} />;
  if (live) {
    if (!s) return <div className="pcard center"><h2>Opening the room…</h2></div>;
    return <HostScreen ctl={live.ctl} room={live.room} s={s} link={linkOf(s.room)} status={status} onClose={close} fresh={freshTxt} onBank={bump} onPost={postRoom(s.mode === 'emoji' ? 'emoji' : 'trivia', s.room)} />;
  }
  if (pick === 'demo') return <Demo onExit={() => setPick(null)} />;
  if (pick === 'dash') return <DashSetup onBack={() => setPick(null)} onCreate={(extra) => { setPick(null); launchBoard('dash', null, extra); }} />;
  if (pick === 'turbo') return <TurboSetup onBack={() => setPick(null)} onCreate={(extra) => { setPick(null); launchBoard('turbo', null, extra); }} />;
  if (pick === 'tank') return <TankSetup onBack={() => setPick(null)} onCreate={(extra) => { setPick(null); launchBoard('tank', null, extra); }} />;
  if (pick === 'devil') return <DevilSetup onBack={() => setPick(null)} onCreate={(extra) => { setPick(null); launchBoard('devil', null, extra); }} />;
  if (pick === 'trivia' || pick === 'emoji') return (<><p><button className="link" onClick={() => setPick(null)}>← Back to dashboard</button></p><HostSetup onOpen={(cfg) => launch(cfg, null)} presetMode={pick} key={pick} /></>);
  if (admin) return <AdminArea section={admin} onSection={setAdmin} onClose={() => { setAdmin(null); window.scrollTo(0, 0); }} board={board} onLogout={logout} />;
  return <Dashboard resumable={resumable} code={nextCode} setCode={setNextCode} onAdmin={setAdmin}
    onPick={(k) => { if (k === 'ludo' || k === 'snakes') launchBoard(k, null); else setPick(k); }}
    onResume={() => (resumable.kind === 'ludo' || resumable.kind === 'snakes' || resumable.kind === 'dash' || resumable.kind === 'devil' || resumable.kind === 'tank' || resumable.kind === 'turbo' ? launchBoard(resumable.kind, resumable) : launch(resumable.cfg, resumable))}
    onDropResume={() => { store.set('mct-session', null); setSess(null); }} onLogout={logout} />;
}

// Organiser adds questions from a JSON file. The server checks each one, skips duplicates and stores the rest in
// Cloudflare storage (the bank is not in the website or the repository).
function ImportQuestions({ onDone }) {
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 450 * 1024) { setMsg('That file is too big (450 KB at most). Split it into smaller files.'); return; }
    setBusy(true); setMsg('');
    let list = null; try { const j = JSON.parse(await f.text()); list = Array.isArray(j) ? j : Array.isArray(j.questions) ? j.questions : null; } catch { /* not JSON */ }
    if (!list) { setBusy(false); setMsg("That file isn't a list of questions (JSON)."); return; }
    const r = await orgApi('/api/qbank/import', { method: 'POST', body: { questions: list } });
    if (r.ok) { await bankSync.load(); onDone(); }
    setBusy(false);
    setMsg(r.ok ? `${r.data.added} added · ${r.data.skipped.length} duplicates skipped${r.data.invalid ? ` · ${r.data.invalid} not valid` : ''} · ${r.data.total} in the bank.` : (r.data.error || 'Import failed.'));
  };
  // the bank lives only in Cloudflare storage, so the organiser can keep a copy (it is also the import format)
  const backup = async () => {
    const r = await orgApi('/api/qbank'); if (!r.ok) { setMsg(r.data.error || "Couldn't download the bank."); return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 4, questions: r.data.questions }, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `raxy-question-bank-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000); setMsg(`Saved ${r.data.questions.length} questions. Keep the file private: it has the answers.`);
  };
  return (<>
    <label className="link filelink">{busy ? 'Adding…' : 'Add questions from a file'}<input type="file" accept="application/json,.json" onChange={pick} disabled={busy} hidden /></label>
    <button type="button" className="link" onClick={backup} disabled={busy}>Download a backup</button>
    {msg && <span className="okmsg" role="status" data-testid="importmsg">{msg}</span>}
  </>);
}

/* ---------- demo with bots ---------- */
function startBots(bus, code, hostRoom, names) {
  const timers = [], rooms = [];
  names.forEach((name, k) => {
    const r = new LiveRoom({ net: new LocalNet(bus, code), room: code, pid: 'bot' + k, role: 'player' }).start(); rooms.push(r);
    const skill = 0.45 + Math.random() * 0.4; let lastQ = -1;
    timers.push(setTimeout(() => { const ts = hostRoom.script ? hostRoom.script.teams : [{ id: 'A' }]; r.join(name, ts[k % ts.length].id); }, 900 + k * 900 + Math.random() * 500));
    timers.push(setInterval(() => {
      const s = r.view(); if (!s || s.phase !== 'question' || !s.q || s.q.i === lastQ || !s.players[r.pid]) return;
      lastQ = s.q.i; const key = hostRoom.script && hostRoom.script.key[s.q.qid]; if (!key) return; const n = s.q.options.length;
      timers.push(setTimeout(() => { const right = Math.random() < skill; r.answer(s.q.qid, right ? key.index : (key.index + 1 + Math.floor(Math.random() * (n - 1))) % n, s.q.risk && Math.random() < 0.5); }, 1200 + Math.random() * s.q.secs * 600));
    }, 400));
  });
  return () => { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); rooms.forEach((r) => r.stop()); };
}
function Demo({ onExit }) {
  const [live, setLive] = useState(null); const [tab, setTab] = useState('host');
  const bus = useMemo(() => new LocalBus(), []);
  const code = 'DEMO26';
  const hooks = useMemo(() => makeHooks(PLAYED_KEY + '-demo'), []);
  const s = useRoomView(live && live.room);
  const [freshTxt, bump] = useFresh(hooks.key, s);
  const viewer = useMemo(() => new LiveRoom({ net: new LocalNet(bus, code), room: code, pid: 'viewer', role: 'player' }).start(), [bus]);
  useEffect(() => () => viewer.stop(), [viewer]);
  const open = async (cfg) => {
    const room = new LiveRoom({ net: new LocalNet(bus, code), room: code, pid: 'host-demo', role: 'host', keys: null }).start();
    const ctl = new HostController(room, { ...cfg, room: code }, hooks);
    if (/[?&]debug=1/.test(location.search)) window.__mct = { room, ctl, viewer };
    await ctl.openLobby();
    const names = cfg.roster.length ? cfg.roster.map((r) => r.name).filter((n) => n !== 'Kondapalakala Praveen').slice(0, 9) : ['Asha', 'Ravi', 'Meera', 'Arjun', 'Kabir', 'Zoya', 'Neel', 'Tara'];
    const stop = startBots(bus, code, room, names);
    setLive({ room, ctl, stop });
  };
  useEffect(() => () => { if (live) { live.stop(); live.room.stop(); } }, [live]);
  if (!live) return (<><div className="demonote"><span><b>Practice demo:</b> 9 simulated teammates (bots) will join and play. Nothing is sent anywhere.</span><button className="link" onClick={onExit}>← Back to dashboard</button></div><HostSetup demo onOpen={open} /></>);
  return (
    <div className="demo">
      <div className="demonote"><span><b>Practice demo:</b> bots are playing with you. Left: your organiser screen. Right: a player's phone (join as yourself to play along).</span><button className="link" onClick={onExit}>← Back to dashboard</button></div>
      <div className="dtabs" role="tablist"><button role="tab" aria-selected={tab === 'host'} onClick={() => setTab('host')}>Organiser screen</button><button role="tab" aria-selected={tab === 'player'} onClick={() => setTab('player')}>Player's phone</button></div>
      <div className={'dgrid show-' + tab}>
        <div className="dhost">{s && <HostScreen ctl={live.ctl} room={live.room} s={s} link="(demo)" demo fresh={freshTxt} onBank={bump} />}</div>
        <div className="dphone"><div className="phone"><PlayerScreen room={viewer} pid="viewer" demo suggest="Kondapalakala Praveen" /></div></div>
      </div>
    </div>
  );
}

/* ---------- landing + routing ---------- */
// the home page's game shelf: what each game feels like, so a guest knows what they're joining
const HOME_GAMES = [
  { id: 'trivia', e: '🧠', name: 'Trivia Quiz', mood: 'Brainy', line: 'Team rounds, India + global questions', n: 'Any group' },
  { id: 'emoji', e: '😜', name: 'Emoji Quiz', mood: 'Silly', line: 'Guess films, phrases and places from emojis', n: 'Any group' },
  { id: 'ludo', e: '🎲', name: 'Ludo', mood: 'Classic', line: 'The board you grew up with, online', n: '2 to 6' },
  { id: 'snakes', e: '🐍', name: 'Snakes & Ladders', mood: 'Lucky', line: 'Pure luck, big swings, loud rooms', n: '2 to 6' },
  { id: 'dash', e: '🏃', name: 'Office Dash', mood: 'Fast', line: 'Platform race through the office', n: 'Up to 16' },
  { id: 'devil', e: '😈', name: 'Devil’s Door', mood: 'Chaotic', line: 'Troll levels: nothing is what it seems', n: 'Up to 16' },
  { id: 'tank', e: '💥', name: 'Tank Fire', mood: 'Team battle', line: 'Teams of two, eight arenas', n: 'Up to 8' },
  { id: 'turbo', e: '🏎️', name: 'Turbo Drift', mood: 'Adrenaline', line: 'Drift, nitro, jumps and weapons', n: 'Up to 8' },
];
function GameShelf({ board, go }) {
  const off = useSiteStatus().off;
  const live = {};
  for (const p of board ? board.visible() : []) if (p.code && p.game && !live[p.game]) live[p.game] = p.code;
  return (
    <section className="shelf" aria-labelledby="shelfh">
      <div className="shelfhead"><h2 id="shelfh">Pick your vibe</h2><p className="small">Every game runs in the browser. Your organiser opens the room; you join with the code.</p></div>
      <ul className="gtiles">{HOME_GAMES.map((g) => (
        <li key={g.id} className={'gtile g-' + g.id + (off.includes(g.id) ? ' paused' : '')}>
          <div className="tileart" aria-hidden="true"><span>{g.e}</span></div>
          <div className="tilebody">
            <span className="mood">{g.mood}</span>{off.includes(g.id) && <span className="pausedtag">⏸ Paused by the organiser</span>}
            <h3>{g.name}</h3>
            <p>{g.line}</p>
            <div className="tilefoot"><small>👥 {g.n}</small><a className="howlink" href={'#how-to-play:' + g.id} aria-label={'How to play ' + g.name}>How to play</a>
              {live[g.id] && !off.includes(g.id) && <button type="button" className="b sm go livejoin" onClick={() => { sfx('ui', 'pop'); go('join', live[g.id]); }} aria-label={`Join live ${g.name} room ${live[g.id]}`}><i className="dot" aria-hidden="true" />Live · Join</button>}
            </div>
          </div>
        </li>))}</ul>
    </section>
  );
}
function Landing({ go }) {
  const [code, setCode] = useState('');
  const board = useBoard(null);
  const ok = CODE_RE.test(code);
  return (
    <div className="landing hub">
      <section className="hubtop">
        <div className="hero">
          <p className="kick">Free party games · no sign-up · no downloads</p>
          <h1>Grab your phone. <span>Join the room.</span></h1>
          <p className="lede">Your organiser shares a room code. Type it in and you’re playing in seconds, in the browser or the app.</p>
          <ul className="trust" aria-label="Why it's easy"><li>⚡ Plays in seconds</li><li>🔓 No account</li><li>📺 Big screen + phones</li></ul>
        </div>
        <form className="card joinbig" onSubmit={(e) => { e.preventDefault(); if (ok) go('join', code); }}>
          <h2 className="h3">🙋 Join a game</h2>
          <label className="lbl" htmlFor="rc">Room code</label>
          <input id="rc" className="in code" placeholder="CODE" maxLength={12} value={code} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go" onChange={(e) => setCode(cleanCode(e.target.value))} disabled={__PREVIEW__} />
          <button className="b big go full" disabled={!ok || __PREVIEW__}>Join ▶</button>
          <button type="button" className="b full watchbtn" disabled={!ok || __PREVIEW__} onClick={() => go('watch', code)}>👁️ Watch live instead</button>
          <p className="small joinhint">No code yet? Ask your organiser, or look under <b>Live now</b>.</p>
        </form>
      </section>
      <BoardFeed board={board} onJoin={(c) => go('join', c)} onWatch={(c) => go('watch', c)} />
      <DailyCard go={go} />
      <LobbyChat />
      <GameShelf board={board} go={go} />
      <InstallApp />
      <InfoHub />
      {__PREVIEW__ && <p className="note">This is a preview. Joining live rooms works on the live site.</p>}
      <p className="orglink"><button className="link" onClick={() => go('host')}>Organiser login</button></p>
    </div>
  );
}
// Any room, joined with just its code: the room's own script says whether it's the quiz or a board game.
function JoinAny({ room: code, onExit, watch }) {
  const [status, setStatus] = useState(null);
  const pid = useMemo(() => myPid(), []);
  const live = useMemo(() => {
    const net = openNet(code, { who: { pid, pk: myKey() } }).start(setStatus);   // this device's private key proves the id
    const room = new LiveRoom({ net, room: code, pid, role: 'player', reducer: anyReducer, playerTypes: ALL_PLAYER_TYPES, autoAct: autoSkip }).start();
    if (/[?&]debug=1/.test(location.search)) window.__mctp = room;
    return { net, room };
  }, [code, pid]);
  useEffect(() => () => { live.room.stop(); live.net.close(false); }, [live]);
  const [paused, setPaused] = useState(null);
  useEffect(() => { live.net.onPaused = setPaused; if (live.net.paused) setPaused(live.net.paused); }, [live]);
  const [, setV] = useState(0);
  useEffect(() => live.room.onChange(() => setV((x) => x + 1)), [live]);
  const sc = live.room.script;
  if (paused) return <div className="pcard center pausedroom" role="status">{paused.why === 'maintenance' ? <><h2>🛠️ The site is under maintenance</h2><p>{paused.msg || 'We’ll be back soon. Please try again a little later.'}</p></> : <><h2>⏸ {GAME_NAMES[paused.game] || 'This game'} is paused</h2><p>The organiser has paused this game for now. Please try again later, or pick another game.</p></>}<button className="b" onClick={onExit}>Back to the games</button></div>;
  if (!sc && live.room.rejected) return <div className="pcard center"><h2>This room isn't an official Raxy-Gaming.PK room 🚫</h2><p className="small">Only the organiser can create rooms. Check the code with your organiser.</p><button className="link" onClick={onExit}>Back</button></div>;
  if (sc && sc.type === 'dash') return <DashView room={live.room} pid={pid} status={status} onExit={onExit} watchStart={watch} />;
  if (sc && sc.type === 'turbo') return <TurboView room={live.room} pid={pid} status={status} onExit={onExit} watchStart={watch} />;
  if (sc && sc.type === 'tank') return <TankView room={live.room} pid={pid} status={status} onExit={onExit} watchStart={watch} />;
  if (sc && sc.type === 'devil') return <DevilView room={live.room} pid={pid} status={status} onExit={onExit} watchStart={watch} />;
  if (sc && (sc.type === 'ludo' || sc.type === 'snakes')) return <BoardView room={live.room} pid={pid} status={status} onExit={onExit} watchStart={watch} />;
  return <><PlayerScreen room={live.room} pid={pid} status={status} watchStart={watch} /><p className="center"><button className="link" onClick={onExit}>Leave</button></p></>;
}
// maintenance mode: players see this instead of the home page, rooms and the Daily Challenge; help pages stay open
function Maintenance({ msg, go }) {
  return (
    <div className="maintpage" role="status">
      <div className="card"><div className="mticon" aria-hidden="true">🛠️</div>
        <h1 className="h2">We’re doing some maintenance</h1>
        <p className="mtmsg">{msg || 'Raxy-Gaming.PK will be back soon. Games can’t be joined for now.'}</p>
        <div className="mtlinks"><a className="b" href="#how-to-play">How to play</a><a className="b" href="#faq">FAQ</a><a className="b go" href="#help">Help & feedback</a></div>
        <p className="small"><button type="button" className="link" onClick={() => go('host')}>Organiser login</button></p></div>
    </div>
  );
}
const VIEW_TITLE = { home: APP, join: APP + ' · Play', host: APP + ' · Organiser', daily: APP + ' · Daily Challenge' };
function App() {
  const parse = () => {
    // invite links: ?room=CODE (turned into #join-CODE so the address bar stays tidy)
    try {
      const q = new URLSearchParams(location.search), rq = cleanCode(q.get('room'));
      if (q.has('room')) { q.delete('room'); const rest = q.toString(); window.history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + (CODE_RE.test(rq) ? '#join-' + rq : location.hash)); }
    } catch { /* old browser */ }
    if (location.hash === '#daily') return { v: 'daily' };
    const im = location.hash.match(INFO_RE); if (im) return { v: 'info', page: im[1], section: im[2] || '' };
    const m = location.hash.match(/^#(join|ludo|snakes|watch)-([A-Za-z0-9-]{4,12})$/); if (m && CODE_RE.test(m[2].toUpperCase())) return { v: 'join', room: m[2].toUpperCase(), watch: m[1] === 'watch' };
    return { v: 'home' };
  };
  const [route, setRoute] = useState(parse);
  useEffect(() => { const on = () => setRoute(parse()); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  useEffect(() => { document.title = route.v === 'info' ? APP + ' · ' + (INFO_PAGES.find((p) => p.id === route.page) || INFO_PAGES[0]).title : VIEW_TITLE[route.v] || APP; }, [route.v, route.page]);
  useMusic('party', true, 0);   // the home page and lobbies; rooms and games play their own songs over it
  const st = useSiteStatus(), [, setOrg] = useState(0);
  const [orgCheck, setOrgCheck] = useState(() => organiserDevice() && !__PREVIEW__);   // the organiser's device: check the login before deciding
  useEffect(() => { if ((st.maintenance || orgCheck) && !__PREVIEW__) orgResume().then(() => { setOrg((x) => x + 1); setOrgCheck(false); }); }, [st.maintenance, route.v]); // eslint-disable-line react-hooks/exhaustive-deps
  const closed = st.maintenance && !isOrganiser() && !orgCheck && !__PREVIEW__ && ['home', 'join', 'daily'].includes(route.v);
  useEffect(() => { if (route.v !== 'home' || route.room) sfx('ui', 'whoosh'); }, [route.v, route.room]);
  const go = (v, arg) => { if (v === 'join' || v === 'watch') { location.hash = v + '-' + arg; return; } if (v === 'daily') { location.hash = 'daily'; return; } setRoute({ v }); };
  const home = () => { if (location.hash) window.history.replaceState(null, '', location.pathname + location.search); sfx('ui', 'whoosh'); setRoute({ v: 'home' }); };
  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); const m = document.getElementById('main'); if (m) { m.setAttribute('tabindex', '-1'); m.focus(); } }}>Skip to content</a>
      <header className={route.v === 'home' ? 'top' : 'top inroom'}>
        <button className="brand" onClick={home} aria-label={`${APP} home`}><Logo /><span>Raxy<b>-Gaming</b><i>.PK</i></span></button>
        <span className="where"><span className="topctl"><SoundToggle music /><ThemePicker /></span>{route.v === 'host' ? 'Organiser' : route.v === 'join' ? (route.watch ? '👁️ Watching ' : 'Room ') + route.room : ''}</span>
      </header>
      <main id="main" className={route.v === 'host' || route.v === 'join' || route.v === 'info' ? 'wide' : ''}>
        {closed && <Maintenance msg={st.msg} go={go} />}
        {!closed && route.v === 'home' && st.maintenance && isOrganiser() && <p className="warn orgmaint" role="status">🛠️ <b>Maintenance mode is on.</b> Players see the maintenance notice instead of this page.</p>}
        {!closed && route.v === 'home' && <Landing go={go} />}
        {!closed && route.v === 'join' && !__PREVIEW__ && <div className="joinwrap"><JoinAny room={route.room} watch={!!route.watch} onExit={home} key={route.room + (route.watch ? '-w' : '')} /></div>}
        {route.v === 'host' && <RealHost onExit={home} />}
        {!closed && route.v === 'daily' && !__PREVIEW__ && <DailyView onExit={home} />}
        {route.v === 'info' && <InfoPage page={route.page} section={route.section} onExit={home} />}
      </main>
      <SiteFooter onHome={home} />
      <canvas ref={(c) => { fx.canvas = c; }} className="confetti" aria-hidden="true" />
    </>
  );
}
applyTheme(savedTheme());
brandChime();
createRoot(document.getElementById('root')).render(<App />);
registerApp();
if (/[?&]debug=1/.test(location.search)) import('./dash.js').then((m) => { window.__DashGame = m.DashGame; });
