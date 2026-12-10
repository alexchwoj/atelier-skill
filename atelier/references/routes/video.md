# Video route

Motion-graphics video rendered to a file (MP4 or MOV): product demos, promos, one-take explainers, B-roll for a talking-head video, a sound pass, and separating a subject from its background. Each job has its own guide in `<skill-dir>/video/<guide>/GUIDE.md`. Open the one that fits and follow it exactly, from its brief to its hand-back; it replaces the web flow of `SKILL.md` (the inspiration pass, `compose.mjs`, the page checks and the Baseline do not apply to a rendered video).

Inside a guide, "this skill", "this skill folder" and `$SKILL` mean that guide's folder, `<skill-dir>/video/<guide>/`, and `$KIT` or `../kit` means `<skill-dir>/video/kit/`. Paths a guide gives relative to itself (`scripts/…`, `engine/…`, `sfx/…`, `reference/…`, `examples/…`) resolve there too.

| The request | Guide |
| --- | --- |
| A calm 45 to 90 s product demo, launch video, feature walkthrough or "how it works" video: the product's own UI rebuilt and filmed up close while it is used | `video/explainer-default/GUIDE.md` |
| A 10 to 30 s one-take story: one hero element travels through the product's workflow and the camera follows it, then pulls out; a loopable product animation | `video/explainer-engaging/GUIDE.md` |
| A 12 to 20 s hype reel, teaser, launch sting or showreel-style promo: beat-locked cuts, kinetic type, one shape carried across every transition | `video/explainer-high-energy/GUIDE.md` |
| Motion graphics, B-roll, animated cutaways or overlays for a talking-head video and its transcript, timed to the speaker's words | `video/motion-broll/GUIDE.md` |
| Sound effects, sound design or music for a motion-graphics video, or a video that "sounds like cheap beeps" | `video/sound-effects/GUIDE.md` |
| Separate, isolate, cut out or rotoscope a person, product or hand in a video | `video/object-separation/GUIDE.md` |

**Choosing among the explainers.** The user's words decide: "demo", "walkthrough", "how it works" is the default; "story", "one take", "follow", "loop" is engaging; "hype", "teaser", "sting", "promo", "trailer" is high energy. With no signal, a product video under 30 s is engaging and a longer one is the default. Ask once only when two fit equally.

## The shared kit (`video/kit/`)

| File | Use |
| --- | --- |
| `doctor.mjs` | checks the machine first: `node doctor.mjs render` (Node 22+, ffmpeg with ProRes, Chrome) or `sound` / `separate` (also Python 3.10+, and the command that runs it here) |
| `render.mjs` | any `seek(t)` page to MP4 (or transparent ProRes MOV) with motion blur, its effects and its music; `--stills` contact sheets; `--check` |
| `browser.mjs` | headless Chrome over DevTools for `render.mjs`; no npm installs |
| `PAGE.md`, `helpers.js`, `player.js` | the page contract, the timing helpers and the preview player shared by the explainers |
| `MUSIC.md`, `tempo.mjs` | music from Epidemic Sound: the search brief per style, and the tempo, downbeat and hits of the track the user picked |

The explainers and motion-broll are Node only. Python is needed only for the sound pass (librosa) and object separation (SAM 2), each in a virtual environment in the user's project.

**Music** is always the user's pick from Epidemic Sound: write the search brief from `kit/MUSIC.md`, never compose or synthesise a soundtrack. Sound effects are still made (the explainers' `buildAudio`) or placed from the bundled CC0 library (`sound-effects`).

**Chaining.** A finished explainer or B-roll set can go to `sound-effects` when the user wants recorded effects or a measured mix: give it the `_silent.mp4`, and `--music-start` when the video was built on the track's beat. `object-separation` hands its masks to whatever comes next without running again.

**From the rest of Atelier.** A web intro, animated logo or Lottie that lives on a page stays on `commands/animate.md` Mode 4. When the user wants that piece as a video file, or a product intro meant to be watched rather than used, build it here instead. A Studio run can end with a video: the brand kit (palette, type, logo) becomes the guide's brand input.
