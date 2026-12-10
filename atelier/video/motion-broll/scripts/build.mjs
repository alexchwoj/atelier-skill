#!/usr/bin/env node
// Wraps clip fragments with the engine, the fonts and the cursor into self-contained HTML pages.
//   node build.mjs motion/dist motion/clips/*.html
// A fragment has a <title>, <style> blocks, slots (<div data-slot="world|shape|over">…</div><!--/name-->) and <script> blocks.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'engine');
const [outDir, ...clips] = process.argv.slice(2);
if (!outDir || !clips.length || outDir === '--help' || outDir === '-h') {
  console.log('usage: node build.mjs <out_dir> clips/01-name.html [clips/02-name.html ...]');
  process.exit(outDir === '--help' || outDir === '-h' ? 0 : 2);
}

const b64 = (f) => fs.readFileSync(path.join(ENGINE, f)).toString('base64');
const CURSOR = '<svg id="cursor" viewBox="0 0 40 56"><path d="M3 3 L3 41 L12.5 32 L19 47 L25.5 44.2 L19.2 29.8 L32 29.8 Z" fill="#0B0B0B" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/></svg>';
const base = fs.readFileSync(path.join(ENGINE, 'base.css'), 'utf8')
  .replace('__GEIST__', () => b64('fonts/Geist-Variable.woff2'))
  .replace('__GEISTMONO__', () => b64('fonts/GeistMono-Medium.woff2'));
const motion = fs.readFileSync(path.join(ENGINE, 'motion.js'), 'utf8');
const all = (src, re) => [...src.matchAll(re)].map((m) => m[1]).join('');

fs.mkdirSync(outDir, { recursive: true });
let failed = 0;
for (const src of clips) {
  if (!fs.existsSync(src)) { console.error(`missing ${src}`); failed++; continue; }
  const frag = fs.readFileSync(src, 'utf8');
  const name = path.basename(src, path.extname(src));
  const title = frag.match(/<title>(.*?)<\/title>/)?.[1] ?? name;
  const slot = (n) => frag.match(new RegExp(`<div data-slot="${n}">([\\s\\S]*?)</div><!--/${n}-->`))?.[1] ?? '';
  const css = all(frag, /<style>([\s\S]*?)<\/style>/g);
  const js = all(frag, /<script>([\s\S]*?)<\/script>/g);
  if (!js.includes('M.scene')) console.warn(`WARNING: ${src} never calls M.scene(); it will not render.`);
  const page = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>${base}${css}</style></head><body>\n` +
    `<div id="wrap"><div id="stage"><div id="world">${slot('world')}<div id="shape">${slot('shape')}</div>${slot('over')}</div>${CURSOR}</div></div>\n` +
    `<script>${motion}</script><script>${js}</script></body></html>`;
  const dst = path.join(outDir, `${name}.html`);
  fs.writeFileSync(dst, page);
  console.log('built', dst);
}
process.exit(failed ? 1 : 0);
