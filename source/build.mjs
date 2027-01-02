// Raxy-Gaming.PK build.
// Live site (site/): index.html + app-<hash>.js + app-<hash>.css + fonts + config.js + the installable-app files,
// plus _headers (security headers for every static file) and _redirects (short /r/CODE invite links).
// No inline scripts, so the Content-Security-Policy can forbid them. No question bank: the organiser downloads it
// from the game server after logging in.
// Preview (preview/, PREVIEW=1): one self-contained index.html for the practice demo.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const preview = process.env.PREVIEW === '1';
const url = process.env.PUBLIC_URL || '';
if (existsSync('data/quiz_bank.json')) execFileSync(process.execPath, ['scripts/make-demo-bank.mjs'], { stdio: 'inherit' });   // a local bank copy refreshes the demo set; otherwise the committed demo set is used

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const r = await build({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', platform: 'browser', jsx: 'automatic', legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"', __PREVIEW__: JSON.stringify(preview), __PUBLIC_URL__: JSON.stringify(url), __VERSION__: JSON.stringify(version), global: 'globalThis' } });
const js = r.outputFiles[0].text;

const template = readFileSync('src/template.html', 'utf8');
const styles = [...template.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const page = template.replace(/<style>[\s\S]*?<\/style>\s*/g, '').replace(/<!--CSP-->\s*/, '').replace(/<script src="quiz_bank\.js"><\/script>\s*/, '');

const F = 'node_modules/@fontsource/';
const FONTS = [['Sora', 'sora/files/sora-latin-600-normal.woff2', 600], ['Sora', 'sora/files/sora-latin-700-normal.woff2', 700], ['Sora', 'sora/files/sora-latin-800-normal.woff2', 800],
  ['Inter', 'inter/files/inter-latin-400-normal.woff2', 400], ['Inter', 'inter/files/inter-latin-600-normal.woff2', 600], ['Inter', 'inter/files/inter-latin-700-normal.woff2', 700],
  ['Baloo 2', 'baloo-2/files/baloo-2-latin-800-normal.woff2', 800], ['Press Start 2P', 'press-start-2p/files/press-start-2p-latin-400-normal.woff2', 400]];   // the pixel face is used only by the Retro Arcade theme
const fname = (file) => 'fonts/' + file.split('/').pop();
const faceUrl = (fam, file, w) => `@font-face{font-family:"${fam}";font-style:normal;font-weight:${w};font-display:swap;src:url(${fname(file)}) format("woff2")}`;
const faceData = (fam, file, w) => `@font-face{font-family:"${fam}";font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(F + file).toString('base64')}) format("woff2")}`;

const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);
const out = preview ? 'preview' : 'site';
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (/^app-[0-9a-f]+\.(js|css)$/.test(f)) rmSync(out + '/' + f);   // old bundles (the folder itself stays, so a running dev server keeps watching it)
const stamp = JSON.parse(readFileSync('package.json', 'utf8')).version + '-' + Date.now().toString(36);

if (preview) {
  const css = FONTS.map((f) => faceData(...f)).join('') + styles;
  const html = page.replace('<!--FONTS-->', () => `<style>${css}</style>`).replace('<!--APP-->', () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
  writeFileSync(out + '/index.html', html);
  writeFileSync(out + '/config.js', readFileSync('data/config.js', 'utf8'));
  console.log('built preview', (html.length / 1024).toFixed(0) + ' KB');
} else {
  mkdirSync(out + '/fonts', { recursive: true });
  for (const [, file] of FONTS) copyFileSync(F + file, out + '/' + fname(file));
  const css = FONTS.map((f) => faceUrl(...f)).join('') + styles;
  const jsName = `app-${hash(js)}.js`, cssName = `app-${hash(css)}.css`;
  writeFileSync(out + '/' + jsName, js); writeFileSync(out + '/' + cssName, css);
  const html = page.replace('<!--FONTS-->', () => `<link rel="stylesheet" href="${cssName}">`).replace('<!--APP-->', () => `<script src="${jsName}" defer></script>`);
  if (/<script>|<style>|\son[a-z]+=/i.test(html)) throw new Error('inline script, style or event handler left in index.html');
  writeFileSync(out + '/index.html', html);
  writeFileSync(out + '/config.js', readFileSync('data/config.js', 'utf8'));
  // the installable app: manifest, icons and the service worker (stamped so phones pick up each update)
  const shell = ['./', 'index.html', jsName, cssName, 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon.svg', ...FONTS.map(([, f]) => fname(f))];
  for (const f of readdirSync('pwa')) writeFileSync(out + '/' + f, f === 'sw.js' ? readFileSync('pwa/' + f, 'utf8').replace('__VERSION__', stamp).replace('__SHELL__', JSON.stringify(shell)) : readFileSync('pwa/' + f));
  // security headers for every static file (the Worker adds the same ones to its own responses)
  const { CSP, SECURITY_HEADERS } = await import('./server/security.js');
  const lines = Object.entries(SECURITY_HEADERS).map(([k, v]) => `  ${k}: ${k === 'content-security-policy' ? CSP : v}`);
  writeFileSync(out + '/_headers', [
    '/*', ...lines,
    '/index.html', '  cache-control: no-cache', '/', '  cache-control: no-cache', '/sw.js', '  cache-control: no-cache', '/config.js', '  cache-control: no-cache',
    '/app-*', '  cache-control: public, max-age=31536000, immutable', '/fonts/*', '  cache-control: public, max-age=31536000, immutable', '',
  ].join('\n'));
  writeFileSync(out + '/_redirects', '/r/:code /?room=:code 302\n');
  console.log('built site', (html.length / 1024).toFixed(1) + ' KB html,', (js.length / 1024).toFixed(0) + ' KB js,', (css.length / 1024).toFixed(0) + ' KB css');
}
