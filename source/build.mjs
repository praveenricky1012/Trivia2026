import { build } from 'esbuild';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const preview = process.env.PREVIEW === '1';
const DATA = '../quiz-bank-tools/data';   // the quiz bank lives with the import tools
const url = process.env.PUBLIC_URL || 'https://praveenricky1012.github.io/Trivia2026/';
const r = await build({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', platform: 'browser', jsx: 'automatic', legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"', __PREVIEW__: JSON.stringify(preview), __PUBLIC_URL__: JSON.stringify(url), __PW_HASH__: JSON.stringify(process.env.ORGANISER_PW ? createHash('sha256').update(process.env.ORGANISER_PW).digest('hex') : 'fd6f59cdb1b91d7323ce2c9c4197f707481df0ac7a187646f6905f6526ace87a'), global: 'globalThis' } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const F = 'node_modules/@fontsource/';
const face = (fam, file, w) => `@font-face{font-family:"${fam}";font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(F + file).toString('base64')}) format("woff2")}`;
const fonts = '<style>' + [face('Sora', 'sora/files/sora-latin-600-normal.woff2', 600), face('Sora', 'sora/files/sora-latin-700-normal.woff2', 700), face('Sora', 'sora/files/sora-latin-800-normal.woff2', 800),
  face('Inter', 'inter/files/inter-latin-400-normal.woff2', 400), face('Inter', 'inter/files/inter-latin-600-normal.woff2', 600), face('Inter', 'inter/files/inter-latin-700-normal.woff2', 700)].join('') + '</style>';
const html = readFileSync('src/template.html', 'utf8').replace('<!--FONTS-->', () => fonts).replace('<!--APP-->', () => `<script>${js}</script>`);
const out = preview ? 'preview' : '..';   // the live site is index.html + quiz_bank.js + config.js at the top of the repo
mkdirSync(out, { recursive: true }); writeFileSync(out + '/index.html', html);
writeFileSync(out + '/quiz_bank.js', readFileSync(DATA + '/quiz_bank.js', 'utf8'));
if (!existsSync(out + '/config.js')) writeFileSync(out + '/config.js', "window.MCT_CONFIG = { server: null };\n");   // never overwrite your settings
const nq = JSON.parse(readFileSync(DATA + '/quiz_bank.json', 'utf8')).questions.length;
console.log('built', out, (html.length / 1024).toFixed(0) + ' KB', '| quiz bank:', nq, 'questions (quiz_bank.js + built-in copy)');
