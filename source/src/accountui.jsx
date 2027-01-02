// Raxy-Gaming.PK organiser admin sections: Security (change the password, the backup password and its hint), Activity
// log (sign-ins with time spent per session and per day, the account log) and Site controls (maintenance mode, games
// paused for players). Passwords are never shown: the server keeps only one-way hashes.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, renewed, signedInWith } from './auth.js';
import { useSiteStatus, applyStatus } from './sitestatus.js';
import { hintWarning, GAME_IDS, GAME_NAMES, PASSWORD_MIN, BACKUP_MIN } from '../server/account.js';
import { sfx } from './sfx.js';

const when = (t) => (t ? new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const dayLabel = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`);
const KIND = { login: '🔓', logout: '🚪', fail: '⛔', password: '🔑', backup: '🛟', settings: '🛠️', room: '🎮', bank: '📚', inbox: '📬' };

function PwField({ id, label, value, onChange, auto = 'new-password', hint }) {
  const [show, setShow] = useState(false);
  return (<div className="pwfield">
    <label className="lbl" htmlFor={id}>{label}</label>
    <div className="pwrow"><input id={id} className="in" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={auto} spellCheck={false} />
      <button type="button" className="b sm" onClick={() => setShow(!show)} aria-pressed={show} aria-label={(show ? 'Hide ' : 'Show ') + label.toLowerCase()}>{show ? 'Hide' : 'Show'}</button></div>
    {hint && <p className="small">{hint}</p>}
  </div>);
}

function PasswordForm({ backupSession, onDone }) {
  const [cur, setCur] = useState(''), [next, setNext] = useState(''), [again, setAgain] = useState(''), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setMsg(null);
    if (next.length < PASSWORD_MIN) return setMsg({ err: `Use at least ${PASSWORD_MIN} characters.` });
    if (next !== again) return setMsg({ err: 'The two new passwords are different.' });
    setBusy(true); const r = await api('/api/account/password', { method: 'POST', body: { current: cur, next } }); setBusy(false);
    if (!r.ok) { sfx('ui', 'boing'); return setMsg({ err: r.data.error || 'That did not work.' }); }
    renewed(r.data); setCur(''); setNext(''); setAgain(''); sfx('ui', 'sparkle');
    setMsg({ ok: 'Password changed. You stay signed in here; every other device has been signed out.' }); onDone();
  };
  return (<form className="acctform" onSubmit={submit}>
    <PwField id="pw-cur" label={backupSession ? 'Backup password (you signed in with it)' : 'Current organiser password'} value={cur} onChange={setCur} auto="current-password" />
    <PwField id="pw-new" label="New organiser password" value={next} onChange={setNext} hint={`At least ${PASSWORD_MIN} characters. A short sentence is easy to remember and hard to guess.`} />
    <PwField id="pw-again" label="New password again" value={again} onChange={setAgain} />
    <button className="b go" disabled={busy || !cur || !next || !again}>{busy ? 'Saving…' : backupSession ? 'Set the new password' : 'Change password'}</button>
    {msg && <p className={msg.err ? 'err' : 'okmsg'} role={msg.err ? 'alert' : 'status'}>{msg.err || msg.ok}</p>}
  </form>);
}

function BackupForm({ backup, backupSession, onDone }) {
  const [cur, setCur] = useState(''), [next, setNext] = useState(''), [again, setAgain] = useState(''), [hint, setHint] = useState(backup.hint || ''), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
  const live = next ? hintWarning(hint, next) : '';
  const send = async (body, done) => {
    setBusy(true); const r = await api('/api/account/backup', { method: 'POST', body: { current: cur, ...body } }); setBusy(false);
    if (!r.ok) { sfx('ui', 'boing'); return setMsg({ err: r.data.error || 'That did not work.' }); }
    setCur(''); setNext(''); setAgain(''); setSure(false); sfx('ui', 'sparkle'); setMsg({ ok: done, warn: r.data.warning || '' }); onDone();
  };
  const submit = (e) => {
    e.preventDefault(); setMsg(null);
    if (next || !backup.set) {
      if (next.length < BACKUP_MIN) return setMsg({ err: `Use at least ${BACKUP_MIN} characters.` });
      if (next !== again) return setMsg({ err: 'The two backup passwords are different.' });
      return send({ next, hint }, backup.set ? 'Backup password changed.' : 'Backup password set.');
    }
    return send({ hint }, hint ? 'Hint saved.' : 'Hint removed.');
  };
  return (<form className="acctform" onSubmit={submit}>
    <PwField id="bk-cur" label={backupSession ? 'Backup password (you signed in with it)' : 'Current organiser password'} value={cur} onChange={setCur} auto="current-password" />
    <PwField id="bk-new" label={backup.set ? 'New backup password (leave empty to keep it)' : 'Backup password'} value={next} onChange={setNext} hint={`At least ${BACKUP_MIN} characters, different from the organiser password.`} />
    {(next || !backup.set) && <PwField id="bk-again" label="Backup password again" value={again} onChange={setAgain} />}
    <label className="lbl" htmlFor="bk-hint">Hint <span className="optl">(optional; anyone can read it on the login page)</span></label>
    <input id="bk-hint" className="in" maxLength={80} value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Something only you will understand" autoComplete="off" />
    {live && <p className="warnline" role="status">⚠️ {live}</p>}
    <div className="acctbtns">
      <button className="b go" disabled={busy || !cur}>{busy ? 'Saving…' : next || !backup.set ? 'Save backup password' : 'Save hint'}</button>
      {backup.set && !backupSession && (sure ? <span className="confirm">Remove the backup password? <button type="button" className="b sm red" disabled={busy || !cur} onClick={() => send({ remove: true }, 'Backup password removed.')}>Remove</button><button type="button" className="b sm" onClick={() => setSure(false)}>Keep</button></span>
        : <button type="button" className="b sm" onClick={() => setSure(true)}>Remove backup password</button>)}
    </div>
    {msg && <p className={msg.err ? 'err' : 'okmsg'} role={msg.err ? 'alert' : 'status'}>{msg.err || msg.ok}</p>}
    {msg && msg.warn && <p className="warnline">⚠️ {msg.warn}</p>}
  </form>);
}

// the account data (passwords' dates, sign-ins, time spent, log), shared by the Security and Activity log sections
export function useAccount() {
  const [data, setData] = useState(null), [err, setErr] = useState('');
  const load = useCallback(async () => { const r = await api('/api/account'); if (r.ok) { setData(r.data); setErr(''); } else setErr(r.data.error || 'Could not load the account.'); }, []);
  useEffect(() => { load(); const iv = setInterval(load, 60000); return () => clearInterval(iv); }, [load]);
  return { data, err, load };
}

// Security: the organiser password and the backup password with its hint
export function SecurityPanel() {
  const { data, err, load } = useAccount();
  const backupSession = (data && data.method === 'backup') || signedInWith() === 'backup';
  const opened = useRef(null);   // which parts start open (decided once, so a save doesn't snap them shut)
  if (data && !opened.current) opened.current = { pw: backupSession || data.backup.set, bk: !data.backup.set };
  return (
    <section className="card acct" aria-labelledby="accth">
      <h2 id="accth" className="h3" tabIndex={-1}>🔐 Security</h2>
      <p className="small">Passwords are stored only in a scrambled, one-way form, so nobody (not even the server) can show them.</p>
      {err && <p className="err" role="alert">{err}</p>}
      {backupSession && <p className="warn" role="status">You signed in with the <b>backup password</b>. Set a new organiser password below, then use it next time.</p>}
      {data && <>
        <details className="acctsec" open={opened.current.pw || backupSession}>
          <summary><b>🔑 Organiser password</b><span className="small">{data.password.source === 'dashboard' ? 'Changed here on ' + when(data.password.at) : 'Set in the site’s deploy settings (GitHub)'}</span></summary>
          <p className="small">If you forget it, sign in with the backup password and set a new one here. Changing it signs out every other device.</p>
          <PasswordForm backupSession={backupSession} onDone={load} />
        </details>
        <details className="acctsec" open={opened.current.bk}>
          <summary><b>🛟 Backup password</b><span className="small">{data.backup.set ? 'Set on ' + when(data.backup.at) + (data.backup.hint ? ' · hint: ' + data.backup.hint : ' · no hint') : 'Not set yet'}</span></summary>
          <p className="small">A second password that also signs you in, for when you forget the organiser password. Signing in with it lets you set a new organiser password.</p>
          <BackupForm backup={data.backup} backupSession={backupSession} onDone={load} />
        </details>
      </>}
    </section>
  );
}

// Activity log: sign-ins (which password, device, time spent, what happened), time per day, the account log
export function ActivityPanel() {
  const { data, err } = useAccount();
  const [allVisits, setAllVisits] = useState(false);
  const s = data && data.summary, maxMin = data ? Math.max(1, ...data.days.map((d) => d.minutes)) : 1;
  return (
    <section className="card acct activity" aria-labelledby="acth">
      <h2 id="acth" className="h3" tabIndex={-1}>📊 Activity log</h2>
      <p className="small">The last 30 days of organiser sign-ins. Times are counted while the organiser screen is open.</p>
      {err && <p className="err" role="alert">{err}</p>}
      {data && <>
        <ul className="acctstats">
          <li><b>{s.logins}</b><span>sign-ins</span></li><li><b>{s.withBackup}</b><span>with the backup password</span></li>
          <li><b>{fmtMin(s.minutes)}</b><span>time spent</span></li><li><b>{s.passwordChanges}</b><span>password changes</span></li>
          <li className={s.failsToday ? 'bad' : ''}><b>{s.failsToday}</b><span>wrong tries, last 24 h</span></li>
        </ul>
        <h3 className="acctsub">Time spent per day</h3>
        <table className="usage"><caption className="sr">Time spent per day, last 14 days (India time)</caption>
          <thead><tr><th scope="col">Day</th><th scope="col">Sign-ins</th><th scope="col">Time</th></tr></thead>
          <tbody>{data.days.map((d) => <tr key={d.day} className={d.sessions ? '' : 'none'}><th scope="row">{dayLabel(d.day)}</th><td>{d.sessions}</td><td><span className="ubar" style={{ width: Math.round((d.minutes / maxMin) * 100) + '%' }} aria-hidden="true" />{fmtMin(d.minutes)}</td></tr>)}</tbody></table>
        <h3 className="acctsub">Sign-ins and what happened in each</h3>
        <ul className="visits">{data.visits.slice(0, allVisits ? 40 : 10).map((v) => (
          <li key={v.n}><details><summary><span className={'mtag ' + v.method}>{v.method === 'backup' ? '🛟 Backup' : '🔑 Password'}</span><b>{when(v.started)}</b><span>{fmtMin(v.minutes)}{v.ended ? '' : v.current ? ' · this session' : ''}</span><span className="small">{v.ua}</span><span className="small">{v.actions.length} {v.actions.length === 1 ? 'entry' : 'entries'}</span></summary>
            <ol className="actlist">{v.actions.map((a, i) => <li key={i}><time>{new Date(a.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time> {KIND[a.kind] || '•'} {a.detail}</li>)}</ol></details></li>))}</ul>
        {data.visits.length > 10 && <button type="button" className="b sm morevisits" onClick={() => setAllVisits(!allVisits)}>{allVisits ? 'Show the latest 10' : `Show all (${data.visits.length})`}</button>}
        <h3 className="acctsub">Account log</h3>
        <ol className="evlog">{data.events.map((e, i) => <li key={i} className={'ev-' + e.kind}><time>{when(e.at)}</time><span>{KIND[e.kind] || '•'} {e.detail}</span></li>)}</ol>
      </>}
    </section>
  );
}

export function SiteControls() {
  const st = useSiteStatus();
  const [draft, setDraft] = useState(null), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
  const d = draft || { maintenance: st.maintenance, msg: st.msg, off: st.off };
  const dirty = !!draft && (draft.maintenance !== st.maintenance || draft.msg !== st.msg || draft.off.slice().sort().join() !== st.off.slice().sort().join());
  const upd = (patch) => { setDraft({ ...d, ...patch }); setMsg(null); };
  const save = async () => {
    setBusy(true); const r = await api('/api/settings', { method: 'POST', body: d }); setBusy(false);
    if (!r.ok) return setMsg({ err: r.data.error || 'Could not save.' });
    applyStatus(r.data.settings); setDraft(null); sfx('ui', 'sparkle'); setMsg({ ok: 'Saved. Players see the change within a minute.' });
  };
  const Switch = ({ on, label, onClick, id }) => <button type="button" role="switch" aria-checked={on} id={id} className={'switch' + (on ? ' on' : '')} onClick={onClick}><span aria-hidden="true" /> {label}</button>;
  return (
    <section className="card sitectl" aria-labelledby="ctlh">
      <h2 id="ctlh" className="h3" tabIndex={-1}>🛠️ Site controls</h2>
      <p className="small">You always keep full access. Games already running are not cut off; new players can’t get in.</p>
      <div className={'maint' + (d.maintenance ? ' on' : '')}>
        <Switch id="sw-maint" on={d.maintenance} label={d.maintenance ? 'Maintenance mode is ON' : 'Maintenance mode is off'} onClick={() => upd({ maintenance: !d.maintenance })} />
        <p className="small">When on, players see a maintenance notice instead of the home page, can’t join rooms, start the Daily Challenge or use lobby chat. How to play, FAQ and the Help form still work.</p>
        <label className="lbl" htmlFor="maint-msg">Message for players <span className="optl">(optional)</span></label>
        <input id="maint-msg" className="in" maxLength={200} value={d.msg} onChange={(e) => upd({ msg: e.target.value })} placeholder="e.g. Back at 6 pm with new games!" />
      </div>
      <h3 className="acctsub">Games for players</h3>
      <ul className="gameswitches">{GAME_IDS.map((g) => { const on = !d.off.includes(g); return (
        <li key={g}><Switch id={'sw-' + g} on={on} label={GAME_NAMES[g]} onClick={() => upd({ off: on ? [...d.off, g] : d.off.filter((x) => x !== g) })} /><span className={'gstate' + (on ? '' : ' off')}>{on ? 'Active' : 'Paused'}</span></li>); })}</ul>
      <div className="acctbtns"><button type="button" className="b go" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</button>{dirty && <button type="button" className="b sm" onClick={() => setDraft(null)}>Undo</button>}</div>
      {msg && <p className={msg.err ? 'err' : 'okmsg'} role={msg.err ? 'alert' : 'status'}>{msg.err || msg.ok}</p>}
    </section>
  );
}
