# Arpeggio Atlas project guide

## Purpose

Chord Atlas answers "what shapes does this chord have?" Arpeggio Atlas answers "what path do I take through the neck, and in what rhythm?" It is a client-only app (no backend) that will use the same stack as Chord Atlas: React, TypeScript, Vite, Vitest, Web Audio.

## Current state

The theory layer exists, and Vite + React is set up (`npm run dev`) with the Chord Atlas shell ported over: `styles.css`, the six themes, `AppHeader`, `KeyControls`, and a chord palette with a triads/7ths toggle. A full-neck `FretboardView` draws the selected chord's tones colored by role, and a Box select (All positions, then 0–4 … 19–22) that highlights one arpeggio box and dims the rest. The same card holds the pattern, rhythm, and tempo controls and a Play/Stop button that plays the pattern as a plucked string, lighting each note as it sounds, with the timed sequence shown as ASCII tab under the neck. There is no separate pattern card. Playback carries on through changes: chord, key, mode, position, pattern, rhythm, tempo, and view all take effect on the next beat without stopping. A "Single chord / Progression" switch adds progression mode (see the Progression API).

```text
src/theory/music.ts   Note, Chord, MusicalKey, Progression
src/theory/index.ts   Public entry point
src/domain/Fretboard.ts Guitar neck model: Fretboard, FretNote, ChordTone
src/domain/ArpeggioShape.ts PositionWindow and ArpeggioShape: one playable box per chord and position
src/domain/ArpeggioPattern.ts Patterns as data (ladder and by-string) and subdivisions
src/domain/StringPatterns.ts  Resolvers that lay string-based patterns onto a box
src/domain/ArpeggioSequence.ts Pattern + shape + rhythm -> timed SequenceEvents, ASCII tab
src/services/ pluckSynth.ts (Karplus-Strong), voices.ts (guitar sounds), delay.ts (echo settings), AudioEngine.ts (Web Audio), NoteAudio.ts (interface), SequencePlayer.ts (looping scheduler)
src/hooks/usePatternPlayback.ts Owns the engine and player for the page
src/components/FretboardView.tsx Horizontal SVG fretboard; fretboardGeometry.ts holds the layout math
src/App.tsx, main.tsx React entry point; src/components, hooks, config hold the ported Chord Atlas shell
tests/                Theory tests and the boundary test
```

### Fretboard API

- `new Fretboard(tuning = standardTuning, fretCount = 22)`: `midi(string, fret)` and `chordNotes(chord)`. `Fretboard.tones(chord)` gives the `ChordTone`s (note + role).
- `FretNote`: `string`, `fret`, `midi`, `tone`, `isOpen`. Spelling and role come from the theory `Chord`, so enharmonics stay correct.

### Arpeggio shape API

- `PositionWindow(start, span)`: `span` consecutive frets from `start` (index finger). Only the first position (`start` 1) includes the open strings. `label` gives the fret range for display (`0–4`, `5–8`).
- `positionStarts(fretboard?, span = 4)`: first frets of the positions that tile the neck. On a 22-fret neck: 1, 5, 9, 13, 17, 19 (0–4, 5–8, 9–12, 13–16, 17–20, 19–22; the last one overlaps so the top frets are reachable).
- `ArpeggioShape.forChord(chord, start, fretboard?, span = 4)`: the chord tones inside that window. `notes` holds one note per pitch, low to high; `ascending`, `descending`, and `has(note)` build on it. Where two strings give the same pitch, the lower fret wins.
- Boxes have 4–10 notes.
- `windowStartAt(fret)`: where a window starts when the neck is clicked: at that fret (open strings count as fret 1; near the top it is pulled down to fret 19 so the box fits). Every start from 1 to 19 holds every chord tone (checked for all chords in all keys), so any click gives a complete box.
- The neck itself is how a box is chosen: hover previews the box that would start at that fret, a click chooses it, and clicking the chosen box again goes back to showing every position (Play then uses the last box chosen). There is no Box select; it was removed because the neck does the same job directly. The neck's click areas are not keyboard-focusable, so choosing a box is pointer-only for now. The earlier Low/Middle/High regions were dropped: they left frets 9–11 and 16–22 unreachable.

### Pattern API

- `ArpeggioPattern` is data, in two families told apart by `kind`.
  - `ladder`: a `cell` of chord-tone offsets (0 = root, 1 = third, 2 = fifth, 3 = seventh or the octave root), a `step` (`tone` climbs the whole box; `octave` repeats from each root) and a `direction` (`up`, `down`, `updown`). It does not care which string a note is on. Built in: ascending, descending, up and down, broken 1-5-3-5, groups of three.
  - `strings`: cares which string each note is on, like a right hand. Its `plan` is either `picking` (the thumb's bass `roles`, how many top `fingers` strings, and a `cycle` of `b0`/`b1` bass picks and `f0`…`f2` finger picks) or `sweep`. Built in:
    - **Travis picking**: thumb alternates the lowest root and lowest fifth, answered by the two top strings: `b0 f0 b1 f1 b0 f0 b1 f1`.
    - **Fingerpicking p-i-m-a**: thumb on the lowest root, then index, middle and ring up the top three strings and back down two: `p i m a m i`.
    - **Sweep**: one note on each of up to six neighbouring strings, each higher than the last, then back down without repeating the ends.
  - `StringPatterns.ts` resolves them from the box's notes (one per pitch, as everywhere else). The fingers' strings must all lie above the thumb's, so a box with too few strings above the root plays nothing and the panel says so. Travis and p-i-m-a fit about 76% of triad boxes and 84% of seventh boxes; sweeps fit every box. Every chord has a box where each pattern fits, so progression plans always exist.
- `subdivisions`: quarter, 8th, triplet, 16th (notes per beat 1, 2, 3, 4).
- `ArpeggioSequence.build(shape, pattern, subdivision)`: `events` (each a `SequenceEvent` with `note`, `startBeat`, `durationBeats`, and `startSeconds(bpm)`), `totalBeats`, `durationSeconds(bpm)`, and `toTab()`. Notes are numbered by chord tone, so a tone missing from the box leaves a gap, and a repeat with a missing tone is dropped. A box too narrow for a whole repeat plays nothing, and the panel says so. Broken 1-5-3-5 does not fit about 29% of boxes (it needs a root with its 3rd and 5th in the same 4-fret window); groups of three fit nearly all. Every chord has at least one position where each pattern fits.
- Up and down omits the repeated ends, so it loops cleanly.

### Audio API

- `NoteAudio` (interface): `currentTime`, `prepare()`, `pluck(midi, time)`, `stop()`, and optional `reset()`, `release()`, and `setVoice()`. `AudioEngine` implements it with Web Audio; tests use a fake.
- `AudioEngine.prepare()` builds a fresh `AudioContext` on every Play and closes the previous one. Safari can leave a long-lived context stuck, interrupted, or silent while its clock still runs, and only restarting the browser used to clear it; starting clean makes Stop then Play enough. Pitches are re-rendered for each new context. `reset()` drops the context (used by the stall check below).
- `renderPluck(midi, sampleRate, { seconds, ringSeconds, brightness })`: Karplus-Strong samples, in tune within 8 cents from E2 to E6 (tested). `AudioEngine` renders each pitch once per voice and reuses it.
- **Ring-out.** The Stop button lifts the pick instead of cutting the sound: `SequencePlayer.stop({ ringOut: true })` calls `audio.release()`, which fades out only notes that have not started sounding yet (the 150 ms lookahead) and lets sounding ones run to the end of their sample (up to 2.6 s; the muted voice is shorter), after which they free themselves. Every other stop (starting a new Play, errors, the audio stalling, leaving the page) is still a hard 30 ms fade, and so is `AudioEngine.stop()`. Pressing Play again builds a fresh audio context, which cuts any tail still ringing. Without `release`, `ringOut` falls back to `stop`.
- **Delay** (`delay.ts`, `AudioEngine`). The echo time is a note value of the tempo (`delayDivisions`: 1/16, 1/8, dotted 1/8 (the default), 1/4), turned into seconds by `delaySettings(division, bpm, feedback, mix)`, which also clamps feedback below `maxFeedback` (0.85) so echoes always die away. In the engine it is a tap off the compressor: send gain, a 3 s `DelayNode`, and a wet gain to the speakers, with the delay's output also passing a 3.5 kHz low-pass and a feedback gain back into the line, so each repeat is darker. `NoteAudio.setDelay` (optional) takes hold at once, while playing; `undefined` winds the send down over four echoes (0.4 to 2 s) so the next few notes still echo, a little quieter each time, while echoes already in the line keep repeating and fade by themselves (measured offline in Chrome: the level after switching off tapers instead of dropping). Settings survive the fresh context built on each Play. Stop (ring-out) leaves the echoes to die away; a hard stop fades them out. `usePatternPlayback(tempo)` owns the controls (`delay`, `setDelay`) and re-applies them when the tempo changes. A settings gear at the right of the neck card's heading opens a popover (`EffectsMenu`) with the Sound select, then a divider, then a Delay toggle button (`DelayControls.enabled`, off to begin with; the settings are kept while it is off) above Time, Repeats, and Mix. It closes on an outside tap or Escape, and the gear fills with the accent colour (like the pressed Play button) while the delay is on so the hidden switch is not forgotten.
- **Voices** (`voices.ts`): `GuitarVoice` is plain data: the `renderPluck` options plus an amp (`drive`, speaker `cutoff`, output `level`). `guitarVoices` lists Clean (the original sound), Muted (short ring, duller pick), Overdrive, and Distortion; `distortionCurve(drive)` is the tanh transfer curve. A driven voice's notes go through a `WaveShaperNode`, a low-pass, and a level gain before the compressor; the amp is built once per voice and context. `NoteAudio.setVoice` (optional) takes hold on the next note, so the voice can change during playback; notes already scheduled or ringing keep their sound. The chosen voice survives the fresh context built on every Play. `usePatternPlayback` owns it (`voiceId`, `setVoice`) and the Sound select sits in the settings popover (see Delay below). The curves and cutoffs were set by reasoning, not by ear, so tune them in `voices.ts`.
- `SequencePlayer(audio).play(sequence, bpm, { onNote, onError })` loops until `stop()`. Notes are handed to the audio clock about 150 ms ahead, so timing does not depend on page timers; timers only drive the highlight. A generation counter cancels stale async steps. Notes more than 100 ms late (a throttled tab) are dropped, not bunched up.
- `SequencePlayer.update(sequence, bpm)` swaps what is playing without stopping. The old sequence plays on until the next beat of the running grid; the new one starts exactly on it, so the pulse never breaks. A new sequence with no notes (a pattern that doesn't fit the box) plays as rests, and the highlight clears at the boundary. A no-op when stopped. `usePatternPlayback().update` skips calls whose sequence and tempo are already playing, so an unrelated re-render cannot restart the loop. `App` calls it from an effect whenever the sequence or tempo changes; a progression with no plan (a pattern that fits no box of some chord) ends playback.
- **Stall check.** About once a second the player compares the audio clock with the wall clock. If the audio clock has advanced less than a quarter as much (the browser froze or suspended the audio while the page's timers carried on), it calls `audio.reset()`, stops, and reports `AudioStalledError`; the hook shows "The browser stopped the audio. Press Play to start it again." instead of looking like it is playing in silence.
- **Silence check.** The stall check only sees a frozen clock, but Safari can also leave the clock running while nothing comes out of the speakers (the page, the highlight, and the Stop button all look normal). `AudioEngine` keeps a passive `AnalyserNode` on the compressor's output and reports it through the optional `NoteAudio.outputLevel()` (the loudest recent sample; NaN counts as silence). The player listens for each note once, 0.15 to 0.5 s after it starts. If four notes in a row come out silent (level under 1e-5) it does what the stall check does: `audio.reset()`, stop, and report `AudioStalledError`, so the Stop button no longer lies. A single quiet note resets the count; audio with no `outputLevel` (the test fakes) is never checked. It only catches silence inside the audio graph; a muted output device is not detectable. Tested against fakes and checked live in Chrome with the Muted voice, which decays fastest, but not against the Safari fault itself, which could not be reproduced here.
- The delay's echo network is built only when a delay is first switched on in a context, so the default sound path is the same graph as before delay existed.
- **Tempo control** (`TempoControl`): a number field (40–220) with Slower and Faster buttons (±5). Typing is never clamped or reset mid-edit: a value inside the range takes effect as soon as it is typed, and one outside it (or a half-typed "1" on the way to "120") is left alone until the field is left or Enter is pressed, which settles it into range. Escape restores the old tempo, clearing the field is allowed, and focusing selects the number. The earlier field clamped on every keystroke, so "120" could not be typed and an empty field snapped to 100. On touch screens fields use 16 px text (iOS zooms the page when a smaller field is focused) and the buttons are 44 px.
- **Narrow screens.** From 1000 px down, the view and scale switches in the key panel share a line whenever they fit and the keys take the next. At 440 px and below the buttons are tighter and "Natural minor" shows as "Minor" (the button keeps `aria-label="Natural minor"`), so both switches fit on one line down to about 360 px; at 320 px they still wrap.
- Play works with every position shown (it uses the last box chosen, frets 1–4 at first).

### Progression API

- `ArpeggioSequence.build(shape, pattern, subdivision, beats?)`: with `beats`, the pattern repeats or truncates to fill exactly that many beats (a bar). `SequenceEvent.part` is the chord a note belongs to in a progression. `TimedSequence` is the interface the player needs (`events`, `totalBeats`, `durationSeconds`, `toTab`), so single chords and progressions play the same way.
- `ProgressionPlan.build(progression, pattern, subdivision, beatsPerChord = 4)`: one bar per chord. A cyclic dynamic-programming search over every box (frets 1–19) in which the pattern fits, minimising how far the hand shifts plus half the pitch leap between one chord's last note and the next chord's first, including the last-to-first transition. Ties go to the lower neck, so the plan is deterministic. A test checks it against brute force. Throws when a pattern fits no box of some chord; `App` shows a message instead. An optional last argument `starts: { min, max }` limits the search to boxes starting in that range, so the whole loop stays in one area of the neck.
- `plan.guideTones[i]`: the 7th of chord `i` and the 3rd of the next chord (wrapping), when they are within two semitones, using the closest pair of positions in the two boxes. In a ii–V–I that is Dm7's C falling to G7's B, and G7's F to Cmaj7's E. Triads have none.
- **Choosing an area.** In progression view a click on the neck chooses an area instead of a box: `areaStarts(start)` allows every box start within `areaReach` (2) frets of the click, kept on the neck, and the plan picks the smoothest path inside it. The area is drawn as a faint band behind the current box, hovering previews it, and clicking the chosen area again goes back to automatic. The area is `App` state and is kept when switching between views. Checked for every progression, pattern, key, mode, and extension: a plan always exists in any area at reach 2, so the "doesn't fit every chord within frets…" message is only a safeguard.
- UI: the progression panel (progression select, a button per chord with its box, the guide-tone list) replaces the chord palette. The neck follows the sounding chord and rings the guide tones. Cards keep their equal height.

### Share links

- The page's state lives in the address bar as a query string, so a link opens the page as it was. There is no router library: the app is one static page (GitHub Pages, `base: './'`), so there is nothing to route, and a query string needs no server support.
- `src/config/shareUrl.ts`: `ShareState` (every setting), `parseShareState(search)` and `shareQuery(state)`. Parameters, each written only when it differs from the default: `view` (`chord`|`progression`), `key` (0–11, circle-of-fifths order), `mode`, `chords` (`triads`|`sevenths`), `degree` (1–7, chord view), `box` (a start fret, chord view; absent means every position), `from` (the box Play uses while every position is shown), `progression` (1–5), `area` (a start fret) and `step` (the chord shown, 1-based) in progression view, `pattern`, `rhythm`, `bpm` (40–220), `sound`, `delay` (`yes` when on), `delaytime`, `repeats`, `mix`, and `play` (`yes`). The delay's time, repeats and mix are kept while it is off. The colour theme is a personal preference and is not shared.
- Anything missing, misspelled or out of range falls back to its default, parameter by parameter, so an old or hand-edited link never breaks the page. Unknown parameters are ignored.
- `useShareUrl` rewrites the address with `history.replaceState` (no history entries, so Back still leaves the app) 250 ms after the last change, because Safari refuses more than about 100 address changes in 30 seconds. It keeps the path and hash.
- **`play=yes`.** The address has it while playing, and a link with it starts playing at the first tap, click, or Enter/Space press (`useStartOnGesture`), because browsers do not allow audio before a gesture. Until then a line says the link starts playing, and the address keeps `play=yes`. A tap on the Play button itself only disarms, since the button does the rest. `play=no` (or anything else) is the default.
- **Copy link** (`CopyLinkButton`, beside the settings gear in the neck card's heading): copies `shareLink(state)`, the page address plus the query for the current state. It is built from the state, not read from the address bar, which trails the page by up to 250 ms, and it leaves out any hash. A link copied while playing carries `play=yes`, like the address bar. It uses the async clipboard, falls back to selecting and copying a hidden field, and says "Couldn’t copy: the address bar has the link" if both fail. A "Link copied" message shows for 2.5 s and the icon turns into a tick.
- Tests reset the address after each test (`tests/setup.ts`), since the app writes it.

### Notation API

- Standard notation (a treble staff) is drawn beside the ASCII tab in the neck card's readout, and stacks under it below 900 px. It shows the same events as the tab and highlights the sounding note while playing. The tab keeps the width its text needs (up to half the row); the staff keeps its natural size and scrolls sideways when a pattern is long. While playing, both cards scroll sideways to keep the sounding note in view (`useFollowActive`): when the note goes off an edge, or within a sixth of the card's width of one, the card scrolls so the note sits a quarter of the way in (turning the page rather than nudging on every note), and it scrolls back when the loop starts again. The tab finds the note's column with `tabCell(index, barStarts)` (cells are three characters, plus two for each bar line) and measures a character from the text's own width; the staff uses the note's x from the layout. It does nothing while stopped or when the card fits, moves instantly under `prefers-reduced-motion`, and leaves a card alone for three seconds after the user scrolls it themselves. Both cards share one height (158 px, which fits the staff for 99% of patterns; it runs from 69 to 160 px) with their content centred, so they match whichever pattern is chosen.
- `src/domain/Notation.ts` (pure theory, no drawing): `staffPitch(noteName, soundingMidi)` writes a note an octave above where the guitar sounds (`writtenOctaveShift`), keeping the spelling, and gives its staff step (0 = the bottom line, E4). `keySignature(key)` gives the number of sharps (positive) or flats (negative); natural minor shares its relative major's signature. `accidentalsToShow(pitches, bars, fifths)` decides which accidentals to print: the key signature applies, an accidental carries through the rest of the bar for the same letter and octave, and a natural cancels. `beamGroups(events)` groups notes by beat; `beamCount` is 0, 1 or 2 for quarters, eighths and sixteenths; `isTriplet` finds triplet groups. 4/4 only, with a partial last bar allowed. The sequence has a closing repeat sign because it loops.
- `src/components/notation/layout.ts`: pure geometry (`layoutNotation`) in staff spaces of 8 px, following SMuFL conventions: stem anchors from the font, beam thickness 0.5 space, stems reach at least the middle line, beam slope clamped to one space. `NotationView.tsx` renders the result as SVG. Chord names (`partLabels` on the sequence) sit above the first note of each part.
- **Glyphs.** The clef, noteheads, accidentals, flags and time-signature digits are outlines from the Bravura music font (SIL Open Font License 1.1, licence in `licenses/Bravura-OFL.txt`), extracted by `scripts/extract-notation-glyphs.py` into `src/components/notation/glyphs.ts` (generated; do not edit by hand). To change the glyph set, edit the list in the script and run it against `bravura.otf` and `metadata.json` from the `@vexflow-fonts/bravura` package.

### Theory API

- `Note`: validated spelled pitch (`C`, `F♯`, `B𝄫`). `interval(letterSteps, semitones)` preserves spelling.
- `Chord(root, quality, degree)`: `name`, `notes`, `isSeventh`. Qualities: `major`, `minor`, `diminished` (triads) and `major7`, `minor7`, `dominant7`, `halfDiminished`, `diminished7`. Tones come from one table, `chordShapes`, as [letter steps, semitones] pairs.
- `MusicalKey(index, mode)`: 12 keys in `major` or natural `minor`. `chords` gives the diatonic triads; `seventhChords` gives the diatonic sevenths (Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7; minor: i7 iiø7 IIImaj7 iv7 v7 VImaj7 VII7).
- `Progression.forKey(key, extension = 'triads' | 'sevenths')`: five progressions per mode. With `'sevenths'`, labels are rebuilt from chord degrees (ii7 – V7 – Imaj7). The harmonic-minor and Andalusian progressions use a major V (triads) or V7 (sevenths).
- `Progression` is pure theory (id, label, style, chords). Anything instrument-specific wraps it, as Chord Atlas does with `VoicedProgression`.

## Concept

Where Chord Atlas shows a chord as a static four-fret box, this app shows a line over time.

- **Full-neck horizontal fretboard** with chord tones colored by role (R/3/5/7), as in Chord Atlas's chord diagram. A position window (a 4-fret box, tiled across the neck) is highlighted.
- **Notes light up as they sound** during playback.
- **Pattern engine.** A pattern is data: chord-tone indices or string assignments, and rhythm. Built: ascending, descending, up-down, broken 1-5-3-5, groups of three, Travis, p-i-m-a, sweep. Still candidates: three-notes-per-string. Subdivision (8ths, triplets, 16ths) is a second control.
- **Layout** follows Chord Atlas: key, mode, and chord type; the diatonic chord palette; the fretboard; the pattern and tempo panel with a Play/Stop toggle per row; an inspector with ASCII tab and the note list.
- **Progression mode** (built; see the Progression API). Reuse the idea behind Chord Atlas's `GuitarVoicing.forProgression`: a dynamic-programming search for a low-movement path across the whole loop, including the last-to-first transition, now choosing which arpeggio shape to use on each chord so the lines connect. Highlighting the 3rd-to-7th resolution in a ii–V–I is the headline teaching feature.
- **Audio.** Chord Atlas's triangle-oscillator strum is wrong for single ringing notes. Use a plucked-string sound (Karplus-Strong or similar) behind an interface like Chord Atlas's `ChordAudio`, with a cancellable sequencer like `ProgressionPlayer` (generation counter to prevent stale async steps).
- **Later (v2):** click track, speed trainer that raises BPM each loop, quiz mode ("name this arpeggio"), other instruments.

## Suggested v1 scope

Guitar only. Triads plus dominant, major, and minor sevenths. Four or five patterns. Single-chord view, one progression-mode toggle, pluck synth. Practice tools and quiz mode wait for v2.

## Next steps

1. ~~**Fretboard model**~~ Done: `Fretboard` (standard tuning, 22 frets, configurable) maps a `Chord` to every `FretNote` on the neck, each with string (0 = low E), fret, MIDI, spelled note, and role (R/3/5/7), sorted low to high. Drawn by `FretboardView` (all positions shown; the position window comes with step 2).
2. ~~**Arpeggio shapes**~~ Done: one box per chord and position, positions tiling the whole neck (see above). Not yet: three-notes-per-string and sweep shapes, and choosing shapes across a progression (step 3 onward).
3. ~~**Pattern engine**~~ Done: ladder and string-based patterns (see above). Not yet: three-notes-per-string shapes, and per-pattern rhythms with accents or rests (Travis and p-i-m-a use the same even rhythm as the rest, not a syncopated one).
4. ~~**Audio and sequencer**~~ Done (see above), including live changes while playing. Not yet: click track and a quick-play of a single note by clicking the fretboard.
5. **UI**: themes and the layout above (Vite and React are already set up).
6. **Project setup**: ~~`git init`~~ (done; `main` is pushed to github.com/mtmangum/arpeggios), ~~CI and GitHub Pages~~ (done: `.github/workflows/deploy-pages.yml` checks, builds, and deploys to https://mtmangum.github.io/arpeggios/ on every push to `main`), and ~~a CHANGELOG~~ (done: `CHANGELOG.md`, versions follow `package.json`).

## Relationship to Chord Atlas

This theory module was extracted from Chord Atlas (`~/Projects/chord-progressions`) by decoupling it from guitar voicings. In Chord Atlas it lives at `src/theory/`, with `VoicedProgression` in `src/domain/` pairing a `Progression` with guitar shapes. `docs/project.md` there describes the rest of that architecture and is worth reading before building the audio and voicing-search pieces.

The two copies have **diverged**: seventh chords exist only here. Chord Atlas's `src/theory/music.ts` still has triads only. Options when ready:

- Copy this `src/theory` into Chord Atlas. Its guitar voicing code (`GuitarVoicing`) handles triads only, so it needs to ignore or handle seventh chords first.
- Or turn the module into a shared package (npm workspace or published) so there is one copy. The boundary test already guarantees it has no outside dependencies.

Chord Atlas's decoupling work is **uncommitted** in that repo (moved `domain/music.ts` to `theory/music.ts`, new `VoicedProgression`, `theory-boundary` test, `docs/project.md` updates). Its `npm run check` passed at the time. Review and commit it there separately.

## Verification

`npm run check`. Tests cover all 12 keys in both modes for spelling, qualities, diatonic sevenths, and seventh-chord progressions, plus the theory boundary.
