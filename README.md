# CREEKS

Browser vocal stack for stage: soft scale Autotune, a tonic-root voice, and quiet auto-harmonies that follow the note you sing. Harmonies are pitch-shifted copies of the mic. The page does not open a MIDI port or draw a keyboard.

Inspired by the public description of Chris Messina / Justin Vernon’s *715 – CRΣΣKS* path — one tuned voice with ghosted doubles, not a vocoder, and not Antares/Eventide.

## Live

**https://the-adub-squeeze.github.io/creeks/**

Repo: https://github.com/the-adub-squeeze/creeks

## Run locally

```bash
npm install
npm run dev
```

The dev server binds `0.0.0.0:4173`. Vite `base` defaults to `/creeks/`, so open [http://localhost:4173/creeks/](http://localhost:4173/creeks/). A request to `http://localhost:4173/` will not load the app.

`npm run build` typechecks with `tsc -b`, then writes `dist/`. `npm run preview` serves that build on port 4173.

Set `VITE_BASE=/` when you need assets at the site root (a user-site Pages URL or a custom domain). The default, and the GitHub Actions build, is `/creeks/`.

## Stage use

1. Optional: **715 CRΣΣKS preset** — C# major, full retune, tonic level 0.45, Acapella stack at 0.22.
2. **Enable mic & start**. `getUserMedia` only succeeds in a secure context (`https` or `localhost`).
3. Sing on wired headphones or IEMs. Route the browser output to FOH if the room would otherwise hear the monitors.
4. Leave **Auto-harmonies** low when you want Autotune air. Choir and Sparse are wider stacks; raise the slider only when you want them present.

The mic constraint is mono with echo cancellation, noise suppression, and automatic gain control turned off, so pitch detection hears the voice. Chrome and Edge are the browsers the in-app notes call out.

The latency figure is `AudioContext.baseLatency + outputLatency + 35 ms`. It is a budget, not a loopback measurement. The UI marks it under 45 ms, under 70 ms, and 70 ms or above. Close other tabs and prefer USB audio over Bluetooth when the number is high.

## Signal path

`CreeksEngine` in `src/lib/engine.ts` builds this graph after the mic starts. `AudioContext` uses `latencyHint: "interactive"`.

```
mic → input
        ├─ dry gain → master → speakers
        ├─ SoundTouch (scale snap) → tuned gain → master
        ├─ SoundTouch (tonic root) → tonic gain → master
        ├─ SoundTouch ×4 (auto-harmony) → per-voice gains → master
        └─ analyser (pitch only; not in the mix)
```

Pitch is [pitchy](https://github.com/ianprime0509/pitchy) (McLeod) on a 2048-sample analyser. The detector clarity threshold is 0.85 and its floor is −45 dB. The engine accepts a note only when clarity is above 0.85 and the frequency is between 60 Hz and 1200 Hz. Pitch shift is [SoundTouchJS](https://github.com/cutterbl/SoundTouchJS) (MPL-2.0), clamped to ±12 semitones.

SoundTouch is imported statically, and `vite.config.ts` strips leading dots from chunk filenames. GitHub Pages does not serve a file whose name starts with `.` (a previous `.dist-*.js` chunk 404ed).

### Tuned voice

`snapToScale` (`src/lib/music.ts`) picks the nearest scale degree. **Retune amount** is the fraction of that interval that is applied (`0` leaves the pitch alone, `1` snaps fully). **Tuned** is this voice’s output level. **Retune speed** is the smoothing step each animation frame (slider 0.05–0.55; the engine clamps to 0.05–0.6). Higher is snappier.

### Tonic voice

The target is the scale root nearest the sung pitch. The engine tries five candidates: `round(pitch / 12) * 12 + root`, plus and minus one and two octaves. The shift is the full interval. **Tonic snap** is that voice’s output level. `0` mutes it; it does not soften the snap.

### Auto-harmony

With the checkbox on, four voices are built from the *corrected* pitch plus a voicing, then each target is snapped onto the active scale (`autoHarmonyNotes`). A voice sounds only while clarity stays at or above 0.8. Its gain is `harmony × (0.55 − index × 0.1)`, and index follows the voicing list, so the first offset is the loudest ghost and the last is the quietest.

| Stack | Offsets from the corrected note (semitones) |
| --- | --- |
| Acapella | −12, −3, +3, +5 |
| Choir | −5, −3, +3, +7 |
| Sparse | −12, −7, +7, +12 |

`snapToScale` then moves each target onto a scale degree, so the interval you hear can differ from the table.

Scales: Major, Minor, Dorian, Mixolydian, Pentatonic, Chromatic. Root is a pitch class, C = 0 through B = 11.

The React controls overwrite the engine’s field defaults on mount. What you see on first load is dry 0.40, tuned 0.85, tonic 0.40, auto-harmonies 0.28, retune amount 0.95, retune speed 0.38, root C#, Major, auto-harmony on, stack Acapella.

The **715 CRΣΣKS preset** sets root C#, Major, dry 0.32, tuned 0.90, tonic 0.45, auto-harmonies 0.22, retune amount 1, retune speed 0.48, stack Acapella.

The readout shows the detected note, the corrected scale note, the tonic target, and the four auto-harmony note names.

## Stack

- Vite + React 19 + TypeScript + Tailwind
- Pitch: pitchy
- Pitch shift: `@soundtouchjs/audio-worklet` and `@soundtouchjs/core`

## Deploy (GitHub Pages)

Pushes to `main` run `.github/workflows/deploy-pages.yml`. You can also run **Actions → Deploy GitHub Pages → Run workflow**.

The job uses Node 22, `npm ci`, and `npm run build` with `VITE_BASE=/creeks/`, then uploads `dist/`. Repo **Settings → Pages → Source** must be **GitHub Actions**.

`npm run deploy` is a different publisher. It builds, then the `gh-pages` package pushes `dist/` to the `gh-pages` branch. The Actions environment does not serve that branch. Use the script only after you point Pages at `gh-pages` / `/ (root)`.

## Pitfalls

- **Mic permission.** A denied or insecure `getUserMedia` call stores the browser message on the status line and tears the audio graph down. Allow the microphone for this origin.
- **No pitch lock.** Clarity at or below 0.85, or a fundamental outside 60–1200 Hz, clears the detected note. Harmony also drops below 0.80 clarity. Move closer to the mic. Browser noise suppression is off on purpose.
- **Feedback.** The UI opens with dry at 0.40. Use headphones, or lower Dry, before the output hits a PA.
- **Pages 404 on the worklet.** Keep the static SoundTouch import and `sanitizeFileName` in `vite.config.ts`. A new dependency that emits a leading-dot chunk will 404 on Pages.
- **Wrong local URL.** The app is mounted at `/creeks/`, not `/`.
- **Latency number.** The extra 35 ms is a constant added in `engine.ts`. Treat a red readout as a hint to close tabs or leave Bluetooth, not as a measured speaker round trip.

## License

Code in this repo: MIT. SoundTouchJS remains MPL-2.0.
