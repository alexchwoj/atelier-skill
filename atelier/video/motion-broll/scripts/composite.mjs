#!/usr/bin/env node
// Preview composite: lays the rendered clips over the source video with hard cuts and the original audio.
//   node composite.mjs motion/plan.json motion/out/preview.mp4
// A clip shorter than its slot holds its last frame. Transparent .mov clips composite with their alpha.
// Audio is re-encoded to AAC so any source muxes into MP4.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [planPath, out] = process.argv.slice(2);
if (!planPath || !out) { console.log('usage: node composite.mjs <plan.json> <preview.mp4>'); process.exit(2); }
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const base = path.dirname(path.resolve(planPath));
const rel = (f) => (path.isAbsolute(f) ? f : path.join(base, f));

const missing = [plan.video, ...plan.clips.map((c) => c.file)].map(rel).filter((f) => !fs.existsSync(f));
if (missing.length) { console.error(`Missing files (paths are relative to plan.json):\n  ${missing.join('\n  ')}`); process.exit(1); }

const args = ['-loglevel', 'error', '-y', '-i', rel(plan.video)];
const fc = [];
let last = '0:v';
plan.clips.forEach((c, k) => {
  const i = k + 1;
  args.push('-i', rel(c.file));
  fc.push(`[${i}:v]format=yuva444p,tpad=stop_mode=clone:stop_duration=${(c.out - c.in).toFixed(3)},setpts=PTS-STARTPTS+${c.in}/TB[c${i}]`);
  fc.push(`[${last}][c${i}]overlay=enable='between(t,${c.in},${c.out})':eof_action=pass[v${i}]`);
  last = `v${i}`;
});
fc.push(`[${last}]format=yuv420p[v]`);
args.push('-filter_complex', fc.join(';'), '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-crf', '18',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', out);
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const r = spawnSync('ffmpeg', args, { stdio: 'inherit' });
if (r.error) { console.error('ffmpeg not found on the PATH.'); process.exit(1); }
if (r.status) process.exit(r.status);
console.log('wrote', out);
