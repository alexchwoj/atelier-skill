// Preview playback for a seek(t) page. Paste it into the page (it runs only without ?render).
// The audio clock drives seek(), so picture and sound stay together. On the first play the page's sound effects
// (window.buildAudio) are rendered once into a buffer; the music file (window.MUSIC) plays alongside from its start.
// Wire your controls to play(), pause() and scrub(t).
let buf, ac, fx, startAt = 0, offset = 0, playing = false;
const music = window.MUSIC && window.MUSIC.src ? new Audio(window.MUSIC.src) : null;
if (music) music.preload = 'auto';
// the music's level at time t: its db, with the fade-in and fade-out the renderer applies
function musicGain(t) {
  const M = window.MUSIC, fin = M.fadeIn || 0, fout = M.fadeOut ?? 1.2;
  return Math.min(1, 10 ** ((M.db ?? 0) / 20)) * (fin ? Math.min(1, t / fin) : 1) * (fout ? Math.min(1, (VIDEO.duration - t) / fout) : 1);
}
async function play() {
  ac ??= new AudioContext();
  if (window.buildAudio && !buf) {
    const off = new OfflineAudioContext(2, Math.ceil(48000 * VIDEO.duration), 48000);
    await buildAudio(off); buf = await off.startRendering();
  }
  const at = offset % VIDEO.duration;
  if (buf) { fx = ac.createBufferSource(); fx.buffer = buf; fx.connect(ac.destination); fx.start(0, at); }
  if (music) { music.currentTime = (window.MUSIC.start || 0) + at; music.play(); }
  startAt = ac.currentTime; playing = true;
}
function pause() {
  if (!playing) return;
  offset += ac.currentTime - startAt; fx?.stop(); music?.pause(); playing = false;
}
function scrub(t) { const was = playing; pause(); offset = t; if (was) play(); }
function now() { return playing ? offset + ac.currentTime - startAt : offset; }
// Never under ?render: the renderer seeks frame by frame, and a running loop would overwrite its frames.
if (!location.search.includes('render')) (function loop() {
  if (playing && now() >= VIDEO.duration) { pause(); offset = 0; play(); }   // loop the preview
  if (music) music.volume = Math.max(0, musicGain(now() % VIDEO.duration));
  seek(now() % VIDEO.duration);
  requestAnimationFrame(loop);
})();
