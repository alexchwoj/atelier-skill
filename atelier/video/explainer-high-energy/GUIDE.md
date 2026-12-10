---
name: explainer-high-energy
description: Make a 12–20 second high-energy motion-graphics promo for any product, rendered from code to MP4 with music. Fast beat-locked scene changes, kinetic typography, a shape that carries across every transition, a HUD frame. Use when someone wants a hype reel, teaser, launch sting or showreel-style promo for a product, app or brand.
---

# High-energy explainer

A 12–20 second hype piece that hits like a showreel. Every half-second something lands on the beat, but it never feels like random cuts, because **a shape carries the eye across every transition**: a spark becomes a line, the line floods the screen into the next background, a full stop detaches and becomes the ball the next scene is built around.

You write it as one HTML page that renders any frame from a time value, then render it to MP4 with motion blur, its sound effects and the music the user picked.

## Step 1: Get the brief (one message, then go)

Ask everything in **one** message, then work on your own. Only the product is required; for anything left blank, decide yourself and say what you chose.

1. **Product**: name, and what it does in a few sentences. A website URL is even better.
2. **The one thing** the viewer must remember (e.g. "type an idea, get a live app").
3. **Brand**: colours, fonts, logo file, or "use the website". If none, use the default palette below.
4. **Format**: 16:9 (1920×1080) or 9:16 (1080×1920). Default 16:9.
5. **Length**: default is given below for this style.
6. **Music**: a track from their Epidemic Sound account. Send the search brief from `../kit/MUSIC.md` with this message; if they have no track yet, build on the style's tempo and add it when it arrives. Without a subscription, offer the free route in that file.
7. **Direction** (optional): scenes they want, a tagline, a call to action, anything to avoid.

If they gave a URL, read it (web fetch) for the product's real wording, features, colours and font names before writing anything. Use their real words for UI labels and taglines.

**Never invent facts.** No made-up customer counts, revenue, ratings, testimonials or quotes. Numbers only if the user or the website states them; otherwise use relative bars, progress and placeholder skeleton lines. Example content inside the UI (a prompt, a file name, a project name, prices on a receipt) is fine and should be believable; claims about the product itself (stats, user counts, ratings, offers like "free") are not. Calls to action use only a URL or offer the user or the website gave; with none, end on the name and tagline.

**Logos.** Use a logo only if the user supplies the file or it is their own product and they asked for it. Otherwise write the name as text in the brand font. Third-party logos (integrations) only if supplied; otherwise neutral rounded tiles with the name.

Default length for this style: **15 seconds** (128 BPM, 8 bars). Range 12–20.

## Step 2: Plan the scenes, then build

### The structure (6–8 scenes of 1.5–3 s, on a 120–140 BPM grid)

Pick from these scene types and map the product onto them. Write the beat sheet first (scene, start time on the beat grid, what carries in, what carries out, sound).

1. **Spark open** (dark). Near-black canvas with a faint grid. A tiny accent mark appears, pulses, stretches into a thin horizontal line across the frame with a small mono label (`product / launch — 2026`), wobbles once, then the line **expands vertically into a full-screen flood** of the accent colour. That flood is the next background.
2. **Brand slam.** The product name in a heavy grotesk, all caps, huge, letters revealed by masks on consecutive 1/16 beats, a small mono kicker above (`INTRODUCING — 2026`) and an italic serif line below (what it is, 2–4 words). The weight can morph thin → black. The full stop or a letter's dot **detaches and grows** into the shape that starts the next scene.
3. **Kinetic triplet.** The value proposition as three short words or phrases, **two beats each** (three for a handwritten word, so it can be read), each with its own treatment and its own background, swapped hard on the beat (inside this scene the swaps are the rhythm, so they do not count as cuts): dark on cream; accent on black with the word repeated as an outline pattern filling the frame; white on electric blue inside viewfinder corner brackets with a tiny `1920 × 1080` label; a last word in handwritten script that draws itself on. Each word enters with a fast blur/slide and lands with a slight overshoot.
4. **Signature visual.** One "how did they make that" moment that symbolises the product: a 3D field of cubes rippling from the centre (drawn on canvas with your own perspective projection, coloured by height with the palette), a generative particle flow that condenses into a ring and bursts outward, or a liquid blob morphing between shapes. Pick the one that fits the product's idea (building blocks → cubes, data/AI → particles, flexibility → liquid). The camera tilts or orbits slowly while it plays.
5. **Product micro-moment.** One real interaction from the product as a floating UI card, tilted slightly in 3D with two ghost cards stacked behind it: the cursor flicks a toggle, presses the main button, a progress bar fills in the accent colour with a percentage, the button turns to `Done ✓`, a toast slides in at the top right. Use the product's real labels.
6. **Proof (only if real numbers exist).** A big count-up (`+312%` style, digits blurring while they spin), a donut ring, staggered bars rising with one accent bar, a line drawing over them with a tooltip. No real numbers → skip this scene or show the product's real capabilities as a list that slams in.
7. **Liquid/morph bridge.** The shape from the previous scene collapses to a dot, the dot becomes a ring pulse on dark, which becomes the dot in the logo.
8. **End card** (hold 2 s). Logo or name with the accent dot, italic serif tagline, a tracked mono line typing in letter by letter (the real URL or call to action if given, e.g. `PRODUCT.COM`; otherwise a short line from the brief), a hairline rule.

Not every product needs every scene; 6 strong ones beat 8 weak ones. Keep to **one idea per scene**.

### Rules that make it feel expensive

- **Transitions are objects, not cuts.** Every scene hands over to the next through a shape (flood, wipe by a growing bar, a dot that grows into the next background, a word that zooms through the camera). A hard cut between scenes is allowed only on a downbeat, at most twice.
- **Everything lands on the grid.** Big changes on beats, typography on 1/8 or 1/16 notes. Overshoot slightly (`z` ≈ 0.6–0.7) for impacts, then settle.
- **HUD frame on every scene:** thin corner brackets, `SCENE 02 / 07` top right, a category label bottom left in tiny mono (`KINETIC TYPE`, `PRODUCT`, `DATA`), and a running timecode bottom right with a red dot. Small (12–14 px at 1080p) and about 50% opacity; it should feel like a camera viewfinder.
- **Texture:** a soft radial vignette on every flat background, very subtle film grain (pre-generate a few seeded grain tiles at load and cycle them), and real motion blur.
- **Type:** a heavy grotesk for slams (e.g. Inter Tight 900 or Archivo Black), an italic serif for the human line (Instrument Serif italic), a mono for HUD and captions (JetBrains Mono or Geist Mono). If the brand has fonts, use theirs for the name and keep the mono for the HUD.
- **Default palette:** ink `#0B0B10`, accent `#FF4F1A`, cream `#EDEBE4`, electric blue `#2F47FF`, white. The brand's main colour replaces the accent and its second colour replaces the blue; a one-colour brand uses a deep shade of its colour as the second.
- **Banned:** stock-template looks, glows on everything, emoji, more than 3 colours in one scene (not counting black and white), text smaller than readable at a glance, any scene without motion.

### Sound

**Music** (the user's pick from Epidemic Sound, `../kit/MUSIC.md`): 120–140 BPM, punchy, a kick on every beat, a riser then a drop. Search: "energetic electronic trailer drop", "hype tech house", "driving phonk drop"; no vocals. Measure it with `tempo.mjs` and set the grid and `MUSIC.start` so the drop lands on the brand slam; until the user has a track, build on 128 BPM and ask for that tempo.

**Effects** (`buildAudio`), mixed over the music: a filtered riser into the brand slam and the end card, an impact (low boom + noise burst) on each flood, short tonal blips on each typed word, a whoosh (band-passed noise sweep) on every carried transition, a soft ring-out on the end card.

## Step 3: Build, check, render, deliver

Follow `../kit/PAGE.md`: the page contract, the helpers (`../kit/helpers.js`), the music and sound, the preview player (`../kit/player.js`), and the check, stills, draft, final and delivery steps with `../kit/render.mjs`. For this style the final render uses **8 subframes**: `node <skill-dir>/video/kit/render.mjs demo.html demo.mp4 --fps 60 --sub 8`.
