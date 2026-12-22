// Player avatars: a preset emoji face or the player's own photo (cropped and shrunk to 64×64 on the device).
import React, { useRef, useState } from 'react';
import { cleanAvatar } from './boards.js';

export const PRESETS = ['😎', '🤓', '🥳', '🦸', '🧑‍💻', '👩‍💼', '🧑‍🚀', '🦊', '🐯', '🐼', '🐵', '🦄', '🐸', '🐙', '🌶️', '☕'];
const KEY = 'mct-avatar';
export const savedAvatar = () => { try { return cleanAvatar(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return null; } };
const save = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* storage off */ } };

export function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height), cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
      const c = cv.getContext('2d'); c.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 64, 64);
      URL.revokeObjectURL(url);
      let q = 0.8, out = cv.toDataURL('image/jpeg', q);
      while (out.length > 7000 && q > 0.3) { q -= 0.15; out = cv.toDataURL('image/jpeg', q); }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that picture')); };
    img.src = url;
  });
}
export function AvatarFace({ avatar, name, size = 36, ring }) {
  const a = cleanAvatar(avatar);
  const style = { width: size, height: size, fontSize: size * 0.58, boxShadow: ring ? `0 0 0 3px ${ring}` : undefined };
  if (a && a.startsWith('data:image/')) return <img className="aface" src={a} alt="" style={style} />;
  if (a && a.startsWith('e:')) return <span className="aface emo" style={style} aria-hidden="true">{a.slice(2)}</span>;
  const ini = String(name || '?').replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
  return <span className="aface ini" style={{ ...style, fontSize: size * 0.38 }} aria-hidden="true">{ini}</span>;
}
// value/onChange: the avatar string ('e:😎' or a small JPEG data URL)
export function AvatarPicker({ value, onChange, name }) {
  const file = useRef(null); const [err, setErr] = useState('');
  const pick = (a) => { setErr(''); onChange(a); save(a); };
  return (
    <div className="apick">
      <div className="apreview"><AvatarFace avatar={value} name={name} size={64} /><div><b>Your avatar</b><small>Shown on your character and the leaderboard</small></div></div>
      <div className="agrid" role="group" aria-label="Choose an avatar">
        <button type="button" className="aupload" onClick={() => file.current && file.current.click()} aria-label="Upload a photo">📷<span>Photo</span></button>
        {PRESETS.map((e) => <button key={e} type="button" className={'aopt' + (value === 'e:' + e ? ' on' : '')} aria-pressed={value === 'e:' + e} onClick={() => pick('e:' + e)}>{e}</button>)}
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={async (ev) => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return; try { pick(await shrinkPhoto(f)); } catch (e) { setErr(e.message); } }} />
      {err && <p className="err">{err}</p>}
      <p className="small">Your photo stays tiny (64×64) and is only shared with players in this room.</p>
    </div>
  );
}
// cached images for canvas/SVG drawing
const cache = new Map();
export function avatarImage(a) {
  a = cleanAvatar(a); if (!a || !a.startsWith('data:image/')) return null;
  if (!cache.has(a)) { const img = new Image(); img.src = a; cache.set(a, img); }
  const img = cache.get(a); return img.complete && img.naturalWidth ? img : null;
}
