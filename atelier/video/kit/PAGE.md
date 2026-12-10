# Building, checking and rendering a video page

Shared by the three explainer guides. `$KIT` is this folder, `<skill-dir>/video/kit/`. Check the machine once with `node $KIT/doctor.mjs render` (Node 22+, ffmpeg, Chrome; nothing to install with npm).

## How the page must be built

One self-contained HTML file (inline CSS and JS; images only if the user supplied them). Draw with DOM + CSS transforms, SVG, or one full-screen canvas, whatever fits.

**The page contract**
- `window.VIDEO = {w, h, duration}` and `window.seek(t)`, a **pure function of time**: it sets every element for time `t` (seconds). No CSS transitions or animations, no `setTimeout`, no state carried from the previous frame. Any frame must render correctly on its own, in any order. Measuring layout inside `seek` (e.g. `offsetLeft`, `measureText`) is fine; it is deterministic.
- Randomness (grain, particles, noise in audio) comes from a seeded generator, never `Math.random`.
- Anything that needs a history (a camera that lags behind a moving object, a simulation) is **baked once at load**: step it from 0 to `duration` at 1/240 s, store the values, and have `seek` read them back with interpolation. For loops, start the simulation from the state the loop begins in (see the style's seam rule).
- **Loops:** `seek(t)` uses `t % duration`; effects that straddle the seam (a landing squash, a sound tail) are drawn or mixed at both ends.
- With `?render` in the URL: no controls, no preview scaling, no playback loop; the stage is exactly `w × h` at the top-left. Without it: the stage is scaled with CSS to fit the window and the preview controls are shown.
- **Fonts: embed them.** Download the woff2 files (Google Fonts or the brand's) and inline them as base64 `@font-face`, so the render never falls back silently. For a weight morph, use a variable font with a range (`wght@100..900`).
- **Layers:** give scene layers transparent backgrounds and let one stage background behind them provide the base colour, so a later layer never hides an earlier one by accident. Absolutely positioned text gets `white-space: nowrap`.
- **Speed:** large CSS `filter: blur()` and big blurred gradients are very slow to screenshot. Draw gradients and glows on a canvas once at load (or as an image) and move that.
- **Transparent output** (an overlay for an editor): `VIDEO.alpha = true`, no stage background; it renders to a ProRes 4444 `.mov`.

**Helpers.** Paste `$KIT/helpers.js` into the page and build everything on it: `spring`, `track` (a value springing to many targets), `kf` (eased keyframes, best for cameras), `clamp`, `ease`, `lerp`, `seg` (progress through a span) and `rng` (seeded random).

- Typing: the visible string is `full.slice(0, n(t))` with a caret blinking from `t`. Count-ups: format `lerp(a, b, ease(seg(t, …)))`.
- A **camera** is a wrapper element with `transform: translate() scale() rotate()` driven by `kf` or `track`.

## Sound

**Music is the user's pick from Epidemic Sound, never synthesised.** Follow `$KIT/MUSIC.md`: send the search brief for this style, build the beat grid on the style's default tempo (or on the chosen track, measured with `$KIT/tempo.mjs`), and declare the track on the page:

```js
window.MUSIC = { src: 'music/track.mp3', start: 12.34, db: -10, fadeIn: 2 };   // start = seconds into the track; db = level under the effects;
// fadeIn / fadeOut (default 1.2) in seconds. Start mid-song? Fade it in, or it enters at full level.
```

**Sound effects are yours:** `window.buildAudio(ctx)` schedules every effect from time 0 on whatever `AudioContext` or `OfflineAudioContext` it is given, using the same timeline numbers as the visuals. Synthesise them with oscillators, filtered noise (from a seeded buffer) and envelopes, each on its visual moment. For real recorded effects instead, leave `buildAudio` out and run the `sound-effects` guide on the rendered `_silent.mp4`.

**Preview playback:** paste `$KIT/player.js`. It renders the effects once on the first play, plays the music alongside, lets the audio clock drive `seek`, and stays off under `?render`. Wire the page's controls to `play()`, `pause()` and `scrub(t)`.

Put the beat sheet as a comment at the top of the script: one row per moment with its time, what happens, and which sound.

## Check, render, deliver

`$KIT/render.mjs` turns the page into video: one Chrome tab per worker, every frame seeked and captured, subframes blended for motion blur, the effects rendered offline and mixed with the music.

1. **Check.** `node $KIT/render.mjs demo.html --check`: size, length, sound and music found, and `seek` run at the start, middle and end without errors.
2. **Stills.** `node $KIT/render.mjs demo.html check.png --stills 0.5,1.2,…` with one time per row of the beat sheet (the sheet is at readable size, 3 per row; `--cols`, `--width` change it). Look at it. Fix anything clipped, overlapping, unreadable, off-brand, badly framed or empty. Check again.
3. **Draft.** `node $KIT/render.mjs demo.html draft.mp4 --fps 30 --sub 1` (fast: 30 fps, no motion blur, one worker per core up to 8; `--workers n` to change it). This is the **review copy**: send it to the user with the HTML and ask for changes before the final.
4. **Final.** `node $KIT/render.mjs demo.html demo.mp4 --fps 60 --sub <the guide's subframes>`. Motion blur multiplies render time by the subframe count; a 60 s final can take 20–60 minutes on a laptop, so say so before starting. It writes `demo.mp4` (audio normalised to about −16 LUFS) and `demo_silent.mp4` (picture only, for a later sound pass). The progress line shows the time left.
5. **Deliver** the HTML (they can scrub it live), the MP4s, and a short note: the beat sheet, the music (track, artist, where it starts, the licence the user's plan gives), what is placeholder, and what to change for a second version. Offer one alternative direction in a sentence.
