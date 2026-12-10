#!/usr/bin/env node
// Renders any seek(t) page to video, frame by frame, with motion blur and the page's own soundtrack.
// Used by every video guide (the explainers and motion-broll). Needs Node 22+, ffmpeg and Chrome; no npm installs.
//
//   node render.mjs page.html out.mp4                   final: 60 fps, 4 subframes of motion blur
//   node render.mjs page.html draft.mp4 --fps 30 --sub 1 draft: fast, no motion blur
//   node render.mjs clip.html out/clip.mov --fps 30000/1001   transparent page (alpha) -> ProRes 4444 .mov
//   node render.mjs page.html sheet.png --stills 0.5,1.2,3     contact sheet of stills at those times
//   node render.mjs page.html --check                    load it, report size, length, fonts and errors
//
// Options: --fps 60 (or 30000/1001) · --sub 4 (subframes, 180° shutter) · --workers <cores, max 8>
//          --crf 16 · --cols 3 and --width 960 (stills)
//          --music track.mp3 [--music-start 0] [--music-db -10] [--music-fade-in 0] [--music-fade-out 1.2]: the user's track
//          (from Epidemic Sound, kit/MUSIC.md) under the page's own sound. Without it, the page's
//          window.MUSIC = { src, start, db, fadeIn, fadeOut } is used.
// A page with a soundtrack writes <out> with audio (gain set so the whole mix is about -16 LUFS, the music's own
// quiet and loud parts kept) and <out>_silent.mp4 for a later sound pass.
// The page contract is in kit/PAGE.md: window.VIDEO = {w, h, duration} (or window.DURATION and #stage), window.seek(t),
// optional window.buildAudio(ctx). An alpha page (VIDEO.alpha, or <html class="alpha">) renders with transparency.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { launch, fileUrl, READY, INFO, FONTS } from './browser.mjs';

const USAGE = `usage: node render.mjs <page.html> <out.mp4|out.mov> [--fps 60] [--sub 4] [--workers n] [--crf 16]
                         [--music track.mp3] [--music-start 0] [--music-db -10] [--music-fade-in 0] [--music-fade-out 1.2]
       node render.mjs <page.html> <sheet.png> --stills t1,t2,... [--cols 3] [--width 960]
       node render.mjs <page.html> --check`;

// ---- arguments (the old positional form "page out [fps] [subframes] [workers]" still works)
const argv = process.argv.slice(2);
const opt = { fps: '60', sub: '4', crf: '16', cols: '3', width: '960' };
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '-h' || a === '--help') { console.log(USAGE); process.exit(0); }
  if (a === '--check') opt.check = true;
  else if (a.startsWith('--')) { if (argv[i + 1] === undefined) die(`${a} needs a value\n${USAGE}`); opt[a.slice(2)] = argv[++i]; }
  else pos.push(a);
}
const [html, out, pFps, pSub, pWorkers] = pos;
if (pFps === '--stills') die('Use: node render.mjs page.html sheet.png --stills 0.5,1.2');
if (pFps) opt.fps = pFps; if (pSub) opt.sub = pSub; if (pWorkers) opt.workers = pWorkers;
if (!html || (!out && !opt.check)) die(USAGE);
if (!fs.existsSync(html)) die(`No such page: ${html}`);

function die(msg) { console.error(msg); process.exit(2); }
function parseFps(s) {
  const [n, d = '1'] = String(s).split('/');
  const num = Number(n), den = Number(d);
  if (!(num > 0 && den > 0)) die(`Bad --fps ${s}: use a number like 60 or a fraction like 30000/1001.`);
  return { num, den, value: num / den, str: den === 1 ? String(num) : `${num}/${den}`, times: (k) => (den === 1 ? String(num * k) : `${num * k}/${den}`) };
}
function ffmpeg(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'] });
    p.on('error', () => reject(new Error('ffmpeg not found on the PATH. Install it (winget install ffmpeg, brew install ffmpeg, apt install ffmpeg).')));
    p.on('close', (c) => (c ? reject(new Error(`ffmpeg exited with ${c}`)) : resolve()));
    if (input) Promise.resolve().then(() => input(p)).catch((e) => { p.kill(); reject(e); });
  });
}
if (spawnSync('ffmpeg', ['-version']).error) die('ffmpeg not found on the PATH. Install it (winget install ffmpeg, brew install ffmpeg, apt install ffmpeg).');

const url = fileUrl(html, '?render');
const browser = await launch();
let exitCode = 0;
try {
  // Read the size first, then open every page at exactly that size (pages that measure themselves on load stay correct).
  const probe = await browser.open(url);
  await probe.waitFor(READY);
  const V = await probe.eval(INFO);
  const fontsBad = await probe.eval(FONTS);
  const hasAudio = await probe.eval(`typeof window.buildAudio === 'function'`);
  // window.MUSIC = { src, start, db } on the page (kit/MUSIC.md); the command line wins.
  const pageMusic = await probe.eval(`window.MUSIC && window.MUSIC.src ? window.MUSIC : null`);
  if (pageMusic && !opt.music) {
    opt.music = path.resolve(path.dirname(path.resolve(html)), decodeURI(pageMusic.src));
    if (opt['music-start'] === undefined && pageMusic.start !== undefined) opt['music-start'] = String(pageMusic.start);
    if (opt['music-db'] === undefined && pageMusic.db !== undefined) opt['music-db'] = String(pageMusic.db);
    if (opt['music-fade-in'] === undefined && pageMusic.fadeIn !== undefined) opt['music-fade-in'] = String(pageMusic.fadeIn);
    if (opt['music-fade-out'] === undefined && pageMusic.fadeOut !== undefined) opt['music-fade-out'] = String(pageMusic.fadeOut);
  }
  await probe.close();
  if (!(V.w > 0 && V.h > 0 && V.duration > 0)) throw new Error(`The page reports size ${V.w}x${V.h} and duration ${V.duration}: set window.VIDEO = {w, h, duration}.`);
  if (fontsBad.length) console.warn(`WARNING: fonts did not load (fallback in use): ${fontsBad.join(', ')}. Embed them as base64 @font-face.`);

  async function openPage(forStills = false) {
    const page = await browser.open(url, { width: V.w, height: V.h, transparent: V.alpha && !forStills });
    await page.waitFor(READY);
    await page.eval(FONTS);
    if (V.alpha && forStills) await page.eval(`document.documentElement.style.background = document.body.style.background = '#000'`);
    return page;
  }

  if (opt.check) {
    const page = await openPage(true);
    for (const t of [0, V.duration / 2, V.duration - 1e-3]) await page.eval(`seek(${t})`);
    console.log(`${html}: ${V.w}x${V.h}, ${V.duration}s${V.alpha ? ', transparent' : ''}${hasAudio ? ', sound effects (buildAudio)' : ', no buildAudio'}` +
      `${opt.music ? `, music ${opt.music}${fs.existsSync(opt.music) ? '' : ' (MISSING)'} from ${opt['music-start'] || 0}s` : ', no music'}`);
    if (opt.music && !fs.existsSync(opt.music)) exitCode = 1;
    if (page.errors.length) { console.error('Page errors:\n' + page.errors.join('\n')); exitCode = 1; } else console.log('OK: seek(t) ran at the start, middle and end without errors.');
  } else if (opt.stills) {
    await stills(await openPage(true));
  } else {
    await render();
  }

  async function stills(page) {
    const times = String(opt.stills).split(',').map(Number).filter((t) => Number.isFinite(t));
    if (!times.length) throw new Error('--stills needs times in seconds, e.g. --stills 0.5,1.2,3');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atelier-stills-'));
    try {
      for (let i = 0; i < times.length; i++) {
        await page.eval(`seek(${times[i]})`);
        fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.jpg`), await page.shot({ quality: 92 }));
      }
      const cols = Math.min(Number(opt.cols) || 3, times.length), rows = Math.ceil(times.length / cols);
      const w = Math.min(Number(opt.width) || 960, V.w);
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
      await ffmpeg(['-framerate', '1', '-i', path.join(dir, '%03d.jpg'), '-vf', `scale=${w}:-1,tile=${cols}x${rows}:padding=6:color=gray`, '-frames:v', '1', out]);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    console.log(`stills -> ${out}  (${times.join(', ')} s, left to right, top to bottom)`);
    if (page.errors.length) { console.error('Page errors:\n' + page.errors.join('\n')); exitCode = 1; }
  }

  async function render() {
    const F = parseFps(opt.fps);
    const sub = Math.max(1, Math.round(Number(opt.sub) || 1));
    const workers = Math.max(1, Math.round(Number(opt.workers) || Math.min(8, os.cpus().length)));
    const N = Math.round(V.duration * F.value);
    const ext = path.extname(out).toLowerCase();
    if (V.alpha && ext !== '.mov') throw new Error('This page is transparent: write it to a .mov (ProRes 4444 with alpha).');
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    const base = out.slice(0, out.length - ext.length);
    if (opt.music && !fs.existsSync(opt.music)) throw new Error(`No such music file: ${opt.music}`);
    const withAudio = hasAudio || !!opt.music;
    if (opt.music && V.alpha) throw new Error('A transparent clip carries no audio: drop --music and mix the music in the editor.');
    const videoOut = withAudio && !V.alpha ? `${base}_silent${ext}` : out;
    const enc = V.alpha
      ? ['-c:v', 'prores_ks', '-profile:v', '4', '-pix_fmt', 'yuva444p10le', '-vendor', 'apl0']
      : ['-c:v', 'libx264', '-crf', String(opt.crf), '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
    const blend = sub > 1 ? `tmix=frames=${sub},select='eq(mod(n\\,${sub})\\,${sub - 1})',setpts=N/(${F.str})/TB` : '';
    const vf = [V.alpha ? 'format=gbrap' : '', blend].filter(Boolean).join(',');
    // 180-degree shutter: the subframes of frame f are spread over half a frame, centred on f.
    const timeOf = (f, k) => Math.min(V.duration, Math.max(0, (f + (sub > 1 ? ((k + 0.5) / sub - 0.5) * 0.5 : 0)) / F.value));

    console.log(`${html}: ${V.w}x${V.h}, ${V.duration}s, ${N} frames at ${F.str} fps x ${sub} subframes, ${workers} workers${V.alpha ? ', alpha' : ''}`);
    const t0 = Date.now(); let done = 0, lastLog = 0;
    const per = Math.ceil(N / workers), segs = [], errors = [];
    try {
      await Promise.all(Array.from({ length: workers }, async (_, w) => {
        const a = w * per, b = Math.min(N, a + per); if (a >= b) return;
        const seg = `${base}_seg${w}${ext}`; segs[w] = seg;
        const page = await openPage();
        await ffmpeg(['-f', 'image2pipe', '-framerate', F.times(sub), '-i', '-', ...(vf ? ['-vf', vf] : []), '-r', F.str, ...enc, seg], async (ff) => {
          let dead = false;
          const closed = new Promise((r) => ff.on('close', () => { dead = true; r(); }));
          ff.stdin.on('error', () => { dead = true; });
          for (let f = a; f < b && !dead; f++) {
            for (let k = 0; k < sub && !dead; k++) {
              await page.eval(`seek(${timeOf(f, k)})`);
              const buf = await page.shot(V.alpha ? { format: 'png' } : { quality: 95 });
              if (!ff.stdin.write(buf)) await Promise.race([new Promise((r) => ff.stdin.once('drain', r)), closed]);
            }
            done++;
            if (Date.now() - lastLog > 1000) {
              lastLog = Date.now();
              const s = (Date.now() - t0) / 1000, eta = (s / done) * (N - done);
              process.stdout.write(`\r${done}/${N} frames  ${s.toFixed(0)}s elapsed, about ${eta.toFixed(0)}s left   `);
            }
          }
          ff.stdin.end();
        });
        errors.push(...page.errors);
        await page.close();
      }));
      const list = `${base}_segs.txt`;
      fs.writeFileSync(list, segs.filter(Boolean).map((s) => `file '${path.resolve(s).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
      try { await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', videoOut]); } finally { fs.rmSync(list, { force: true }); }
    } finally { segs.filter(Boolean).forEach((s) => fs.rmSync(s, { force: true })); }
    console.log(`\nvideo -> ${videoOut}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`);

    if (withAudio && !V.alpha) await mixAudio(videoOut, base, errors);
    if (errors.length) { console.error('Page errors while rendering:\n' + [...new Set(errors)].join('\n')); exitCode = 1; }
  }

  // The page's own sound effects (window.buildAudio) and/or a music file (--music: a track the user licensed, e.g. from
  // Epidemic Sound), mixed and normalised to about -16 LUFS.
  async function mixAudio(videoOut, base, errors) {
    const inputs = ['-i', videoOut], chains = [];
    let pcm;
    if (hasAudio) {
      const page = await openPage();
      const n = await page.eval(`(async () => {
        const sr = 48000, ctx = new OfflineAudioContext(2, Math.ceil(sr * VIDEO.duration), sr);
        await window.buildAudio(ctx);
        const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(b.numberOfChannels > 1 ? 1 : 0);
        const i16 = new Int16Array(L.length * 2);
        for (let i = 0; i < L.length; i++) { i16[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; i16[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
        window.__pcm = new Uint8Array(i16.buffer);
        return window.__pcm.length;
      })()`);
      const chunks = [];
      for (let i = 0; i < n; i += 3 << 20) {   // 3 MB at a time keeps DevTools messages small
        chunks.push(Buffer.from(await page.eval(`(() => { const u = window.__pcm.subarray(${i}, ${i + (3 << 20)}); let s = ''; for (let j = 0; j < u.length; j += 0x8000) s += String.fromCharCode.apply(null, u.subarray(j, j + 0x8000)); return btoa(s); })()`), 'base64'));
      }
      errors.push(...page.errors);
      await page.close();
      pcm = `${base}.pcm`; fs.writeFileSync(pcm, Buffer.concat(chunks));
      inputs.push('-f', 's16le', '-ar', '48000', '-ac', '2', '-i', pcm);
      chains.push(`[${chains.length + 1}:a]anull[s${chains.length}]`);
    }
    if (opt.music) {
      // Music sits about 10 dB under the page's effects; alone, it plays at its own level. It can fade in from the first
      // frame (fadeIn) and fades out over the last fadeOut seconds (1.2 by default).
      const start = Number(opt['music-start'] || 0), db = Number(opt['music-db'] ?? (hasAudio ? -10 : 0));
      const fin = Number(opt['music-fade-in'] || 0), fout = Number(opt['music-fade-out'] ?? 1.2);
      inputs.push('-i', opt.music);
      chains.push(`[${chains.length + 1}:a]atrim=start=${start},asetpts=PTS-STARTPTS,aresample=48000,volume=${db}dB` +
        (fin > 0 ? `,afade=t=in:st=0:d=${fin}` : '') +
        (fout > 0 ? `,afade=t=out:st=${Math.max(0, V.duration - fout).toFixed(3)}:d=${fout}` : '') + `[s${chains.length}]`);
    }
    const ins = chains.map((_, i) => `[s${i}]`).join('');
    const mix = `${chains.join(';')};${ins}${chains.length > 1 ? `amix=inputs=${chains.length}:normalize=0:duration=longest,` : 'anull,'}`;
    // Two passes: measure the mix, then one linear gain to -16 LUFS. A one-pass loudnorm compresses, which lifts a
    // quiet intro to the level of the drop.
    const meas = spawnSync('ffmpeg', ['-v', 'info', '-hide_banner', ...inputs, '-filter_complex', `${mix}loudnorm=I=-16:TP=-1.5:LRA=20:print_format=json[a]`,
      '-map', '[a]', '-t', V.duration.toFixed(3), '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const j = JSON.parse((meas.stderr.match(/\{[^{}]*"input_i"[^{}]*\}/) || ['{}'])[0]);
    const graph = j.input_i ? `${mix}loudnorm=I=-16:TP=-1.5:LRA=20:linear=true:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}[a]`
      : `${mix}loudnorm=I=-16:TP=-1.5:LRA=11[a]`;
    try {
      await ffmpeg([...inputs, '-filter_complex', graph, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
        '-t', V.duration.toFixed(3), out]);
    } finally { if (pcm) fs.rmSync(pcm, { force: true }); }
    console.log(`with audio -> ${out}  (silent copy for a sound pass: ${videoOut})`);
  }
} catch (e) {
  console.error(`\n${e.message}`);
  exitCode = 1;
} finally {
  await browser.close();
}
process.exit(exitCode);
