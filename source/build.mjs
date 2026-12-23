import { build } from 'esbuild';
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
const preview = process.env.PREVIEW === '1';
const DATA = '../quiz-bank-tools/data';   // the quiz bank lives with the import tools
const url = process.env.PUBLIC_URL || 'https://praveenricky1012.github.io/Trivia2026/';
const r = await build({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', platform: 'browser', jsx: 'automatic', legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"', __PREVIEW__: JSON.stringify(preview), __PUBLIC_URL__: JSON.stringify(url), __ORG_KEY__: readFileSync('organiser_key.json', 'utf8'),   // locked organiser key (see scripts/organiser-key.mjs)
    global: 'globalThis' } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const F = 'node_modules/@fontsource/';
const face = (fam, file, w) => `@font-face{font-family:"${fam}";font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(F + file).toString('base64')}) format("woff2")}`;
const fonts = '<style>' + [face('Sora', 'sora/files/sora-latin-600-normal.woff2', 600), face('Sora', 'sora/files/sora-latin-700-normal.woff2', 700), face('Sora', 'sora/files/sora-latin-800-normal.woff2', 800),
  face('Inter', 'inter/files/inter-latin-400-normal.woff2', 400), face('Inter', 'inter/files/inter-latin-600-normal.woff2', 600), face('Inter', 'inter/files/inter-latin-700-normal.woff2', 700)].join('') + '</style>';
// Content security policy for the live site: only this site's own scripts run; no plugins, no outside frames or forms.
// (Live play needs wss:/https: connections to the relays or your game server, and voice uses WebRTC.)
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self' https: wss: ws://localhost:* ws://127.0.0.1:* http://localhost:* http://127.0.0.1:*; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
const html = readFileSync('src/template.html', 'utf8').replace('<!--CSP-->', () => (preview ? '' : `<meta http-equiv="Content-Security-Policy" content="${CSP}">`)).replace('<!--FONTS-->', () => fonts).replace('<!--APP-->', () => `<script>${js}</script>`);
const out = preview ? 'preview' : '..';   // the live site is index.html + quiz_bank.js + config.js at the top of the repo
mkdirSync(out, { recursive: true }); writeFileSync(out + '/index.html', html);
writeFileSync(out + '/quiz_bank.js', readFileSync(DATA + '/quiz_bank.js', 'utf8'));
if (!existsSync(out + '/config.js')) writeFileSync(out + '/config.js', "window.MCT_CONFIG = { server: null };\n");   // never overwrite your settings
// the installable app: manifest, icons and the service worker (stamped with this build so phones pick up updates)
const stamp = JSON.parse(readFileSync('package.json', 'utf8')).version + '-' + Date.now().toString(36);
for (const f of readdirSync('pwa')) writeFileSync(out + '/' + f, f === 'sw.js' ? readFileSync('pwa/' + f, 'utf8').replace('__VERSION__', stamp) : readFileSync('pwa/' + f));
const nq = JSON.parse(readFileSync(DATA + '/quiz_bank.json', 'utf8')).questions.length;
console.log('built', out, (html.length / 1024).toFixed(0) + ' KB', '| quiz bank:', nq, 'questions (quiz_bank.js + built-in copy)');
