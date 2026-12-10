#!/usr/bin/env node
// Writes viewer.html (step through the clips), compare.html (original vs preview, synced) and TIMING.md next to the preview.
//   node pages.mjs motion/plan.json motion/out/preview.mp4
// Browsers cannot play ProRes, so each transparent .mov clip also gets an on-black <name>_preview.mp4 for the viewer.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const [planPath, previewArg] = process.argv.slice(2);
if (!planPath || !previewArg) { console.log('usage: node pages.mjs <plan.json> <preview.mp4>'); process.exit(2); }
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const base = path.dirname(path.resolve(planPath));
const preview = path.resolve(previewArg), out = path.dirname(preview);
const web = (p) => p.split(path.sep).join('/');
const rel = (f) => web(path.relative(out, path.resolve(base, f)));
// round first: 59.999 -> 1:00.00, not 0:60.00
const fmt = (t) => { const cs = Math.round(t * 100); return `${Math.floor(cs / 6000)}:${((cs % 6000) / 100).toFixed(2).padStart(5, '0')}`; };
const probe = (f, entries) => spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', entries, '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout?.trim() || '';
const js = (o) => JSON.stringify(o).replace(/<\//g, '<\\/');   // safe inside <script>
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const title = plan.title || 'Video', titleH = esc(title);

function webSrc(c) {
  const f = path.resolve(base, c.file);
  if (path.extname(f).toLowerCase() !== '.mov') return web(path.relative(out, f));
  const pv = path.join(out, path.basename(f, path.extname(f)) + '_preview.mp4');
  const size = probe(f, 'stream=width,height').replace(',', 'x') || '1920x1080';
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=black:s=${size}`, '-i', f,
    '-filter_complex', '[0][1]overlay=shortest=1', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', pv], { stdio: 'inherit' });
  if (r.status) { console.error(`could not make a preview of ${f}`); process.exit(1); }
  return path.basename(pv);
}

const clips = plan.clips.map((c) => ({
  n: c.id, t: c.title, tc: `${fmt(c.in)} – ${fmt(c.out)}`, q: c.line || '', f: path.basename(c.file), src: webSrc(c),
  ...(c.kind === 'panel' ? { alpha: true } : {}),
}));
clips.unshift({ n: '▶', full: true, t: 'Full preview · your video with every clip', tc: 'whole video',
  q: 'Composite for review. For the final cut, place the clips in your editor.', f: path.basename(preview), src: path.basename(preview) });

const viewer = fs.readFileSync(path.join(TEMPLATES, 'viewer.html'), 'utf8')
  .replaceAll('/*CLIPS*/[]', () => js(clips)).replaceAll('/*TITLE*/', () => titleH).replaceAll('/*SUB*/', () => `${plan.clips.length} clips + full preview`);
fs.writeFileSync(path.join(out, 'viewer.html'), viewer);

const dur = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', preview], { encoding: 'utf8' }).stdout?.trim()) || 0;
const marks = plan.clips.map((c) => [c.in, c.out, c.id, c.title]);
const compare = fs.readFileSync(path.join(TEMPLATES, 'compare.html'), 'utf8')
  .replaceAll('/*DUR*/0', () => dur.toFixed(2)).replaceAll('/*MARKS*/[]', () => js(marks))
  .replaceAll('/*ORIG*/', () => encodeURI(rel(plan.video))).replaceAll('/*BROLL*/', () => encodeURI(path.basename(preview)))
  .replaceAll('/*TITLE*/', () => titleH)
  .replaceAll('/*SUB*/', () => 'Left or top is the original. Right or bottom has the motion graphics cut in.');
fs.writeFileSync(path.join(out, 'compare.html'), compare);
console.log('wrote', path.join(out, 'viewer.html'), 'and', path.join(out, 'compare.html'));

// TIMING.md for the editor
const rows = ['| File | In | Out | Treatment | Covers the line |', '|---|---|---|---|---|',
  ...plan.clips.map((c) => `| ${path.basename(c.file)} | ${fmt(c.in)} | ${fmt(c.out)} | ${c.kind === 'panel' ? 'transparent panel' : 'full-frame cutaway'} | ${c.line || ''} |`)];
const notes = plan.notes || [];
fs.writeFileSync(path.join(out, 'TIMING.md'), `# Motion graphics for ${title}\n\nEach file name ends with its timeline in-point (\`0m32s40\` = 0:32.40). ` +
  'Transparent panels are ProRes 4444 .mov files: put them on a track above the video.\n\n' + rows.join('\n') +
  (notes.length ? '\n\nNotes\n' + notes.map((n) => '- ' + n).join('\n') : '') + '\n');
console.log('wrote', path.join(out, 'TIMING.md'));
