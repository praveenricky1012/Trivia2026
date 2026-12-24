// The live lobby chat: guests talk on the home page with no login; the organiser moderates from the dashboard.
// The server checks every line (see server/lobby.js); this screen shows text only, never HTML.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { serverInfo } from './net.js';
import { myPid, myKey, store } from './ui.jsx';
import { sfx } from './sfx.js';

/* global __PREVIEW__ */
const MAX = 280;
// one socket to /ws/lobby with keep-alives and reconnects; the state is plain data for the screen
class LobbyConn {
  constructor() { this.st = { ready: false, msgs: [], open: true, slow: 0, host: false, muted: 0, err: '', mutes: [] }; this.subs = new Set(); this.closed = false; this.tries = 0; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  set(p) { this.st = { ...this.st, ...p }; for (const f of this.subs) f(this.st); }
  start() {
    const srv = serverInfo(); if (!srv || this.closed) return this;
    let ws; try { ws = new WebSocket(`${srv.ws}/ws/lobby`); } catch { this.later(); return this; }
    this.ws = ws;
    ws.onopen = () => { this.tries = 0; ws.send(JSON.stringify({ op: 'hello', pid: myPid(), pk: myKey() })); this.ping = setInterval(() => { try { ws.send('ping'); } catch { /* closed */ } }, 25000); };
    ws.onmessage = (e) => { if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; } this.handle(m); };
    ws.onclose = () => { clearInterval(this.ping); this.set({ ready: false }); this.later(); };
    return this;
  }
  later() { if (this.closed) return; const d = Math.min(30000, 1000 * 2 ** this.tries++); this.timer = setTimeout(() => this.start(), d); }
  stop() { this.closed = true; clearTimeout(this.timer); clearInterval(this.ping); try { this.ws && this.ws.close(); } catch { /* closed */ } }
  send(o) { try { this.ws.send(JSON.stringify(o)); return true; } catch { return false; } }
  handle(m) {
    const st = this.st;
    if (m.op === 'welcome') this.set({ host: !!m.host, open: m.open, slow: m.slow, msgs: m.msgs || [] });
    else if (m.op === 'hello') this.set({ ready: !!m.ok, muted: m.muted || 0 });
    else if (m.op === 'msg') { this.set({ msgs: [...st.msgs, m.m].slice(-100), err: '' }); }
    else if (m.op === 'list') this.set({ msgs: m.msgs || [] });
    else if (m.op === 'del') this.set({ msgs: st.msgs.filter((x) => x.id !== m.id) });
    else if (m.op === 'cleared') this.set({ msgs: [] });
    else if (m.op === 'state') this.set({ open: m.open, slow: m.slow });
    else if (m.op === 'muted') this.set({ muted: m.until || 0 });
    else if (m.op === 'mutes') this.set({ mutes: m.list || [] });
    else if (m.op === 'err') this.set({ err: m.error || 'Something went wrong.', ...(m.muted ? { muted: m.muted } : {}) });
  }
}
const hhmm = (at) => { const d = new Date(at); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export function LobbyChat({ host = false }) {
  const [show, setShow] = useState(() => host || store.get('raxy-chat-open', false));
  const conn = useMemo(() => (show && !__PREVIEW__ ? new LobbyConn().start() : null), [show]);
  const [st, setSt] = useState(conn ? conn.st : null);
  useEffect(() => { if (!conn) return undefined; setSt(conn.st); const off = conn.on(setSt); return () => { off(); conn.stop(); }; }, [conn]);
  const [name, setName] = useState(() => store.get('raxy-chat-name', ''));
  const [text, setText] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const list = useRef(null);
  const count = st ? st.msgs.length : 0, mutedUntil = st ? st.muted : 0;
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [count]);
  const [, tick] = useState(0);
  useEffect(() => { if (!mutedUntil) return undefined; const t = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(t); }, [mutedUntil]);

  if (!show) {
    return (
      <section className="card chatcard closed" aria-label="Lobby chat">
        <div><h3>💬 Lobby chat</h3><p className="small">Talk to other players while you wait for a game. No account needed.</p></div>
        <button type="button" className="b" onClick={() => { store.set('raxy-chat-open', true); setShow(true); }} disabled={__PREVIEW__}>Open chat</button>
      </section>
    );
  }
  const s = st || { ready: false, msgs: [], open: true, slow: 0, muted: 0, err: '', mutes: [] };
  const mutedFor = s.muted > Date.now() ? Math.ceil((s.muted - Date.now()) / 60000) : 0;
  const send = (e) => {
    e.preventDefault();
    const t = text.trim(); if (!t || !conn) return;
    if (!host) store.set('raxy-chat-name', name.trim());
    if (conn.send({ op: 'say', name: name.trim(), text: t })) { setText(''); sfx('ui', 'click'); }
  };
  const canType = s.ready && (host || (s.open && !mutedFor));
  return (
    <section className={'card chatcard' + (host ? ' hostchat' : '')} aria-label="Lobby chat">
      <div className="chathead">
        <h3>💬 Lobby chat {s.ready ? <span className="conn">● Live</span> : <span className="conn bad">Connecting…</span>}</h3>
        {!host && <button type="button" className="link" onClick={() => { store.set('raxy-chat-open', false); setShow(false); }}>Hide</button>}
      </div>
      {host && (
        <div className="modbar" role="group" aria-label="Chat controls">
          <label className="small">Slow mode{' '}
            <select className="in sm" value={s.slow} onChange={(e) => conn && conn.send({ op: 'slow', sec: Number(e.target.value) })} aria-label="Slow mode">
              {[0, 3, 10, 30, 60].map((n) => <option key={n} value={n}>{n ? `${n} s` : 'Off'}</option>)}
            </select></label>
          <button type="button" className="b sm" onClick={() => conn && conn.send({ op: 'open', on: !s.open })}>{s.open ? '⏸️ Pause chat' : '▶️ Open chat'}</button>
          {confirmClear ? <><button type="button" className="b sm red" onClick={() => { conn && conn.send({ op: 'clear' }); setConfirmClear(false); }}>Clear for everyone</button><button type="button" className="b sm" onClick={() => setConfirmClear(false)}>Keep</button></>
            : <button type="button" className="b sm" onClick={() => setConfirmClear(true)}>🧹 Clear</button>}
        </div>
      )}
      {!s.open && <p className="chatnote">⏸️ The organiser has paused the chat.</p>}
      {mutedFor > 0 && <p className="chatnote bad">🔇 You're muted for {mutedFor} more min.</p>}
      <ol className="chatlist" ref={list} aria-live="polite" aria-relevant="additions">
        {!s.msgs.length && <li className="empty">No messages yet. Say hi! 👋</li>}
        {s.msgs.map((m) => (
          <li key={m.id} className={m.host ? 'org' : ''}>
            <span className="cmeta">{m.host ? <i className="orgtag">Organiser</i> : <b>{m.name}</b>}<time>{hhmm(m.at)}</time></span>
            <span className="ctext">{m.text}</span>
            {host && !m.host && <span className="cmod">
              <button type="button" className="b sm" onClick={() => conn && conn.send({ op: 'del', id: m.id })} aria-label={`Delete message from ${m.name}`}>Delete</button>
              <button type="button" className="b sm" onClick={() => conn && conn.send({ op: 'mute', id: m.id, min: 10 })} aria-label={`Mute ${m.name} for 10 minutes`}>Mute 10 min</button>
              <button type="button" className="b sm red" onClick={() => conn && conn.send({ op: 'mute', id: m.id, min: 24 * 60, purge: true })} aria-label={`Mute ${m.name} for a day and remove their messages`}>Remove</button>
            </span>}
          </li>))}
      </ol>
      {host && s.mutes.length > 0 && (
        <div className="mutelist"><p className="small">Muted:</p>
          {s.mutes.map((x) => <span key={x.pid} className="mutechip">{x.name} · {Math.max(1, Math.ceil((x.until - Date.now()) / 60000))} min <button type="button" className="link" onClick={() => conn && conn.send({ op: 'unmute', pid: x.pid })}>Unmute</button></span>)}
        </div>)}
      <form className="chatform" onSubmit={send}>
        {!host && <input className="in chatname" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name in the chat" autoComplete="nickname" />}
        <input className="in chattext" value={text} maxLength={MAX} onChange={(e) => setText(e.target.value)} placeholder={canType ? (host ? 'Message everyone as Organiser' : 'Say something nice…') : 'Chat is unavailable'} aria-label="Message" disabled={!canType} />
        <button className="b go" disabled={!canType || !text.trim() || (!host && name.trim().length < 2)}>Send</button>
      </form>
      <p className="small chatfoot">{s.err ? <span className="chaterr" role="alert">{s.err}</span> : <>{s.slow ? `Slow mode: one message every ${s.slow} s. ` : ''}{host ? 'Delete or mute anyone; muting also covers their network.' : 'Be kind. No links. The organiser can remove messages.'}</>}{text.length > MAX - 40 && ` ${MAX - text.length} left`}</p>
    </section>
  );
}
