// The floating talk bar: voice (mic, push-to-talk, deafen, who's speaking, line quality), text chat and reactions.
// It sits on top of any game screen and never blocks the game: if the microphone is refused, the game carries on.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChatBus, VoiceMesh, voiceSupported, MAX_VOICE } from './comms.js';
import { AvatarFace } from './avatar.jsx';
import { sfx } from './sfx.js';

const REACTIONS = ['😂', '🔥', '👏', '😱', '🎉', '😈', '💀', '❤️'];
const timeOf = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function useComms(net, pid) {
  const comms = useMemo(() => (net && pid ? { chat: new ChatBus(net, pid), voice: new VoiceMesh(net, pid) } : null), [net, pid]);
  useEffect(() => () => { if (comms) { comms.chat.stop(); comms.voice.stop(); } }, [comms]);
  return comms;
}
function useTick(subscribe) { const [, set] = useState(0); useEffect(() => subscribe(() => set((n) => n + 1)), [subscribe]); }

// me: { name, avatar, host }; people: [{ pid, name, avatar }] known in the game; kicked: pids removed by the organiser
export function CommsDock({ comms, me, people = [], kicked = [], canTalk = true, forced = null }) {
  const { chat, voice } = comms;
  useTick(useMemo(() => (fn) => voice.on(fn), [voice]));
  const [open, setOpen] = useState(false), [unread, setUnread] = useState(0), [, setV] = useState(0), [text, setText] = useState(''), [showReact, setShowReact] = useState(false), [joining, setJoining] = useState(false);
  const listRef = useRef(null), openRef = useRef(open); openRef.current = open;
  useEffect(() => chat.on((kind) => {
    setV((n) => n + 1);
    if (kind === 'chat') { const last = chat.msgs[chat.msgs.length - 1]; if (last && last.pid !== chat.pid) { if (!openRef.current) setUnread((u) => u + 1); sfx('ui', 'pop'); } }
  }), [chat]);
  useEffect(() => { if (open) { setUnread(0); const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; } }, [open, chat.msgs.length]);
  // the organiser removed someone: cut their voice line and hide their messages; if it's me, leave voice
  const meKicked = kicked.includes(chat.pid);
  // muted by the organiser: my mic stays off, and nobody hears a muted person even if their device ignores it
  const fKey = forced ? forced.set.join(',') + '|' + forced.all + '|' + (forced.exempt || []).join(',') : '';
  useEffect(() => { if (forced) voice.setForced(forced.set, forced.all, forced.exempt); }, [fKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { for (const id of kicked) { chat.block(id); voice.block(id); } if (meKicked) voice.leave(); }, [kicked.join(','), meKicked]); // eslint-disable-line react-hooks/exhaustive-deps
  if (meKicked || !canTalk) return null;
  const byPid = Object.fromEntries(people.map((p) => [p.pid, p]));
  const vp = voice.people(), ping = voice.ping(), full = !voice.joined && vp.length >= MAX_VOICE;
  const join = async () => { setJoining(true); await voice.join({ name: me.name }); setJoining(false); };
  const send = (e) => { e.preventDefault(); const t = text.trim(); if (!t) return; if (chat.send(t, me)) setText(''); };
  const quality = ping == null ? '' : ping < 120 ? 'good' : ping < 250 ? 'ok' : 'poor';
  return (
    <>
      <Floaters chat={chat} />
      <div className="dock" role="region" aria-label="Talk and chat">
        {voiceSupported() && (!voice.joined ? (
          <button type="button" className="dk join" onClick={join} disabled={joining || full} title={full ? `Voice is full (${MAX_VOICE} people)` : 'Join the voice chat'}>
            🎙️ <span>{joining ? 'Joining…' : full ? 'Voice full' : vp.length ? `Join voice (${vp.length})` : 'Join voice'}</span>
          </button>
        ) : (<>
          {voice.hostMuted() && <span className="dk off hm" role="status" title="The organiser muted you">🔇 <span>Muted by organiser</span></span>}
          {!voice.listenOnly && !voice.hostMuted() && (voice.ptt ? (
            <button type="button" className={'dk ptt' + (voice.pttDown ? ' live' : '')} onPointerDown={() => voice.setPtt(true)} onPointerUp={() => voice.setPtt(false)} onPointerLeave={() => voice.setPtt(false)} aria-pressed={voice.pttDown} title="Hold to talk (or hold V)">
              🎤 <span>{voice.pttDown ? 'Talking…' : 'Hold to talk'}</span>
            </button>
          ) : (
            <button type="button" className={'dk mic' + (voice.muted ? ' off' : '') + (voice.level > 0.04 ? ' speaking' : '')} onClick={() => voice.setMuted(!voice.muted)} aria-pressed={!voice.muted} aria-label={voice.muted ? 'Unmute microphone' : 'Mute microphone'} title={voice.muted ? 'Unmute' : 'Mute'}>{voice.muted ? '🔇' : '🎙️'}</button>
          ))}
          {!voice.listenOnly && !voice.hostMuted() && <button type="button" className={'dk small' + (voice.ptt ? ' on' : '')} onClick={() => voice.setPttMode(!voice.ptt)} aria-pressed={voice.ptt} title="Push-to-talk mode">PTT</button>}
          <button type="button" className={'dk' + (voice.deaf ? ' off' : '')} onClick={() => voice.setDeaf(!voice.deaf)} aria-pressed={voice.deaf} aria-label={voice.deaf ? 'Undeafen' : 'Deafen'} title={voice.deaf ? 'Hear everyone again' : 'Deafen (hear nobody)'}>{voice.deaf ? '🙉' : '🎧'}</button>
          <span className="vpeople" aria-label="People in voice">
            {vp.map((p) => <span key={p.pid} className={'vp' + (p.speaking ? ' speaking' : '') + (p.muted || p.hostMuted ? ' muted' : '')} title={`${p.name}${p.hostMuted ? ' (muted by organiser)' : p.muted ? ' (muted)' : ''}${p.rtt != null ? ` · ${p.rtt} ms` : ''}`}>
              <AvatarFace avatar={(byPid[p.pid] || {}).avatar} name={p.name} size={30} />{(p.muted || p.hostMuted) && <i aria-hidden="true">🔇</i>}</span>)}
            {!vp.length && <small className="alone">Waiting for others…</small>}
          </span>
          <span className={'ping ' + quality} title="Average voice delay">{ping == null ? '…' : `${ping} ms`}</span>
          <button type="button" className="dk small" onClick={() => voice.leave()} title="Leave voice">Leave</button>
        </>))}
        <button type="button" className="dk" onClick={() => setShowReact(!showReact)} aria-expanded={showReact} aria-label="Send a reaction">😀</button>
        <button type="button" className={'dk chatbtn' + (open ? ' on' : '')} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Chat${unread ? `, ${unread} new` : ''}`}>💬{unread > 0 && <b className="badge">{unread > 9 ? '9+' : unread}</b>}</button>
        {showReact && <div className="reactbar" role="group" aria-label="Reactions">{REACTIONS.map((e) => <button key={e} type="button" onClick={() => { chat.react(e, me); setShowReact(false); }} aria-label={'Send ' + e}>{e}</button>)}</div>}
        {voice.error && voice.joined && <p className="dockmsg">{voice.error}</p>}
      </div>
      {open && (
        <aside className="chatpanel" aria-label="Room chat">
          <header><b>Room chat</b><button type="button" className="ib" onClick={() => setOpen(false)} aria-label="Close chat">✕</button></header>
          <div className="msgs" ref={listRef} aria-live="polite">
            {!chat.msgs.length && <p className="small center">Say hi 👋 Everyone in this room sees messages here.</p>}
            {chat.msgs.map((m) => (
              <div key={m.id} className={'msg' + (m.pid === chat.pid ? ' mine' : '')}>
                <AvatarFace avatar={m.avatar || (byPid[m.pid] || {}).avatar} name={m.name} size={30} />
                <div><span className="who">{m.name}{m.host ? ' · Organiser' : ''} <time>{timeOf(m.at)}</time></span><p>{m.text}</p></div>
              </div>
            ))}
          </div>
          <form onSubmit={send}><input className="in" value={text} maxLength={240} onChange={(e) => setText(e.target.value)} placeholder="Type a message…" aria-label="Message" /><button className="b go" disabled={!text.trim()}>Send</button></form>
        </aside>
      )}
    </>
  );
}
// reactions float up across the screen for everyone in the room
function Floaters({ chat }) {
  const [, set] = useState(0);
  const last = useRef(0);
  useEffect(() => chat.on((k) => {
    if (k !== 'react') return; set((n) => n + 1);
    const r = chat.reacts[chat.reacts.length - 1], now = Date.now();   // each reaction has its own sound (at most one every 200 ms)
    if (r && now - last.current > 200) { last.current = now; sfx('react', r.e); }
  }), [chat]);
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const live = chat.reacts.filter((r) => Date.now() - r.at < 3200);
  return <div className="floaters" aria-hidden="true">{live.map((r) => <span key={r.id} className="floater" style={{ left: `${8 + r.x * 84}%` }}>{r.e}<small>{r.name}</small></span>)}</div>;
}
