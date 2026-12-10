// Headless Chrome over the DevTools protocol, for the video tools. No npm packages (Node 22+ for WebSocket).
// Opens pages that follow the seek(t) contract, sets their size, seeks and screenshots them.
// Set CHROME_PATH when Chrome, Chromium or Edge is not in a usual place.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { findChrome } from '../../scripts/chrome.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function fileUrl(file, query = '') {
  return pathToFileURL(path.resolve(file)).href + query;
}

export async function launch() {
  if (typeof WebSocket === 'undefined') throw new Error('Node 22 or later is needed (built-in WebSocket). Run `node --version`.');
  const exe = findChrome();
  if (!exe) throw new Error('No Chrome, Chromium or Edge found. Install one, or set CHROME_PATH to its executable.');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'atelier-video-'));
  const port = 9800 + Math.floor(Math.random() * 400);
  const proc = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--disable-extensions', '--allow-file-access-from-files',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });

  let wsUrl;
  for (let i = 0; i < 80 && !wsUrl; i++) {
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl; } catch { await sleep(150); }
  }
  if (!wsUrl) { proc.kill(); throw new Error(`Chrome (${exe}) did not open its DevTools port.`); }

  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('Could not connect to Chrome.')); });
  let id = 0;
  const pending = new Map(), listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? p.reject(new Error(`${p.method}: ${msg.error.message}`)) : p.resolve(msg.result);
    } else if (msg.method) (listeners.get(msg.sessionId) || []).forEach((fn) => fn(msg));
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const n = ++id; pending.set(n, { resolve, reject, method });
    ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  async function open(url, { width = 1920, height = 1080, transparent = false } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params) => send(method, params, sessionId);
    const errors = [];
    listeners.set(sessionId, [(m) => {
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }]);
    await s('Page.enable'); await s('Runtime.enable');
    const page = {
      errors,
      async eval(expression) {
        const r = await s('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async size(w, h) { await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); },
      async transparent(on) { await s('Emulation.setDefaultBackgroundColorOverride', on ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {}); },
      async shot({ format = 'jpeg', quality = 95 } = {}) {
        const { data } = await s('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality } : {}), fromSurface: true });
        return Buffer.from(data, 'base64');
      },
      async waitFor(expression, ms = 20000) {
        const end = Date.now() + ms;
        while (Date.now() < end) { if (await page.eval(`!!(${expression})`).catch(() => false)) return; await sleep(50); }
        throw new Error(`Timed out waiting for ${expression}.${errors.length ? ' Page errors:\n' + errors.join('\n') : ''}`);
      },
      close: () => send('Target.closeTarget', { targetId }).catch(() => {}),
    };
    await page.size(width, height);
    if (transparent) await page.transparent(true);
    await s('Page.navigate', { url });
    return page;
  }

  async function close() {
    try { ws.close(); } catch { /* already closed */ }
    proc.kill();
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
  }
  return { open, close };
}

// Reads a seek(t) page's size and length. Two page shapes are accepted:
//   explainers:  window.VIDEO = { w, h, duration, alpha? } and window.seek(t)
//   motion-broll clips: window.DURATION, a #stage element, <html class="alpha"> for transparent panels
export const READY = `typeof window.seek === 'function' && (window.VIDEO || window.DURATION)`;
export const INFO = `(() => {
  const st = document.getElementById('stage');
  if (window.VIDEO) return { w: VIDEO.w, h: VIDEO.h, duration: VIDEO.duration, alpha: !!VIDEO.alpha || document.documentElement.classList.contains('alpha') };
  return { w: st ? st.offsetWidth : innerWidth, h: st ? st.offsetHeight : innerHeight, duration: window.DURATION, alpha: document.documentElement.classList.contains('alpha') };
})()`;
// Loads every declared font, including ones only used by scenes hidden at t=0, and names any that failed.
export const FONTS = `(async () => {
  await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
  await document.fonts.ready;
  return [...new Set([...document.fonts].filter((f) => f.status !== 'loaded').map((f) => f.family))];
})()`;
