# CREEKS

Open Messina-style live vocal stack for stage: soft scale Autotune, tonic snap, MIDI harmony voices, dry blend, and a latency budget readout.

Inspired by the public description of Chris Messina / Justin Vernon’s *715 – CRΣΣKS* path — not a vocoder, and not Antares/Eventide.

## Live

After a public `the-adub-squeeze/creeks` repo exists and GitHub Pages is enabled:

**https://the-adub-squeeze.github.io/creeks/**

Until then, this SPA also lives on the `creeks` branch of [fm1-auto-key](https://github.com/the-adub-squeeze/fm1-auto-key/tree/creeks) (KEYCHAIN `main` is untouched).

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:4173/creeks/](http://localhost:4173/creeks/).

## Stage notes

- Best on **Chrome/Edge** (Mac + Android). iPhone/iPad Safari: mic + on-screen keys; Web MIDI is limited.
- Wired headphones / IEMs while monitoring; send the browser output to FOH.
- Hold a chord while you sing — harmonies track onto those MIDI notes.
- Aim for &lt;45 ms estimated round-trip (close tabs, prefer USB audio over Bluetooth).

## Stack

- Vite + React + TypeScript + Tailwind
- Pitch: [pitchy](https://github.com/ianprime0509/pitchy) (McLeod)
- Pitch shift: [SoundTouchJS](https://github.com/cutterbl/SoundTouchJS) (MPL-2.0)

## Deploy (GitHub Pages)

1. Create a **public** repo named `creeks` under `the-adub-squeeze` (Pages on private repos needs a paid plan).
2. Push this project to `main`.
3. Repo **Settings → Pages → Source: GitHub Actions**.
4. The `Deploy GitHub Pages` workflow builds and publishes on every push to `main`.

Manual publish from a laptop:

```bash
npm run deploy
```

## License

Code in this repo: MIT. SoundTouchJS remains MPL-2.0.
