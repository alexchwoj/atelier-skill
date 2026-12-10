#!/usr/bin/env node
// SRT or VTT -> estimated word timestamps, one cue per line: "12.40:word 12.71:next ...".
// Each cue is spread across its characters, so times are about ±0.2 s. Real word times from the audio
// (faster-whisper) are better when the user can install it.
//   node words.mjs transcript.srt > motion/work/words.txt

import fs from 'node:fs';

const file = process.argv[2];
if (!file || file === '--help' || file === '-h') { console.log('usage: node words.mjs transcript.srt|transcript.vtt > words.txt'); process.exit(file ? 0 : 2); }
if (!fs.existsSync(file)) { console.error(`words.mjs: no such file ${file}`); process.exit(2); }

// SRT hh:mm:ss,mmm or VTT [hh:]mm:ss.mmm
const ts = (x) => x.trim().replace(',', '.').split(':').reverse().reduce((s, v, i) => s + Number(v) * 60 ** i, 0);
const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
let cues = 0;
for (const block of text.split(/\n\s*\n/)) {
  const lines = block.trim().split('\n');
  const i = lines.slice(0, 2).findIndex((l) => l.includes('-->'));   // SRT has an index line first, VTT may not
  if (i < 0) continue;                                                 // WEBVTT header, NOTE and STYLE blocks
  const [a, b] = lines[i].split('-->').map((x) => ts(x.trim().split(/\s+/)[0]));   // drop VTT cue settings
  const words = lines.slice(i + 1).join(' ').replace(/<[^>]*>/g, '').split(/\s+/).filter(Boolean);   // strip <i>, <c>, <00:00:01.500>
  if (!words.length) continue;
  const n = words.reduce((s, w) => s + w.length + 1, 0);
  let c = 0;
  console.log(words.map((w) => { const t = a + ((b - a) * c) / n; c += w.length + 1; return `${t.toFixed(2)}:${w}`; }).join(' '));
  cues++;
}
if (!cues) { console.error(`words.mjs: no cues found in ${file} (expected SRT or VTT)`); process.exit(1); }
