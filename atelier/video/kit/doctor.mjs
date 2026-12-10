#!/usr/bin/env node
// Checks what the video guides need on this machine and says how to fix what is missing.
//   node doctor.mjs                     everything
//   node doctor.mjs render              explainers and motion-broll: Node 22+, ffmpeg (with ProRes for transparent clips), Chrome
//   node doctor.mjs sound | separate    also Python 3.10+ (the sound pass and object separation)

import { spawnSync } from 'node:child_process';
import { findChrome } from '../../scripts/chrome.mjs';

const want = process.argv[2] || 'all';
const win = process.platform === 'win32', mac = process.platform === 'darwin';
const has = (cmd, args = ['-version']) => { const r = spawnSync(cmd, args, { encoding: 'utf8' }); return r.error || r.status ? null : (r.stdout || r.stderr); };
const rows = [];
const check = (ok, name, detail, fix) => rows.push({ ok, name, detail, fix });

const major = Number(process.versions.node.split('.')[0]);
check(major >= 22, 'Node 22+', `found ${process.versions.node}`, 'Install Node 22 or later from nodejs.org.');

const ff = has('ffmpeg');
const ffFix = win ? 'winget install Gyan.FFmpeg' : mac ? 'brew install ffmpeg' : 'sudo apt install ffmpeg';
check(!!ff, 'ffmpeg', ff ? ff.split('\n')[0].slice(0, 60) : 'not on the PATH', ffFix);
check(!!has('ffprobe'), 'ffprobe', has('ffprobe') ? 'found' : 'not on the PATH', ffFix);
if (ff) {
  const enc = has('ffmpeg', ['-hide_banner', '-encoders']) || '';
  check(enc.includes('prores_ks'), 'ProRes encoder', enc.includes('prores_ks') ? 'prores_ks' : 'missing: transparent panel clips (.mov) will fail', 'Install a full ffmpeg build.');
}
const chrome = findChrome();
check(!!chrome, 'Chrome, Chromium or Edge', chrome || 'not found', 'Install Chrome, or set CHROME_PATH to the browser executable.');

if (['all', 'sound', 'separate'].includes(want)) {
  // Windows ships a python3 alias that only opens the Store, so try the py launcher and python first there.
  const cands = win ? [['py', ['-3']], ['python', []], ['python3', []]] : [['python3', []], ['python', []]];
  let py = null;
  for (const [cmd, pre] of cands) {
    const v = has(cmd, [...pre, '-c', 'import sys; print("%d.%d" % sys.version_info[:2])']);
    if (v && Number(v.trim().split('.')[1]) >= 10 && v.trim().startsWith('3.')) { py = { cmd: [cmd, ...pre].join(' '), v: v.trim() }; break; }
  }
  check(!!py, 'Python 3.10+', py ? `${py.cmd} (${py.v})` : 'not found', win ? 'winget install Python.Python.3.12' : mac ? 'brew install python' : 'sudo apt install python3 python3-venv');
  if (py) console.log(`Python command for the guides on this machine: ${py.cmd}` +
    `\n  venv python: ${win ? '<venv>\\Scripts\\python' : '<venv>/bin/python'}`);
}

for (const r of rows) console.log(`${r.ok ? 'ok  ' : 'MISS'}  ${r.name.padEnd(26)} ${r.detail}${r.ok ? '' : `\n      fix: ${r.fix}`}`);
process.exit(rows.every((r) => r.ok) ? 0 : 1);
