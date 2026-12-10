// Builds atelier-showcase.html from atelier-showcase.src.html: inlines the fonts, the Atelier icon and wordmark,
// and the example screenshots (as JPEG), so the page renders the same anywhere.
// node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const b64 = f => fs.readFileSync(f).toString('base64');

const fonts = `
@font-face{font-family:'IT';src:url(data:font/woff2;base64,${b64(path.join(here, 'fonts/InterTight.woff2'))}) format('woff2');font-weight:400 700}
@font-face{font-family:'JBM';src:url(data:font/woff2;base64,${b64(path.join(here, 'fonts/JetBrainsMono.woff2'))}) format('woff2');font-weight:500}`;

// Icon without its dot (the dot is the hero), at 420 px.
let icon = fs.readFileSync(path.join(root, 'brand/atelier-icon.svg'), 'utf8')
  .replace(/<title>[\s\S]*?<\/title>/, '').replace(/<circle[^>]*\/>/, '')
  .replace(/role="img"[^>]*aria-label="Atelier"/, 'aria-hidden="true"')
  .replace('<svg ', '<svg width="420" height="420" ');

const logo = fs.readFileSync(path.join(root, 'brand/atelier-logo-dark.svg'), 'utf8');
const m = logo.match(/<svg x="146"[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*?)<\/svg>/);
const word = `<svg viewBox="${m[1]}" width="470" height="${(470 / 2.915).toFixed(1)}" aria-hidden="true">${m[2]}</svg>`;

// [key, file under docs/examples, width]: each example's plain-AI page ("without", or the raw game capture) and its
// Atelier version ("with")
const ex = (slug, w, before = 'without.png') => [[`${slug}-without`, `${slug}/${before}`, w], [`${slug}-with`, `${slug}/with.png`, w]];
const shots = [
  ...ex('kabel-roehre', 1600),
  ...['brasa', 'casa-lume', 'cuaderno', 'relay', 'koyo', 'ines', 'molino', 'vela', 'ruido', 'marea',
    'deslop-kabel-roehre', 'deslop-brasa', 'deslop-ruido'].flatMap(s => ex(s, 1000)),
  ...ex('tarkov-hud', 1100, 'capture.jpg'), ...ex('dirt-rally', 1100, 'capture.jpg'), ...ex('tarkov-inventory', 1100, 'raid.jpg'),
];
const imgDir = path.join(here, 'img');
fs.mkdirSync(imgDir, { recursive: true });
const img = {};
for (const [key, file, w] of shots) {
  const out = path.join(imgDir, `${key}.jpg`);
  if (!fs.existsSync(out)) {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(root, 'docs/examples', file),
      '-vf', `scale=${w}:-2:flags=lanczos`, '-q:v', '3', out]);
  }
  img[key] = `data:image/jpeg;base64,${b64(out)}`;
}

let html = fs.readFileSync(path.join(here, 'atelier-showcase.src.html'), 'utf8');
html = html.replace('/*@FONTS*/', fonts)
  .replace('/*@ASSETS*/', `const ASSETS = ${JSON.stringify({ icon, word, img })};`);
fs.writeFileSync(path.join(here, 'atelier-showcase.html'), html);
console.log(`atelier-showcase.html ${(html.length / 1e6).toFixed(1)} MB`);
