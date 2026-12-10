#!/usr/bin/env node
// Inspects a talking-head video: specs, a 4x4 contact sheet, and its layout over time.
//   node inspect.mjs motion/work/source.mp4 motion/work      -> contact.png and video.json in the out folder
// Layouts: full (the speaker fills the frame), pip (the speaker sits in a box and a side is empty: free space for a panel),
// black (fade, intro or outro). Each pip section reports the speaker's box and warns when the box moves or resizes.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [video, out] = process.argv.slice(2);
if (!video || !out) { console.log('usage: node inspect.mjs <video> <out_dir>'); process.exit(2); }
if (!fs.existsSync(video)) { console.error(`No such video: ${video}`); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 30, ...opts });
  if (r.error) { console.error(`${cmd} not found on the PATH.`); process.exit(1); }
  if (r.status) { console.error(`${cmd} failed: ${r.stderr}`); process.exit(1); }
  return r.stdout;
};

const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', video]).toString());
const vs = probe.streams.find((s) => s.codec_type === 'video');
if (!vs) { console.error('No video stream.'); process.exit(1); }
const W = Number(vs.width), H = Number(vs.height), fps = vs.r_frame_rate, dur = Number(probe.format.duration);
const vfr = vs.avg_frame_rate && vs.avg_frame_rate !== vs.r_frame_rate;

run('ffmpeg', ['-loglevel', 'error', '-y', '-i', video, '-vf', `fps=1/${Math.max(1, dur / 16).toFixed(2)},scale=480:-1,tile=4x4:padding=4`,
  '-frames:v', '1', path.join(out, 'contact.png')]);

// 4 grey thumbnails a second at 96x54
const FW = 96, FH = 54, RATE = 4;
const raw = run('ffmpeg', ['-loglevel', 'error', '-i', video, '-vf', `fps=${RATE},scale=${FW}:${FH},format=gray`, '-f', 'rawvideo', '-']);
const frames = [];
for (let o = 0; o + FW * FH <= raw.length; o += FW * FH) frames.push(raw.subarray(o, o + FW * FH));

const at = (f, x, y) => f[y * FW + x];
const mean = (f, x0, x1) => { let s = 0; for (let y = 0; y < FH; y++) for (let x = x0; x < x1; x++) s += at(f, x, y); return s / (FH * (x1 - x0)); };
const max = (f) => { let m = 0; for (const v of f) if (v > m) m = v; return m; };
// A near-black column band = free space for a panel. An all-black frame has no subject: its own 'black' layout.
const layout = (f) => (max(f) <= 20 ? 'black' : mean(f, 60, FW) < 8 || mean(f, 0, 36) < 8 ? 'pip' : 'full');

const sections = [];
let prev = null, start = 0;
frames.forEach((f, i) => {
  const lay = layout(f);
  if (lay !== prev) { if (prev !== null) sections.push({ from: start / RATE, to: i / RATE, layout: prev }); start = i; prev = lay; }
});
if (prev !== null) sections.push({ from: start / RATE, to: frames.length / RATE, layout: prev });

const warnings = [];
for (const s of sections) {
  if (s.layout !== 'pip') continue;
  const boxes = [];
  for (let i = Math.round(s.from * RATE); i < Math.round(s.to * RATE); i++) {
    const f = frames[i];
    let x0 = FW, y0 = FH, x1 = -1, y1 = -1;
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (at(f, x, y) > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) continue;
    boxes.push([i / RATE, [Math.round((x0 * W) / FW), Math.round((y0 * H) / FH), Math.round(((x1 + 1) * W) / FW), Math.round(((y1 + 1) * H) / FH)]]);
  }
  if (!boxes.length) continue;
  s.subject_box = [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...boxes.map((b) => b[1][k])));
  const changes = [];
  let ref = boxes[0][1];
  for (const [t, b] of boxes) if (Math.max(...b.map((v, k) => Math.abs(v - ref[k]))) > (2 * W) / FW) { changes.push({ at: t, box: b }); ref = b; }
  s.box_changes = changes;
  if (changes.length) warnings.push(`the speaker's box moves or resizes inside the PiP section ${s.from}-${s.to}s at ${changes.map((c) => c.at).join(', ')}s. Keep panels clear of the largest box, or ask whether the change is intended.`);
}

const info = { width: W, height: H, fps, duration: dur, sections };
fs.writeFileSync(path.join(out, 'video.json'), JSON.stringify(info, null, 1));
console.log(JSON.stringify(info, null, 1));
if (vfr) warnings.push(`variable frame rate (${vs.avg_frame_rate} average vs ${fps}). Convert first: ffmpeg -i in.mp4 -fps_mode cfr -r ${fps} source.mp4`);
for (const w of warnings) console.warn('WARNING: ' + w);
console.log(`contact sheet -> ${path.join(out, 'contact.png')}`);
