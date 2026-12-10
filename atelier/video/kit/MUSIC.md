# Music: what to look for on Epidemic Sound

Music for every video guide comes from **Epidemic Sound**, picked by the user. You don't compose or synthesise the music: you write the search, the user downloads the track, and you build the video on its beat. Sound effects are still yours (`window.buildAudio`, or the `sound-effects` pass).

Epidemic Sound needs the user's own subscription and login, so you never download from it yourself. Give them the search, they send back the file.

## 1. Write the search brief

Send it with the brief or the beat sheet, as one short block the user can act on in two minutes. Fill it from the style's table below and the product's tone:

```
Epidemic Sound — music for <product> (<length> s, <format>)
Search:   "<query 1>"   ·   "<query 2>"   ·   "<query 3>"
Filters:  BPM <min>–<max> · no vocals (Vocals: off) · length ≥ <video length + 10> s
Moods:    <2–3 Epidemic moods>       Genres: <1–2 genres>
Listen for: <what the track must do: a build at ~1/3, a drop for the logo, a clean ending, nothing busy in the mids>
Send me: the track file (MP3 or WAV), its name and artist, and, if there's a stems download, the stems too.
```

- **Three queries**, from specific to broad. Epidemic's search reads moods and plain descriptions well ("uplifting minimal tech", "playful plucky electronic"); genre names alone return too much.
- **BPM range** from the beat grid: give the grid's own tempo ±4. When the user already picked a track, skip this and measure it (step 2).
- **No vocals** for anything with on-screen text; words in the song fight words on screen.
- **Length** at least 10 s longer than the video so there is room to choose where it starts.
- Tell them about **"Find similar"** on a track that is close but not right, and the **stems** download (drums, bass, melody): a track without its melody stem sits well under a voiceover.

## 2. Build on the track

1. Save it into the project, e.g. `music/track.mp3` (never into the skill folder).
2. Measure it: `node <skill-dir>/video/kit/tempo.mjs music/track.mp3`. It prints the BPM, the first downbeat and the strongest hits. Half or double tempo is a common miss; count along if the number seems off.
3. Choose where the music starts (`start`, seconds into the track) so a strong section lines up with the video: usually the first downbeat, or a later bar so the drop lands on the logo or the brand moment. `--from <s>` re-reads the grid from there.
4. Set the page's beat grid to the track: `beat = 60 / bpm`, and every big change at `downbeatTime − start + n × beat`. The beat sheet's times come from this grid.
5. Declare it on the page so the preview plays it and the renderer mixes it:

```js
window.MUSIC = { src: 'music/track.mp3', start: 12.34, db: -10 };   // src relative to the page; db = level under the effects
```

`render.mjs` lays the track under the page's own sound (`buildAudio`), fades it in over `fadeIn` seconds if set (always set it when `start` is mid-song, or the music enters at full level), fades it out over the last `fadeOut` seconds (1.2 by default), and brings the whole mix to about −16 LUFS with one gain, so the track's quiet intro stays quiet and its drop still hits. `--music <file> --music-start <s> --music-db <dB> --music-fade-in <s> --music-fade-out <s>` on the command line overrides `window.MUSIC`.

**Time the video to the track's sections, not only its beat.** Find the intro, the build, the drop and where the drop ends (`tempo.mjs` lists the strongest hits; a per-beat energy read shows where the bass leaves and returns). Put the calm part of the story on the intro, the reveal on the drop, and keep showing things until the drop ends; land the logo on that ending, not in the middle of the drop.

**No track yet?** Don't wait. Build on the style's default tempo, ship the draft with effects only, and give the user the search with that exact BPM so whatever they pick fits the grid; then measure it and nudge `start`.

## Searches by style

| Video | Queries | BPM | Moods / genres | Listen for |
|---|---|---|---|---|
| Product demo (`explainer-default`) | "uplifting minimal tech", "light corporate electronic", "positive piano pluck" | 100–112 | Hopeful, Laid back · Electronica, Corporate | a calm open, light drums entering after ~5 s, a lift into the last 15 s, a clean ending (not a fade) |
| One-take story (`explainer-engaging`) | "playful minimal groove", "quirky plucky electronic", "light marimba beat" | 108–120 | Playful, Quirky · Electronica, Pop | a tight, sparse groove with space for the hero's own pitched contact sounds; loops cleanly |
| Hype promo (`explainer-high-energy`) | "energetic electronic trailer drop", "hype tech house", "driving phonk drop" | 122–140 | Epic, Energetic · Electronica, Trap, House | a riser then a drop to land the brand slam; punchy kick on every beat; a hard ending or a ring-out |
| B-roll under a voice (`motion-broll`, `sound-effects`) | "minimal lo-fi background", "soft ambient tech", "calm documentary electronic" | 80–100 | Dreamy, Laid back · Lo-fi, Ambient | low energy, nothing in the voice range (use the stems without melody), no big drops |
| Teaser or tension | "dark cinematic pulse", "suspense tech build" | 90–120 | Suspense, Mysterious · Cinematic | a slow build and one hit for the reveal |

## Licence

An Epidemic Sound track is cleared for the channels and the period of the user's subscription; a personal plan covers their own channels, and work made for a client or for paid ads usually needs a business plan. Ask which plan they have and where the video will be published, and say so in the hand-back. If a platform flags the track, the user clears it from their Epidemic account (connected channels are whitelisted). Record the track, artist and "Epidemic Sound" in the hand-back and in `CREDITS.txt` when the sound pass runs (`--music-source`, `--music-license "Epidemic Sound subscription"`).

**No subscription?** Say so plainly and offer the free route instead: a Mixkit track (Mixkit Stock Music Free License: fine for YouTube, social and online ads; not for TV, radio, games or Content ID), or the YouTube Audio Library for a YouTube-only video. The same search brief works on both.
