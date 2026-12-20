# Arpeggio Atlas

An interactive guitar arpeggio reference, built with React, TypeScript, and Vite. Where [Chord Atlas](https://github.com/mtmangum/chord-progression) shows a chord as a shape, Arpeggio Atlas shows it as a path across the fretboard: choose a key and chord, pick a box on the neck, and hear it played as a pattern through the Web Audio API.

Live app: https://mtmangum.github.io/arpeggios/

## Getting started

Use Node.js 22.12 or later (Node 22 is specified in `.nvmrc`) and npm.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite, normally http://127.0.0.1:5173/.

## Commands

| Command                | Purpose                                                     |
| ---------------------- | ----------------------------------------------------------- |
| `npm run dev`          | Start the development server with hot reload                |
| `npm run build`        | Check TypeScript and build into `dist/`                     |
| `npm run preview`      | Preview the production build locally                        |
| `npm run typecheck`    | Check TypeScript without building                           |
| `npm test`             | Run the automated tests                                     |
| `npm run test:watch`   | Run tests in watch mode                                     |
| `npm run format`       | Format source, tests, configuration, and docs               |
| `npm run format:check` | Verify formatting without changing files                    |
| `npm run check`        | Run formatting, tests, TypeScript, and the production build |

## Features

- Major and natural minor keys in all 12 keys, with triads or diatonic seventh chords and correctly spelled accidentals, including double flats and sharps.
- A full-neck fretboard in standard tuning, 22 frets, with every place a chord tone sounds. Tones are colored and labeled by role: root, 3rd, 5th, and 7th.
- Arpeggio boxes: a four-fret position window highlighted on the neck, with the other notes dimmed. Choose a preset range (0–4 through 19–22) or click any fret to start a box there. Hovering previews the box. Every box holds every chord tone.
- Eight patterns as data. Up the box: ascending, descending, up and down, broken 1-5-3-5, and groups of three. By string: Travis picking, p-i-m-a fingerpicking, and sweeps, which care which string each note is on. Play them in quarter notes, 8ths, triplets, or 16ths at 40–220 BPM, shown as ASCII tab.
- Recorded guitar, piano and organ notes (and a synth) loop the pattern until stopped, and the note that is sounding lights up on the fretboard. Notes are scheduled on the audio clock, so rhythm stays steady, and the page says so if the browser blocks audio.
- Playback carries on while you experiment: change the chord, key, mode, position, pattern, rhythm, or tempo and the new line takes over once the pattern playing has finished (a tempo change on the next beat), with no stop and start.
- Progression mode: pick a progression and each chord gets a bar of the pattern, in boxes chosen to keep your hand close, including the move from the last chord back to the first. The neck follows the chord that is sounding, and in a ii–V–I the 7th-to-3rd resolutions are listed and ringed.
- Light and Dark themes, with a saved preference.
- Responsive layout, keyboard-operable controls and box select, visible focus, and accessible fretboard labels.
- Recordings ship with the app (credited in `licenses/samples.md`); no font CDN requests, API keys, backend, or account required.

## Architecture

Focused React components render the header, key controls, chord palette or progression panel, selected-chord card, and a fretboard card that holds the box, pattern, and playback controls and the tab. `App.tsx` composes them. The instrument-independent theory module in `src/theory` models notes, chords, keys, and progressions; it is shared with Chord Atlas, and a test keeps it free of imports from outside itself. Guitar-specific domain classes in `src/domain` model the fretboard, arpeggio boxes, patterns, timed sequences, and the progression plan. Services own the audio: a pure pluck synthesizer, the Web Audio engine, and a cancellable sequencer. A React hook coordinates UI state with those services. Theme configuration is separate from the hook that saves the preference.

See [the project guide](docs/project.md) for the architecture, decisions, extension points, and next steps. Changes are recorded in [CHANGELOG.md](CHANGELOG.md).

## Deployment

GitHub Actions checks formatting, runs tests, builds, and deploys to GitHub Pages on every push to `main`. The workflow is in `.github/workflows/deploy-pages.yml`.

For another host, run `npm ci` and `npm run build`, then serve `dist/` through any static web host. `npm run preview` is a local verification server. The relative Vite asset base also supports deployment under a repository subpath.

The dev server requires dependencies installed beforehand. Once served, audio and interactions run locally; offline reload is not guaranteed because there is no service worker.

## Repository

https://github.com/mtmangum/arpeggios
