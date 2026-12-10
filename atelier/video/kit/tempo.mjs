#!/usr/bin/env node
// Measures a music track's tempo and beat grid, so a video's beat sheet can be built on the track the user chose.
// Needs ffmpeg only. Estimates (check the result by ear or with the sound-effects pass, which plots the kicks).
//   node tempo.mjs track.mp3                    BPM, the first downbeat, and the strongest hits (drops, impacts)
//   node tempo.mjs track.mp3 --from 12 --json   start reading at 12 s (where the video's music will start)

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--from');
const from = Number(args[args.indexOf('--from') + 1]) || 0;
if (!file || args.includes('-h') || args.includes('--help')) { console.log('usage: node tempo.mjs <track> [--from seconds] [--json]'); process.exit(file ? 0 : 2); }
if (!fs.existsSync(file)) { console.error(`No such file: ${file}`); process.exit(2); }

const SR = 11025, HOP = 128, FR = SR / HOP;   // ~86 envelope frames a second
const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(from), '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
if (r.error) { console.error('ffmpeg not found on the PATH.'); process.exit(1); }
if (r.status) { console.error(String(r.stderr)); process.exit(1); }
const pcm = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4));
if (pcm.length < SR * 4) { console.error('The track is shorter than 4 seconds after --from.'); process.exit(1); }

// Onset strength: positive change of log energy, from a low band (kicks) and the full band.
const n = Math.floor(pcm.length / HOP);
const low = new Float32Array(n), full = new Float32Array(n);
let lp = 0;
const a = Math.exp((-2 * Math.PI * 150) / SR);   // one-pole low-pass at about 150 Hz
for (let i = 0; i < n; i++) {
  let el = 0, ef = 0;
  for (let j = i * HOP; j < (i + 1) * HOP; j++) { const x = pcm[j]; lp = a * lp + (1 - a) * x; el += lp * lp; ef += x * x; }
  low[i] = Math.log1p(1000 * el); full[i] = Math.log1p(1000 * ef);
}
const onset = new Float32Array(n);
for (let i = 1; i < n; i++) onset[i] = Math.max(0, low[i] - low[i - 1]) * 2 + Math.max(0, full[i] - full[i - 1]);
const mean = onset.reduce((s, v) => s + v, 0) / n;
for (let i = 0; i < n; i++) onset[i] = Math.max(0, onset[i] - mean);

// Tempo: autocorrelation of the onset curve between 70 and 180 BPM, weighted toward 120.
let best = { bpm: 0, score: -1 };
for (let bpm = 70; bpm <= 180; bpm += 0.25) {
  const lag = (60 / bpm) * FR, l0 = Math.floor(lag), f = lag - l0;
  let s = 0;
  for (let i = 0; i + l0 + 1 < n; i++) s += onset[i] * (onset[i + l0] * (1 - f) + onset[i + l0 + 1] * f);
  s *= Math.exp(-0.5 * Math.log2(bpm / 120) ** 2);
  if (s > best.score) best = { bpm, score: s };
}
const period = (60 / best.bpm) * FR;

// Phase: the offset whose beat comb collects the most onset energy; then which of 4 beats starts the bar (strongest low end).
let phase = 0, top = -1;
for (let p = 0; p < period; p += 0.5) {
  let s = 0;
  for (let t = p; t < n; t += period) s += onset[Math.round(t)] || 0;
  if (s > top) { top = s; phase = p; }
}
const beats = [];
for (let t = phase; t < n; t += period) beats.push(t / FR);
const bar = [0, 1, 2, 3].map((k) => beats.filter((_, i) => i % 4 === k).reduce((s, b) => s + (low[Math.round(b * FR)] || 0), 0));
const down = bar.indexOf(Math.max(...bar));

// Strongest hits: the largest onsets, at least 2 s apart.
const hits = [...onset.keys()].sort((x, y) => onset[y] - onset[x]).reduce((acc, i) => {
  if (acc.length < 6 && acc.every((j) => Math.abs(j - i) > 2 * FR)) acc.push(i); return acc;
}, []).sort((x, y) => x - y).map((i) => +(from + i / FR).toFixed(2));

const result = {
  file, from, bpm: +best.bpm.toFixed(1), beat: +(60 / best.bpm).toFixed(4), bar: +((4 * 60) / best.bpm).toFixed(3),
  first_beat: +(from + beats[0]).toFixed(3), first_downbeat: +(from + beats[down]).toFixed(3), hits,
};
if (args.includes('--json')) console.log(JSON.stringify(result, null, 1));
else {
  console.log(`${file}: about ${result.bpm} BPM (one beat ${result.beat}s, one bar of 4 ${result.bar}s)`);
  console.log(`first beat ${result.first_beat}s, first downbeat ${result.first_downbeat}s (track time)`);
  console.log(`strongest hits: ${hits.join('s, ')}s`);
  console.log('Half or double tempo is a common miss: if the count feels wrong by ear, use bpm/2 or bpm*2.');
}
